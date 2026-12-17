import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { logServerError } from "@/lib/logger";
import { settleRollapayReference } from "@/lib/payments/rollapay-settle";
import { rtwOrderBelongsTo } from "@/lib/payments/rollapay-rtw";

const bodySchema = z.object({
  orderId: z.string().min(1),
  reference: z.string().min(1).max(120),
  guestEmail: z.string().email().optional(),
});

/**
 * The checkout page asks this while she transfers, and once the card popup
 * reports success. It settles the reference with Rolla, as the webhook does,
 * so whichever arrives first credits the order.
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { orderId, reference, guestEmail } = parsed.data;

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, userId: true, guestEmail: true, paymentStatus: true },
  });
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  const owner = rtwOrderBelongsTo(order, session?.user?.id, guestEmail);
  if (owner !== true) return owner;

  try {
    const result = await settleRollapayReference(reference);
    if (result.state === "unmatched" || result.charge.kind !== "order" || result.charge.entityId !== order.id) {
      return NextResponse.json({ error: "Not a payment for this order" }, { status: 404 });
    }
    return NextResponse.json({ state: result.state }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    // Rolla could not say this time. Keep waiting; never call it a failure.
    await logServerError({ errorType: "ROLLAPAY_STATUS", error: e });
    return NextResponse.json({ state: "pending" }, { headers: { "Cache-Control": "no-store" } });
  }
}
