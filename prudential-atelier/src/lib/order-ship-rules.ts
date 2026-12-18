import type { OrderStatus, PaymentStatus, ShippingMethodKind } from "@prisma/client";
import {
  assertCanMarkShipped,
  canTransitionOrder,
  isMadeToOrderFulfilment,
  isPickupFulfilment,
  shippingRequiresTracking,
} from "@/lib/order-status";

/**
 * The rules for marking one order shipped. The order page (PATCH
 * /api/admin/orders/[id]) and the bulk bar (POST /api/admin/orders/bulk-ship)
 * both go through checkShipOrder, so they cannot drift apart. No database here.
 */

export type ShippableOrder = {
  status: OrderStatus;
  shippingMethodKind?: ShippingMethodKind | string | null;
  fulfilmentKind?: string | null;
  balance?: number | null;
  amountPaid?: number | null;
  total: number;
  trackingNumber?: string | null;
};

export type ShipCheck =
  | { ok: true }
  | { ok: false; code: "TRANSITION" | "BALANCE_OR_PICKUP" | "TRACKING"; error: string };

export function checkShipOrder(order: ShippableOrder, trackingNumber?: string | null): ShipCheck {
  if (
    !canTransitionOrder(order.status, "SHIPPED", {
      kind: order.shippingMethodKind,
      fulfilmentKind: order.fulfilmentKind,
    })
  ) {
    return { ok: false, code: "TRANSITION", error: "Invalid status transition" };
  }
  const gate = assertCanMarkShipped(order);
  if (!gate.ok) return { ok: false, code: "BALANCE_OR_PICKUP", error: gate.error };
  if (shippingRequiresTracking(order.shippingMethodKind) && !(trackingNumber ?? order.trackingNumber)) {
    return { ok: false, code: "TRACKING", error: "Tracking number is required to mark shipped" };
  }
  return { ok: true };
}

export type BulkShipBlock = { reason: string; alreadyShipped?: boolean };

function plainStatus(s: string): string {
  const t = s.replace(/_/g, " ").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * Why this order cannot go out with a bulk "Mark shipped", in plain words, or
 * null when it can. Tracking is checked apart (checkShipOrder), because it is
 * typed in the dialog. Stricter than the order page in one way: the order must
 * be marked paid.
 */
export function bulkShipBlock(order: ShippableOrder & { paymentStatus: PaymentStatus }): BulkShipBlock | null {
  if (order.status === "SHIPPED") return { reason: "Already shipped", alreadyShipped: true };
  if (order.status === "DELIVERED" || order.status === "ARCHIVED") {
    return { reason: "Already delivered", alreadyShipped: true };
  }
  if (order.status === "CANCELLED" || order.status === "REFUNDED" || order.status === "ABANDONED") {
    return { reason: `${plainStatus(order.status)} order` };
  }
  if (isPickupFulfilment(order.shippingMethodKind)) {
    return { reason: "For collection, so it is not shipped" };
  }
  if (order.paymentStatus === "REFUNDED") {
    return { reason: "A refund is recorded. Ship it from the order page" };
  }
  if (order.paymentStatus !== "PAID") return { reason: "Not paid yet" };

  const check = checkShipOrder(order, "tracking is checked apart");
  if (check.ok) return null;
  if (check.code === "BALANCE_OR_PICKUP") return { reason: "A balance is still to pay" };
  const before = isMadeToOrderFulfilment(order.fulfilmentKind) ? "Making" : "Processing";
  return { reason: `Still at ${plainStatus(order.status)}. Move it to ${before} first` };
}
