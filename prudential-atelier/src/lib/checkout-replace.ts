import { OrderStatus, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { INTERACTIVE_TX } from "@/lib/prisma-tx";
import { markOrderAbandoned, releaseUnpaidCheckoutReservations } from "@/lib/checkout-reservations";
import { settleRollapayReference } from "@/lib/payments/rollapay-settle";

export type ReplaceOutcome =
  /** The old order is out of the way (or was never hers to replace). */
  | { state: "clear" }
  /** Money or a receipt is already on it: it must stand as it is. */
  | { state: "paid"; orderNumber: string }
  /** The payment company could not say. Nothing was changed. */
  | { state: "unknown" };

/**
 * She placed an order, then changed her bag or delivery before paying. Close the
 * first one and give back its coupon and points, so the new order can use them.
 * Rolla is asked first: a transfer may have landed without us hearing yet.
 */
export async function retireReplacedOrder(
  params: { orderId: string; userId: string | null; guestEmail?: string | null },
  settle: (reference: string) => Promise<{ state: string }> = settleRollapayReference,
): Promise<ReplaceOutcome> {
  const order = await prisma.order.findUnique({
    where: { id: params.orderId },
    select: { id: true, orderNumber: true, userId: true, guestEmail: true, status: true, paymentRef: true },
  });
  if (!order || order.status === OrderStatus.ABANDONED || order.status === OrderStatus.CANCELLED) {
    return { state: "clear" };
  }
  const email = params.guestEmail?.trim().toLowerCase();
  const hers = order.userId
    ? order.userId === params.userId
    : Boolean(email) && email === (order.guestEmail ?? "").toLowerCase();
  if (!hers) return { state: "clear" };

  if (order.paymentRef && /^PA-RTW-/.test(order.paymentRef)) {
    try {
      const { state } = await settle(order.paymentRef);
      if (state === "paid" || state === "review") return { state: "paid", orderNumber: order.orderNumber };
    } catch (e) {
      console.warn("[checkout replace] could not ask Rolla", e);
      return { state: "unknown" };
    }
  }

  const retired = await prisma.$transaction(async (tx) => {
    if (!(await markOrderAbandoned(order.id, tx))) return false;
    await releaseUnpaidCheckoutReservations(order.id, tx);
    return true;
  }, INTERACTIVE_TX);
  if (retired) return { state: "clear" };

  // Something else moved it a moment ago: closed is fine, paid or a receipt is not.
  const now = await prisma.order.findUnique({
    where: { id: order.id },
    select: { status: true, paymentStatus: true, paymentReceiptUrl: true },
  });
  const unpaid = now?.paymentStatus === PaymentStatus.FAILED || now?.paymentStatus === PaymentStatus.PENDING;
  return now && (!unpaid || now.paymentReceiptUrl) ? { state: "paid", orderNumber: order.orderNumber } : { state: "clear" };
}
