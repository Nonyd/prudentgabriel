import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { PaymentStatus } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { consultationChargeIn } from "@/lib/consultation-fees";
import { catchPaymentInit } from "@/lib/payments/catch-init";
import { getSupportedGateways } from "@/lib/payments/config";
import { generatePaymentReference } from "@/lib/payments/index";
import { consultationGatewayEmail } from "@/lib/payments/payer-email";
import { initializeTransaction } from "@/lib/payments/rollapay";

const bodySchema = z.object({
  bookingId: z.string().min(1),
  currency: z.enum(["NGN", "USD"]),
  guestEmail: z.string().email().optional(),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { bookingId, currency, guestEmail } = parsed.data;
  return catchPaymentInit(bookingId, async () => {
    const booking = await prisma.consultationBooking.findUnique({ where: { id: bookingId } });
    if (!booking || booking.paymentStatus !== PaymentStatus.PENDING) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    if (booking.userId) {
      if (session?.user?.id !== booking.userId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    } else {
      const ge = guestEmail?.trim().toLowerCase();
      if (!ge || ge !== booking.clientEmail.toLowerCase()) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    if (!(await getSupportedGateways(currency, "ATELIER")).includes("ROLLAPAY")) {
      return NextResponse.json({ error: "That payment method is not available for this currency" }, { status: 400 });
    }

    // BA3: charge the amount locked at booking (the figure she was shown).
    const charge = await consultationChargeIn(booking, currency);
    if (!charge) return NextResponse.json({ error: "This booking is priced in another currency." }, { status: 409 });

    const init = await initializeTransaction({
      reference: generatePaymentReference("CONSULT"),
      charge: {
        kind: "consultation",
        entityId: booking.id,
        amount: charge.major,
        currency: charge.currency,
        amountNGN: booking.feeNGN,
      },
      customer: { email: consultationGatewayEmail(booking), name: booking.clientName, phone: booking.clientPhone },
      description: `Prudential Atelier consultation ${booking.bookingNumber}`,
    });

    await prisma.consultationBooking.update({ where: { id: booking.id }, data: { paymentRef: init.reference } });

    return NextResponse.json({ checkoutUrl: init.checkoutUrl });
  });
}
