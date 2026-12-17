import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPublicAppUrl } from "@/lib/app-url";
import { logServerError } from "@/lib/logger";
import type { RollapayCharge } from "@/lib/payments/rollapay";
import { settleRollapayReference } from "@/lib/payments/rollapay-settle";

function failedPath(kind: string, id: string, reference: string): string {
  if (kind === "consultation") return "/consultation?error=payment-failed";
  if (kind === "bespoke") {
    return `/payment/failed?type=bespoke&orderId=${encodeURIComponent(id)}&reference=${encodeURIComponent(reference)}`;
  }
  return "/checkout?error=payment-failed";
}

async function paidPath(charge: RollapayCharge, reference: string): Promise<string> {
  if (charge.kind === "consultation") {
    const booking = await prisma.consultationBooking.findUnique({
      where: { id: charge.entityId },
      select: { bookingNumber: true },
    });
    return `/consultation/success?booking=${encodeURIComponent(booking?.bookingNumber ?? "")}`;
  }
  if (charge.kind === "bespoke") {
    return `/payment/success?type=bespoke&orderId=${encodeURIComponent(charge.entityId)}&reference=${encodeURIComponent(reference)}`;
  }
  const order = await prisma.order.findUnique({
    where: { id: charge.entityId },
    select: { orderNumber: true, guestEmail: true },
  });
  const emailQ = order?.guestEmail ? `&email=${encodeURIComponent(order.guestEmail)}` : "";
  return `/checkout/success?order=${encodeURIComponent(order?.orderNumber ?? "")}${emailQ}`;
}

/**
 * Where Rolla sends the client back. Its `status` is only a hint; the outcome
 * comes from settleRollapayReference. `kind` and `id` in the path choose a
 * page when there is no verified charge, and nothing else.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await ctx.params;
  const { searchParams } = new URL(req.url);
  const reference = searchParams.get("reference") ?? searchParams.get("trxref") ?? "";
  const go = (path: string) => NextResponse.redirect(`${getPublicAppUrl()}${path}`);
  const pending = () =>
    go(`/payment/pending?via=online&type=${encodeURIComponent(kind)}&reference=${encodeURIComponent(reference)}`);

  if (!reference) return go(failedPath(kind, id, reference));

  try {
    const result = await settleRollapayReference(reference);
    if (result.state === "paid") return go(await paidPath(result.charge, reference));
    if (result.state === "review") return pending();
    if (result.state === "pending" && searchParams.get("status") !== "failed") return pending();
    return go(failedPath(kind, id, reference));
  } catch (e) {
    // Rolla could not say. She may well have paid, so never tell her it failed; the webhook settles it.
    await logServerError({ errorType: "ROLLAPAY_RETURN", error: e });
    return pending();
  }
}
