import Link from "next/link";
import Image from "next/image";
import { ChevronRight } from "lucide-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ConsultationStatus } from "@prisma/client";
import { getDeliveryModeLabel, getSessionTypeLabel } from "@/lib/consultation";
import { provenEmail } from "@/lib/email-verification";
import { avatarTone, getInitials } from "@/lib/utils";

function statusLabel(status: ConsultationStatus) {
  switch (status) {
    case ConsultationStatus.CONFIRMED:
      return "Confirmed";
    case ConsultationStatus.PENDING_CONFIRMATION:
      return "Pending";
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
    default:
      return String(status);
  }
}

function statusTone(status: ConsultationStatus): "done" | "needs" | "wine" | "neutral" {
  switch (status) {
    case ConsultationStatus.CONFIRMED:
    case ConsultationStatus.COMPLETED:
      return "done";
    case ConsultationStatus.PENDING_CONFIRMATION:
    case ConsultationStatus.PENDING_PAYMENT:
    case ConsultationStatus.RESCHEDULED:
      return "needs";
    case ConsultationStatus.CANCELLED_BY_CLIENT:
    case ConsultationStatus.CANCELLED_BY_ADMIN:
    case ConsultationStatus.NO_SHOW:
      return "wine";
    default:
      return "neutral";
  }
}

const UPCOMING: ConsultationStatus[] = [
  ConsultationStatus.CONFIRMED,
  ConsultationStatus.PENDING_CONFIRMATION,
  ConsultationStatus.PENDING_PAYMENT,
  ConsultationStatus.RESCHEDULED,
];

const FILTERS = [
  { key: "all", label: "All" },
  { key: "upcoming", label: "Upcoming" },
  { key: "past", label: "Past" },
] as const;

export default async function AccountConsultationsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string }>;
}) {
  const { show: showParam } = await searchParams;
  const show = showParam === "upcoming" || showParam === "past" ? showParam : "all";
  const session = await auth();
  // Bookings made under her email before she signed up show once she has proven it.
  const email = await provenEmail(session!.user!.id!);
  const bookings = await prisma.consultationBooking.findMany({
    where: {
      OR: [{ userId: session!.user!.id! }, ...(email ? [{ clientEmail: email }] : [])],
    },
    orderBy: { createdAt: "desc" },
    include: {
      consultant: { select: { name: true, image: true } },
      offering: { select: { sessionType: true, deliveryMode: true, durationMinutes: true } },
    },
  });

  const shown = bookings.filter((b) =>
    show === "all" ? true : show === "upcoming" ? UPCOMING.includes(b.status) : !UPCOMING.includes(b.status),
  );

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <h1 className="calm-account-title">Consultations</h1>
          <p className="calm-account-lede">
            Your appointments with the studio · {bookings.length} booking{bookings.length === 1 ? "" : "s"}
          </p>
        </div>
        <Link href="/consultation" className="calm-account-btn shrink-0 self-start sm:self-auto">
          Book a consultation
        </Link>
      </header>

      {bookings.length === 0 ? (
        <div className="calm-account-card flex flex-col items-center px-6 py-12 text-center">
          <p className="font-display text-2xl text-choc dark:text-cream">No consultations booked yet.</p>
          <p className="mt-2 font-sans text-sm text-text-mid">Every piece begins with a conversation.</p>
          <Link href="/consultation" className="calm-account-btn mt-6">
            Book a consultation
          </Link>
        </div>
      ) : (
        <>
          <nav aria-label="Filter consultations" className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <Link
                key={f.key}
                href={f.key === "all" ? "/account/consultations" : `/account/consultations?show=${f.key}`}
                aria-current={show === f.key ? "true" : undefined}
                className="calm-account-chip"
                scroll={false}
              >
                {f.label}
              </Link>
            ))}
          </nav>

          {shown.length === 0 ? (
            <p className="py-10 text-center font-display text-2xl text-text-mid">Nothing here with this filter.</p>
          ) : (
            <ul className="flex flex-col gap-2.5" role="list">
              {shown.map((b) => {
                const when =
                  b.status === ConsultationStatus.CONFIRMED && b.confirmedDate
                    ? `${b.confirmedDate.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Lagos" })}${b.confirmedTime ? ` · ${b.confirmedTime} WAT` : ""}`
                    : `Booked ${b.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" })}`;
                return (
                  <li key={b.id} className="calm-account-row flex-wrap sm:flex-nowrap">
                    {b.consultant.image ? (
                      <Image
                        src={b.consultant.image}
                        alt=""
                        width={40}
                        height={40}
                        className="h-10 w-10 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <span className="calm-avatar" data-tone={avatarTone(b.consultant.name)} aria-hidden>
                        {getInitials(b.consultant.name)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1 basis-48">
                      <Link
                        href={`/account/consultations/${b.id}`}
                        className="block truncate font-sans text-[16px] font-medium text-ink after:absolute after:inset-0 after:rounded-[40px] focus-visible:outline-none"
                      >
                        {when}
                      </Link>
                      <p className="truncate font-sans text-[13px] text-text-mid">
                        {getSessionTypeLabel(b.offering.sessionType)} · {getDeliveryModeLabel(b.offering.deliveryMode)} · with{" "}
                        {b.consultant.name}
                      </p>
                      {b.description ? (
                        <p className="mt-0.5 line-clamp-1 font-sans text-xs text-text-light">{b.description}</p>
                      ) : null}
                    </div>
                    <span className="hidden shrink-0 font-sans text-xs text-text-light md:inline">{b.bookingNumber}</span>
                    <span className="calm-chip shrink-0" data-tone={statusTone(b.status)}>
                      {statusLabel(b.status)}
                    </span>
                    {b.status === ConsultationStatus.CONFIRMED && b.meetingLink ? (
                      <a
                        href={b.meetingLink}
                        target="_blank"
                        rel="noreferrer"
                        className="calm-account-btn relative z-[1] min-h-[36px] shrink-0 px-4 text-[13px]"
                      >
                        Join meeting
                      </a>
                    ) : null}
                    <span className="pill-chevron shrink-0" aria-hidden>
                      <ChevronRight className="h-4 w-4" strokeWidth={2} />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
