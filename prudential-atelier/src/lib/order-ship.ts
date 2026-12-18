import type { Order } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { checkShipOrder } from "@/lib/order-ship-rules";
import { sendOrderShippedEmail } from "@/lib/email";
import { notifyOrderShipped } from "@/lib/customer-notifications";
import { logServerError } from "@/lib/logger";

export type MarkShippedInput = {
  /** undefined leaves what is saved; null clears it. */
  trackingNumber?: string | null;
  carrier?: string | null;
  adminNotes?: string | null;
};

export type MarkShippedResult =
  | { ok: true; order: Order; emailed: boolean }
  | { ok: false; status: 400 | 409; error: string; alreadyShipped?: boolean };

/**
 * Marks one order shipped: checks, saves, then tells the client once.
 *
 * The write only lands while the order is still in the status we checked, so of
 * two presses (or two people) exactly one gets through, and only that one emails.
 */
export async function markOrderShipped(order: Order, input: MarkShippedInput): Promise<MarkShippedResult> {
  if (order.status === "SHIPPED") {
    return { ok: false, status: 409, error: "Already shipped", alreadyShipped: true };
  }
  const check = checkShipOrder(order, input.trackingNumber);
  if (!check.ok) return { ok: false, status: 400, error: check.error };

  const userRow =
    order.userId != null
      ? await prisma.user.findUnique({ where: { id: order.userId }, select: { email: true, name: true } })
      : null;
  const email = userRow?.email ?? order.guestEmail ?? null;
  const firstName = userRow?.name?.split(" ")[0] ?? (order.guestName ?? "Customer").split(" ")[0] ?? "Customer";

  const claimed = await prisma.order.updateMany({
    where: { id: order.id, status: order.status, paymentStatus: order.paymentStatus },
    data: {
      status: "SHIPPED",
      ...(input.adminNotes !== undefined ? { adminNotes: input.adminNotes } : {}),
      ...(input.trackingNumber !== undefined ? { trackingNumber: input.trackingNumber } : {}),
      ...(input.carrier !== undefined ? { carrier: input.carrier } : {}),
    },
  });
  if (claimed.count === 0) {
    return { ok: false, status: 409, error: "This order changed a moment ago. Refresh and look again" };
  }
  const updated = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });

  if (email) {
    void sendOrderShippedEmail({
      to: email,
      firstName,
      orderNumber: order.orderNumber,
      trackingNumber: input.trackingNumber ?? updated.trackingNumber ?? undefined,
      carrier: input.carrier ?? updated.carrier ?? undefined,
      estimatedDays: undefined,
    }).catch((e) => logServerError({ errorType: "ORDER_SHIPPED_EMAIL", error: e, orderId: order.id }));
    if (order.userId) {
      notifyOrderShipped({ userId: order.userId, orderId: order.id, orderNumber: order.orderNumber });
    }
  }

  return { ok: true, order: updated, emailed: Boolean(email) };
}
