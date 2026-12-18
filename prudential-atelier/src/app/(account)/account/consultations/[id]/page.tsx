import Link from "next/link";
import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { ConsultationStatus, PaymentStatus } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  getDeliveryModeLabel,
  getSessionTypeLabel,
  isVirtualDelivery,
} from "@/lib/consultation";
import { ConsultationBookingActions } from "@/components/account/ConsultationBookingActions";
import { clientMediaSrcs } from "@/lib/media/client-media-src";
import { provenEmail } from "@/lib/email-verification";
import { avatarTone, getInitials } from "@/lib/utils";

function statusLabel(status: ConsultationStatus) {
  switch (status) {
    case ConsultationStatus.CONFIRMED:
      return "Confirmed";
    case ConsultationStatus.PENDING_CONFIRMATION:
      return "Pending confirmation";
    case ConsultationStatus.COMPLETED:
      return "Completed";
    case ConsultationStatus.CANCELLED_BY_CLIENT:
    case ConsultationStatus.CANCELLED_BY_ADMIN:
      return "Cancelled";
    case ConsultationStatus.NO_SHOW:
      return "No show";
    case ConsultationStatus.RESCHEDULED:
      return "Rescheduled";
    case ConsultationStatus.PENDING_PAYMENT:
      return "Pending payment";
    case ConsultationStatus.SCHEDULED:
      return "Scheduled";
    case ConsultationStatus.IN_SESSION:
      return "In session";
    default:
      return String(status);
  }
}

function statusTone(status: ConsultationStatus): "done" | "needs" | "wine" | "neutral" {
  switch (status) {
    case ConsultationStatus.CONFIRMED:
    case ConsultationStatus.COMPLETED:
    case ConsultationStatus.SCHEDULED:
      return "done";
    case ConsultationStatus.PENDING_CONFIRMATION:
    case ConsultationStatus.PENDING_PAYMENT:
    case ConsultationStatus.RESCHEDULED:
    case ConsultationStatus.IN_SESSION:
      return "needs";
    case ConsultationStatus.CANCELLED_BY_CLIENT:
    case ConsultationStatus.CANCELLED_BY_ADMIN:
    case ConsultationStatus.NO_SHOW:
      return "wine";
    default:
      return "neutral";
  }
}

function shortWatDate(date: Date): string {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });
}

function PictureGrid({ urls }: { urls: string[] }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      {urls.map((url) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="relative aspect-[4/5] overflow-hidden rounded-[10px] border border-sand/60 transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9a84c] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
        >
          <Image src={url} alt="" fill className="object-cover" sizes="200px" unoptimized />
        </a>
      ))}
    </div>
  );
}

function formatWatDate(date: Date | null): string {
  if (!date) return "—";
  return date.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Lagos",
  });
}

