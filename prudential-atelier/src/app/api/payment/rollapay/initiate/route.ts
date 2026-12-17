import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { lockedFxFromOrder } from "@/lib/fx";
import { prepareRtwPaymentAttempt } from "@/lib/checkout-reservations";
import { catchPaymentInit } from "@/lib/payments/catch-init";
import { getSupportedGateways } from "@/lib/payments/config";
import { generatePaymentReference } from "@/lib/payments/index";
import { rtwGatewayEmail, rtwGatewayName } from "@/lib/payments/payer-email";
import { initializeTransaction } from "@/lib/payments/rollapay";
import { canAcceptRtwPayment, rtwChargeAmountForeign, rtwChargeAmountNGN } from "@/lib/payments/rtw-totals";

const bodySchema = z.object({
  orderId: z.string().min(1),
  currency: z.enum(["NGN", "USD"]),
  guestEmail: z.string().email().optional(),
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
  return catchPaymentInit(orderId, async () => {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { user: { select: { email: true, name: true } } },
    });
    if (!order || !canAcceptRtwPayment(order)) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (order.userId) {
      if (session?.user?.id !== order.userId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    } else {
      const ge = guestEmail?.trim().toLowerCase();
      if (!ge || ge !== (order.guestEmail ?? "").toLowerCase()) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    if (!(await getSupportedGateways(currency, "RTW")).includes("ROLLAPAY")) {
      return NextResponse.json({ error: "That payment method is not available for this currency" }, { status: 400 });
    }

    const prep = await prepareRtwPaymentAttempt(order.id);
    if (prep.error) return NextResponse.json({ error: prep.error }, { status: 400 });

    const amountNGN = rtwChargeAmountNGN(order);
    if (amountNGN < 1) {
      return NextResponse.json({ error: "This order is already paid" }, { status: 400 });
    }
    const email = rtwGatewayEmail(order);
    if (!email) return NextResponse.json({ error: "Missing email" }, { status: 400 });

    const init = await initializeTransaction({
      // Always new: Rolla refuses a reference it has seen, even for an attempt that failed.
      reference: generatePaymentReference("RTW"),
      charge: {
        kind: "order",
        entityId: order.id,
        amount: currency === "USD" ? rtwChargeAmountForeign(order, currency, lockedFxFromOrder(order)) : amountNGN,
        currency,
        amountNGN,
      },
      email,
      name: rtwGatewayName(order),
      phone: order.guestPhone,
      description: `Prudential Atelier order ${order.orderNumber}`,
    });

    await prisma.order.update({ where: { id: order.id }, data: { paymentRef: init.reference } });

    return NextResponse.json({ checkoutUrl: init.checkoutUrl });
  });
}
