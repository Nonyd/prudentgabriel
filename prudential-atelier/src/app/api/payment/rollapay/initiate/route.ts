import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { lockedFxFromOrder } from "@/lib/fx";
import { prepareRtwPaymentAttempt } from "@/lib/checkout-reservations";
import { catchPaymentInit } from "@/lib/payments/catch-init";
import { getRollapayPopupKey, getSupportedGateways } from "@/lib/payments/config";
import { generatePaymentReference } from "@/lib/payments/index";
import { rtwGatewayEmail, rtwGatewayName } from "@/lib/payments/payer-email";
import { initiateBankTransfer, popupTransaction } from "@/lib/payments/rollapay";
import { logError } from "@/lib/logger";
import { canAcceptRtwPayment, rtwChargeAmountForeign, rtwChargeAmountNGN } from "@/lib/payments/rtw-totals";
import { rtwOrderBelongsTo } from "@/lib/payments/rollapay-rtw";

const bodySchema = z.object({
  orderId: z.string().min(1),
  currency: z.enum(["NGN", "USD"]),
  guestEmail: z.string().email().optional(),
  /**
   * transfer: a one-off account shown on our page (naira).
   * popup: Rolla's card/other-methods window over our page.
   */
  mode: z.enum(["transfer", "popup"]),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { orderId, currency, guestEmail, mode } = parsed.data;
  return catchPaymentInit(orderId, async () => {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { user: { select: { email: true, name: true } } },
    });
    if (!order || !canAcceptRtwPayment(order)) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    const owner = rtwOrderBelongsTo(order, session?.user?.id, guestEmail);
    if (owner !== true) return owner;

    if (!(await getSupportedGateways(currency, "RTW")).includes("ROLLAPAY")) {
      return NextResponse.json({ error: "That payment method is not available for this currency" }, { status: 400 });
    }
    if (mode === "transfer" && currency !== "NGN") {
      return NextResponse.json({ error: "Bank transfer is only available in naira" }, { status: 400 });
    }
    // Never Rolla's own page in the shop: after a card payment there it does not send her back.
    const publicKey = mode === "popup" ? await getRollapayPopupKey() : "";
    if (mode === "popup" && !publicKey) {
      await logError({
        severity: "WARNING",
        errorType: "ROLLAPAY_PUBLIC_KEY",
        message:
          "A client chose card, but Rolla Pay does not recognise the public key in Developer settings. Copy the public key again from the Rolla dashboard (test and live differ).",
        orderId: order.id,
      });
      return NextResponse.json(
        { error: "Card payment is not available right now. Please pay by bank transfer." },
        { status: 400 },
      );
    }

    const prep = await prepareRtwPaymentAttempt(order.id);
    if (prep.error) return NextResponse.json({ error: prep.error }, { status: 400 });

    const amountNGN = rtwChargeAmountNGN(order);
    if (amountNGN < 1) {
      return NextResponse.json({ error: "This order is already paid" }, { status: 400 });
    }
    const email = rtwGatewayEmail(order);
    if (!email) return NextResponse.json({ error: "Missing email" }, { status: 400 });

    const start = {
      // Always new: Rolla refuses a reference it has seen, even for an attempt that failed.
      reference: generatePaymentReference("RTW"),
      charge: {
        kind: "order" as const,
        entityId: order.id,
        amount: currency === "USD" ? rtwChargeAmountForeign(order, currency, lockedFxFromOrder(order)) : amountNGN,
        currency,
        amountNGN,
      },
      customer: { email, name: rtwGatewayName(order), phone: order.guestPhone },
      description: `Prudential Atelier order ${order.orderNumber}`,
    };

    if (mode === "transfer") {
      const account = await initiateBankTransfer(start);
      await prisma.order.update({ where: { id: order.id }, data: { paymentRef: account.reference } });
      return NextResponse.json({ mode, account });
    }
    const popup = popupTransaction({ ...start, publicKey });
    // Stored before the popup opens, so the webhook can match it even if the page is closed.
    await prisma.order.update({ where: { id: order.id }, data: { paymentRef: popup.ref } });
    return NextResponse.json({ mode, popup });
  });
}
