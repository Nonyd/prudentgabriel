import { NextRequest, NextResponse } from "next/server";
import { isFreshWebhook, verifyWebhookSignature } from "@/lib/payments/rollapay";
import { settleRollapayReference } from "@/lib/payments/rollapay-settle";

/**
 * Rolla retries any non-2xx for about three hours. An error here is therefore
 * worth returning: a client who closed the tab after a bank transfer has no
 * other way to be credited.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  if (!(await verifyWebhookSignature(rawBody, req.headers.get("x-rollapay-signature")))) {
    return new Response(null, { status: 401 });
  }

  let payload: { event?: string; timestamp?: string; data?: { reference?: string } };
  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!isFreshWebhook(payload.timestamp)) {
    return NextResponse.json({ error: "Webhook too old" }, { status: 400 });
  }

  const reference = payload.data?.reference;
  if (reference && (payload.event === "payment.success" || payload.event === "payment.failed")) {
    const result = await settleRollapayReference(reference);
    if (result.state === "pending") {
      return NextResponse.json({ error: "Not final yet" }, { status: 503 });
    }
  }
  return NextResponse.json({ received: true });
}
