import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { lockedFxFromOrder } from "@/lib/fx";
import { prepareRtwPaymentAttempt } from "@/lib/checkout-reservations";
import { catchPaymentInit } from "@/lib/payments/catch-init";
import { getRollapayPublicKey, getSupportedGateways, isUsableCredential } from "@/lib/payments/config";
import { generatePaymentReference } from "@/lib/payments/index";
import { rtwGatewayEmail, rtwGatewayName } from "@/lib/payments/payer-email";
import {
  initializeTransaction,
  initiateBankTransfer,
  popupTransaction,
  rollapayPublicKeyKnown,
} from "@/lib/payments/rollapay";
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
   * hosted: Rolla's own page (only when there is no public key for the popup).
   */
  mode: z.enum(["transfer", "popup", "hosted"]).default("hosted"),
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

  const { orderId, currency, guestEmail } = parsed.data;
  let { mode } = parsed.data;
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
    const publicKey = await getRollapayPublicKey();
    const popupReady = isUsableCredential(publicKey) && /^pk_(test|live)_/.test(publicKey!.trim());
    if (mode === "popup" && !popupReady) mode = "hosted";
    // A key Rolla cannot match to the business leaves her looking at an error in the
    // popup. Send her to Rolla's own page instead, and tell staff to fix the key.
    if (mode === "popup" && (await rollapayPublicKeyKnown(publicKey!.trim())) === false) {
      await logError({
        severity: "WARNING",
        errorType: "ROLLAPAY_PUBLIC_KEY",
        message:
          "Rolla Pay does not recognise the public key in Developer settings, so card payments are using Rolla's own page instead of the popup. Copy the public key again from the Rolla dashboard (test and live differ).",
        orderId: order.id,
      });
      mode = "hosted";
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
    if (mode === "popup") {
      const popup = popupTransaction({ ...start, publicKey: publicKey!.trim() });
      // Stored before the popup opens, so the webhook can match it even if the page is closed.
      await prisma.order.update({ where: { id: order.id }, data: { paymentRef: popup.ref } });
      return NextResponse.json({ mode, popup });
    }
    const init = await initializeTransaction(start);
    await prisma.order.update({ where: { id: order.id }, data: { paymentRef: init.reference } });
    return NextResponse.json({ mode, checkoutUrl: init.checkoutUrl });
  });
}