export default async function AccountConsultationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();
  const userId = session!.user!.id!;
  const email = await provenEmail(userId);

  const booking = await prisma.consultationBooking.findFirst({
    where: {
      id,
      OR: [{ userId }, ...(email ? [{ clientEmail: email }] : [])],
    },
    include: {
      consultant: { select: { name: true, title: true, image: true } },
      offering: { select: { sessionType: true, deliveryMode: true, durationMinutes: true } },
      enquiry: { select: { moodboardImages: true } },
    },
  });

  if (!booking) notFound();

  // The booking is hers (matched above), so her private pictures are signed for her.
  const referenceImages = clientMediaSrcs([
    ...new Set([...(booking.enquiry?.moodboardImages ?? []), ...booking.referenceImages]),
  ]);
  const moodboardImages = clientMediaSrcs(booking.moodboardImages);

  const isVirtual = isVirtualDelivery(booking.offering.deliveryMode);
  const when =
    booking.status === ConsultationStatus.CONFIRMED && booking.confirmedDate
      ? `${formatWatDate(booking.confirmedDate)}${booking.confirmedTime ? ` at ${booking.confirmedTime} WAT` : ""}`
      : booking.preferredDate1
        ? `Preferred: ${formatWatDate(booking.preferredDate1)}`
        : statusLabel(booking.status);

  const titleDate = booking.confirmedDate ?? booking.preferredDate1;
  const title = titleDate
    ? `Consultation · ${titleDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Africa/Lagos" })}`
    : "Consultation";

  // Only what the booking records: when it was made, paid and confirmed.
  const timeline: Array<{ label: string; date: Date; tone: "done" | "now" }> = [];
  if (booking.confirmedDate && booking.status === ConsultationStatus.CONFIRMED) {
    timeline.push({ label: "Session confirmed", date: booking.confirmedDate, tone: "now" });
  }
  if (booking.paidAt && booking.paymentStatus === PaymentStatus.PAID) {
    timeline.push({ label: "Fee paid", date: booking.paidAt, tone: "done" });
  }
  timeline.push({ label: `Booked · ${booking.bookingNumber}`, date: booking.createdAt, tone: "done" });

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <Link href="/account/consultations" className="calm-account-back self-start">
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        Consultations
      </Link>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <h1 className="calm-account-title">{title}</h1>
          <p className="calm-account-lede">
            {getSessionTypeLabel(booking.offering.sessionType)} · {getDeliveryModeLabel(booking.offering.deliveryMode)} ·
            with {booking.consultant.name}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <span className="calm-chip" data-tone={statusTone(booking.status)}>
              {statusLabel(booking.status)}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <a
            className="calm-account-btn-ghost"
            href={`mailto:hello@prudentgabriel.com?subject=Consultation%20${encodeURIComponent(booking.bookingNumber)}`}
          >
            Questions about this booking?
          </a>
          <Link href="/consultation" className="calm-account-btn">
            Book another
          </Link>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          {booking.status === ConsultationStatus.PENDING_CONFIRMATION ? (
            <section className="calm-account-card flex flex-col gap-2 border-l-[3px] border-l-[#c9a84c] px-5 py-5 sm:px-6">
              <h2 className="calm-account-h2">We&apos;re confirming your session time</h2>
              <p className="font-sans text-sm text-text-mid">
                You&apos;ll receive an email once your date and time are confirmed — usually within 24 hours.
              </p>
              {booking.preferredDate1 ? (
                <ul className="mt-1 space-y-1 font-sans text-sm text-ink">
                  <li>Preferred: {formatWatDate(booking.preferredDate1)}</li>
                  {booking.preferredDate2 ? <li>Alternative: {formatWatDate(booking.preferredDate2)}</li> : null}
                  {booking.preferredDate3 ? <li>Alternative: {formatWatDate(booking.preferredDate3)}</li> : null}
                </ul>
              ) : null}
            </section>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <section className="calm-account-card flex flex-col gap-2 px-5 py-5 sm:px-6">
              <h2 className="calm-account-h2">Occasion</h2>
              <p className="font-sans text-[15px] leading-relaxed text-ink">{booking.occasion}</p>
            </section>
            {!isVirtual && booking.atelierAddress ? (
              <section className="calm-account-card flex flex-col gap-2 px-5 py-5 sm:px-6">
                <h2 className="calm-account-h2">Location</h2>
                <p className="font-sans text-[15px] leading-relaxed text-ink">{booking.atelierAddress}</p>
              </section>
            ) : null}
          </div>

          {booking.description ? (
            <section className="calm-account-card flex flex-col gap-2 px-5 py-5 sm:px-6">
              <h2 className="calm-account-h2">Your brief</h2>
              <p className="whitespace-pre-wrap font-sans text-[15px] leading-relaxed text-ink">{booking.description}</p>
            </section>
          ) : null}

          {referenceImages.length > 0 ? (
            <section className="calm-account-card flex flex-col gap-3 px-5 py-5 sm:px-6">
              <h2 className="calm-account-h2">Your reference pictures</h2>
              <PictureGrid urls={referenceImages} />
            </section>
          ) : null}

          {moodboardImages.length > 0 ? (
            <section className="calm-account-card flex flex-col gap-3 px-5 py-5 sm:px-6">
              <h2 className="calm-account-h2">Your mood board</h2>
              <PictureGrid urls={moodboardImages} />
              {booking.moodboardNotes ? (
                <p className="font-display text-lg italic text-text-mid">&ldquo;{booking.moodboardNotes}&rdquo;</p>
              ) : null}
            </section>
          ) : null}
        </div>

        <aside className="flex flex-col gap-4">
          <section className="calm-account-card flex flex-col gap-4 px-5 py-5">
            <div className="flex items-center gap-3">
              {booking.consultant.image ? (
                <Image
                  src={booking.consultant.image}
                  alt=""
                  width={56}
                  height={56}
                  className="h-14 w-14 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span className="calm-avatar h-14 w-14 text-base" data-tone={avatarTone(booking.consultant.name)} aria-hidden>
                  {getInitials(booking.consultant.name)}
                </span>
              )}
              <div className="min-w-0">
                <p className="font-display text-[22px] font-semibold leading-tight text-choc dark:text-cream">
                  {booking.consultant.name}
                </p>
                {booking.consultant.title ? (
                  <p className="font-sans text-[13px] text-text-mid">{booking.consultant.title}</p>
                ) : null}
              </div>
            </div>
            <div className="calm-account-inset px-4 py-3">
              <p className="font-sans text-[15px] font-medium text-ink">{when}</p>
              <p className="mt-0.5 font-sans text-[13px] text-text-mid">
                Up to {booking.offering.durationMinutes} minutes
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 font-sans">
              <div>
                <dt className="text-[13px] text-text-mid">Fee</dt>
                <dd className="mt-0.5 text-[15px] text-ink">₦{Math.round(booking.feeNGN).toLocaleString("en-NG")}</dd>
              </div>
              <div>
                <dt className="text-[13px] text-text-mid">Payment</dt>
                <dd className="mt-0.5 text-[15px] text-ink">
                  {booking.paymentStatus.charAt(0) + booking.paymentStatus.slice(1).toLowerCase()}
                  {booking.paymentGateway ? (
                    <span className="block text-[12px] text-text-mid">{booking.paymentGateway}</span>
                  ) : null}
                </dd>
              </div>
              {booking.paidAt && booking.paymentStatus === PaymentStatus.PAID ? (
                <div className="col-span-2">
                  <dt className="text-[13px] text-text-mid">Paid</dt>
                  <dd className="mt-0.5 text-[15px] text-ink">{formatWatDate(booking.paidAt)}</dd>
                </div>
              ) : null}
            </dl>
            <ConsultationBookingActions
              bookingId={booking.id}
              status={booking.status}
              confirmedDate={booking.confirmedDate?.toISOString() ?? null}
              meetingLink={booking.meetingLink}
            />
          </section>

          <section className="calm-account-card flex flex-col gap-3 px-5 py-5">
            <h2 className="calm-account-h2">Timeline</h2>
            <ol className="flex flex-col gap-3">
              {timeline.map((t) => (
                <li key={t.label} className="flex gap-3">
                  <span className="calm-account-dot" data-tone={t.tone} aria-hidden />
                  <div>
                    <p className="font-sans text-[14px] text-ink">{t.label}</p>
                    <p className="font-sans text-[12px] text-text-mid">{shortWatDate(t.date)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
