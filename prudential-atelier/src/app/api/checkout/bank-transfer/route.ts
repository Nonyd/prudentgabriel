import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { PaymentGateway } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  sendBankTransferAdminNotification,
  sendBankTransferReceiptReceivedEmail,
} from "@/lib/email";
import { notifyBankTransferReceipt } from "@/lib/notifications";
import { getPublicAppUrl } from "@/lib/app-url";
import { canAcceptRtwPayment } from "@/lib/payments/rtw-totals";
import { prepareRtwPaymentAttempt } from "@/lib/checkout-reservations";
import { receiptMediaUrlSchema } from "@/lib/media/stored-url";
import { rtwGatewayEmail, rtwGatewayName } from "@/lib/payments/payer-email";
import { rateLimitOr429 } from "@/lib/rate-limit";
import { getSupportedGateways } from "@/lib/payments/config";

const bodySchema = z.object({
  orderId: z.string().min(1),
  receiptUrl: receiptMediaUrlSchema,
  guestEmail: z.string().email().optional(),
});

export async function POST(req: NextRequest) {
  const limited = await rateLimitOr429(req, "bank-transfer-receipt", 10, 15 * 60 * 1000);
  if (limited) return limited;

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

  const { orderId, receiptUrl, guestEmail } = parsed.data;
  const order = await prisma.order.findFirst({
    where: {
      OR: [{ id: orderId }, { paymentRef: orderId }, { orderNumber: orderId }],
    },
    include: { user: { select: { email: true, name: true } } },
  });
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  // Ownership first: nothing about the order changes until we know it is hers.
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

  if (!canAcceptRtwPayment(order)) {
    return NextResponse.json({ error: "Order is not awaiting payment" }, { status: 400 });
  }
  // Where Rolla confirms transfers itself, the receipt-upload transfer is no longer offered.
  if (!(await getSupportedGateways(order.currency, "RTW")).includes("BANK_TRANSFER")) {
    return NextResponse.json(
      { error: "Receipt uploads are no longer taken for shop orders. Please pay by bank transfer at checkout." },
      { status: 400 },
    );
  }
  if (order.paymentGateway !== PaymentGateway.BANK_TRANSFER) {
    await prisma.order.update({
      where: { id: order.id },
      data: { paymentGateway: PaymentGateway.BANK_TRANSFER },
    });
  }

  const prep = await prepareRtwPaymentAttempt(order.id);
  if (prep.error) return NextResponse.json({ error: prep.error }, { status: 400 });

  await prisma.order.update({
    where: { id: order.id },
    data: { paymentReceiptUrl: receiptUrl },
  });

  const clientName = rtwGatewayName(order);
  const clientEmail = rtwGatewayEmail(order);
  if (clientEmail) {
    void sendBankTransferReceiptReceivedEmail({
      to: clientEmail,
      clientName,
      ref: order.orderNumber,
      amountNGN: order.total,
      brand: "main",
      receiptUrl,
    });
  }
  void sendBankTransferAdminNotification({
    ref: order.orderNumber,
    clientName,
    amountNGN: order.total,
    receiptUrl,
    adminPath: `/admin/orders/${order.id}`,
  });
  notifyBankTransferReceipt({
    ref: order.orderNumber,
    clientName,
    amountNGN: order.total,
    link: `/admin/orders/${order.id}`,
    entityId: order.id,
  });

  return NextResponse.json({
    success: true,
    redirectUrl: `${getPublicAppUrl()}/payment/pending?reference=${encodeURIComponent(order.orderNumber)}&type=order`,
  });
}
