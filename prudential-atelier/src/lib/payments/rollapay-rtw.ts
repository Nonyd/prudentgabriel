import { NextResponse } from "next/server";

/** The shop order is hers: signed in as its owner, or the guest email it was placed with. */
export function rtwOrderBelongsTo(
  order: { userId: string | null; guestEmail: string | null },
  sessionUserId: string | null | undefined,
  guestEmail: string | null | undefined,
): true | NextResponse {
  if (order.userId) {
    return sessionUserId === order.userId ? true : NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const ge = guestEmail?.trim().toLowerCase();
  return ge && ge === (order.guestEmail ?? "").toLowerCase()
    ? true
    : NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
