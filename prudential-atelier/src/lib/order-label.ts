import { countryName } from "@/lib/geo/countries";
import { isPickupFulfilment } from "@/lib/order-status";

/** One delivery label, built from what was saved on the order. No database here. */

export const MAX_LABELS = 50;

type SavedAddress = {
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  line1?: string | null;
  line2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  pickup?: boolean;
  dispatchPickup?: boolean;
  dispatchOffice?: string | null;
};

export type LabelOrder = {
  id: string;
  orderNumber: string;
  shippingMethodKind: string | null;
  guestName: string | null;
  guestPhone: string | null;
  addressSnapshot: unknown;
  address: {
    firstName: string;
    lastName: string;
    phone: string;
    street: string;
    addressLine2: string | null;
    city: string;
    state: string;
    postalCode: string | null;
    country: string;
  } | null;
  user: { name: string | null; phone: string | null } | null;
};

export type OrderLabel =
  | { ok: true; id: string; orderNumber: string; recipient: string; phone: string | null; lines: string[] }
  | { ok: false; id: string; orderNumber: string; reason: string };

/** Order ids from ?ids=a,b,c: well formed, no repeats. The caller caps the count. */
export function parseLabelIds(raw: string | string[] | undefined): string[] {
  const text = Array.isArray(raw) ? raw.join(",") : (raw ?? "");
  const ids = text.split(",").map((s) => s.trim()).filter((s) => /^[a-z0-9]{8,40}$/i.test(s));
  return Array.from(new Set(ids));
}

const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function buildOrderLabel(order: LabelOrder): OrderLabel {
  const base = { id: order.id, orderNumber: order.orderNumber };
  const snap = (order.addressSnapshot ?? null) as SavedAddress | null;
  if (isPickupFulfilment(order.shippingMethodKind) || snap?.pickup) {
    return { ok: false, ...base, reason: "For collection, so it needs no delivery label" };
  }

  const a: SavedAddress | null =
    snap ??
    (order.address ? { ...order.address, line1: order.address.street, line2: order.address.addressLine2 } : null);
  const office = a?.dispatchPickup ? clean(a.dispatchOffice) : "";
  const street = clean(a?.line1);
  if (!a || (!street && !office)) return { ok: false, ...base, reason: "No delivery address on the order" };

  const lines = [
    office ? `Collects at dispatch office: ${office}` : "",
    office && street === office ? "" : street,
    clean(a.line2),
    [clean(a.city), clean(a.state)].filter((v, i, all) => v && all.indexOf(v) === i).join(", "),
    clean(a.postalCode),
    clean(a.country) ? countryName(clean(a.country)) : "",
  ].filter(Boolean);

  return {
    ok: true,
    ...base,
    recipient:
      [clean(a.firstName), clean(a.lastName)].filter(Boolean).join(" ") ||
      clean(order.guestName) ||
      clean(order.user?.name) ||
      "Client",
    phone: clean(a.phone) || clean(order.guestPhone) || clean(order.user?.phone) || null,
    lines,
  };
}
