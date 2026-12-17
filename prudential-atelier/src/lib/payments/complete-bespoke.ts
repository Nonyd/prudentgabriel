import type { PaymentGateway } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getPublicAppUrl } from "@/lib/app-url";
import { fulfillBespokeOrderBalance } from "@/lib/bespoke-order-payment";
import { sendPaymentConfirmedEmail } from "@/lib/email";
import { logActivity } from "@/lib/logger";
import { ensureTrackingRaw } from "@/lib/capability-token-lookup";

/** Put a verified gateway payment on a bespoke order's ledger and tell the client. */
export async function completeBespokePayment(params: {
  orderId: string;
  paymentRef: string;
  amountNGN: number;
  gateway: PaymentGateway;
}): Promise<boolean> {
  const order = await prisma.bespokeOrder.findUnique({ where: { id: params.orderId } });
  if (!order) return false;

  const ok = await fulfillBespokeOrderBalance({
    orderId: params.orderId,
    amount: params.amountNGN,
    paymentRef: params.paymentRef,
    gateway: params.gateway,
  });
  if (!ok) return false;

  void sendPaymentConfirmedEmail({
    to: order.clientEmail,
    ref: order.orderRef,
    amountNGN: params.amountNGN,
    kind: "bespoke",
    paymentRef: params.paymentRef,
    trackUrl: `${getPublicAppUrl()}/track/${encodeURIComponent(await ensureTrackingRaw(order))}`,
  });
  void logActivity({
    action: "PAYMENT_CONFIRM",
    module: "payments",
    description: `Bespoke payment ${params.paymentRef} via ${params.gateway}`,
    recordId: order.id,
    recordType: "BespokeOrder",
  });
  return true;
}
