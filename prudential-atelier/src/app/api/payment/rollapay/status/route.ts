import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { logServerError } from "@/lib/logger";
import { settleRollapayReference } from "@/lib/payments/rollapay-settle";
import { rtwOrderBelongsTo } from "@/lib/payments/rollapay-rtw";
import { rateLimitOr429 } from "@/lib/rate-limit";

const bodySchema = z.object({
  /** Shop orders only: the order, checked against her session or guest email. */
  orderId: z.string().min(1).optional(),
  reference: z.string().min(1).max(120),
  guestEmail: z.string().email().optional(),
});

/**
 * Our payment pages ask this while she transfers, and once the card popup
 * reports success. It settles the reference with Rolla, as the webhook does,
 * so whichever arrives first credits the order.
 */
export async function POST(req: NextRequest) {
  // Polling every 5 seconds for a 30-minute account is 360 asks; leave room for a second tab.
  const limited = await rateLimitOr429(req, "rollapay-status", 900, 30 * 60 * 1000);
  if (limited) return limited;

  const session = await auth();
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { orderId, reference, guestEmail } = parsed.data;

  if (orderId) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { id: true, userId: true, guestEmail: true },
    });
    if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    const owner = rtwOrderBelongsTo(order, session?.user?.id, guestEmail);
    if (owner !== true) return owner;
  }

  try {
    const result = await settleRollapayReference(reference);
    if (result.state === "unmatched") {
      return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    }
    // A shop order is asked about by its owner. Consultations, commissions and invoices are
    // asked about by reference: an unguessable one only she holds, and the answer is only its state.
    if (result.charge.kind === "order" ? result.charge.entityId !== orderId : Boolean(orderId)) {
      return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    }
    return NextResponse.json({ state: result.state }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    // Rolla could not say this time. Keep waiting; never call it a failure.
    await logServerError({ errorType: "ROLLAPAY_STATUS", error: e });
    return NextResponse.json({ state: "pending" }, { headers: { "Cache-Control": "no-store" } });
  }
}
