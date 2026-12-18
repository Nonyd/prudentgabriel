import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { notFound } from "next/navigation";
import type { ConsultationStatus, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AdminConsultationDetail } from "@/components/admin/AdminConsultationDetail";
import { measurementFromRecord } from "@/lib/measurements";
import { auth } from "@/auth";
import { canSeeClientMeasurements } from "@/lib/bespoke-data-access";
import { resolveSessionAccess } from "@/lib/admin-auth";
import { describeGarmentReceipt } from "@/lib/garment-receipt";

function toIso(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export default async function AdminConsultationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let booking;
  try {
    booking = await prisma.consultationBooking.findUnique({
      where: { id },
      include: {
        consultant: true,
        offering: true,
        quotations: {
          where: { status: { not: "SUPERSEDED" } },
          orderBy: { version: "desc" },
          take: 1,
          select: { id: true, quoteRef: true, status: true },
        },
        enquiry: { select: { id: true, enquiryNumber: true } },
      },
    });
  } catch (error) {
    console.error("CONSULTATION DETAIL ERROR:", error);
    throw error;
  }

  if (!booking) notFound();

  const clientProfile = booking.userId
    ? await prisma.clientProfile.findUnique({
        where: { userId: booking.userId },
        include: { measurements: true },
      })
    : null;

  // AZ8 (closing the BC leftover): measurements are for managers and whoever cuts her
  // gown, not everyone who holds the consultations desk.
  const session = await auth();
  const viewer = session?.user ? await resolveSessionAccess(session) : null;
  const mayMeasure =
    clientProfile && viewer
      ? await canSeeClientMeasurements({ id: viewer.user.id, role: viewer.role, email: viewer.user.email }, clientProfile.id)
      : false;

  const payload = {
    id: booking.id,
    userId: booking.userId,
    bookingNumber: booking.bookingNumber,
    status: booking.status as ConsultationStatus,
    clientName: booking.clientName ?? "Unknown",
    clientEmail: booking.clientEmail ?? "",
    clientPhone: booking.clientPhone ?? "",
    clientCountry: booking.clientCountry ?? "",
    clientInstagram: booking.clientInstagram,
    garmentReceipt: describeGarmentReceipt(booking.garmentReceipt),
    occasion: booking.occasion,
    description: booking.description,
    termsText: booking.termsText,
    termsAcknowledgedAt: toIso(booking.termsAcknowledgedAt),
    legalTermsVersion: booking.legalTermsVersion,
    enquiry: booking.enquiry,
    preferredDate1: toIso(booking.preferredDate1),
    preferredDate2: toIso(booking.preferredDate2),
    preferredDate3: toIso(booking.preferredDate3),
    confirmedDate: toIso(booking.confirmedDate),
    confirmedTime: booking.confirmedTime,
    offeringType: booking.offeringType,
    virtualPlatform: booking.virtualPlatform,
    meetingLink: booking.meetingLink,
    meetingPlatform: booking.meetingPlatform,
    meetingLinkSentAt: toIso(booking.meetingLinkSentAt),
    adminNotes: booking.adminNotes,
    sessionNotes: booking.sessionNotes,
    moodboardImages: booking.moodboardImages ?? [],
    moodboardNotes: booking.moodboardNotes,
    feeNGN: Number(booking.feeNGN) || 0,
    paymentStatus: booking.paymentStatus as PaymentStatus,
    paymentGateway: booking.paymentGateway,
    paymentRef: booking.paymentRef,
    paymentReceiptUrl: booking.paymentReceiptUrl,
    paidAt: toIso(booking.paidAt),
    createdAt: toIso(booking.createdAt) ?? new Date().toISOString(),
    updatedAt: toIso(booking.updatedAt) ?? new Date().toISOString(),
    completedAt: toIso(booking.completedAt),
    consultant: booking.consultant
      ? {
          id: booking.consultant.id,
          name: booking.consultant.name,
          title: booking.consultant.title,
          image: booking.consultant.image,
        }
      : {
          id: booking.consultantId,
          name: "Unknown consultant",
          title: "",
          image: null,
        },
    offering: booking.offering
      ? {
          sessionType: booking.offering.sessionType,
          deliveryMode: booking.offering.deliveryMode,
          durationMinutes: booking.offering.durationMinutes,
        }
      : {
          sessionType: "DISCOVERY_CALL" as const,
          deliveryMode: "VIRTUAL_STANDARD" as const,
          durationMinutes: 45,
        },
  };

  return (
    <div className="space-y-2">
      <Link
        href="/admin/consultations"
        className="inline-flex min-h-[40px] items-center gap-1 rounded-full font-sans text-sm text-text-mid hover:text-ink"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden />
        Bookings
      </Link>
      <div>
        <h1 className="font-display text-ink">{payload.clientName} · consultation</h1>
        <p className="calm-ops-sub">{booking.bookingNumber}</p>
      </div>
      <AdminConsultationDetail
        key={payload.updatedAt}
        booking={payload}
        clientId={clientProfile?.id ?? null}
        measurements={mayMeasure ? measurementFromRecord(clientProfile?.measurements ?? null) : null}
        measurementsHidden={!mayMeasure}
        quotation={booking.quotations[0] ?? null}
      />
    </div>
  );
}
