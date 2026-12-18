import Link from "next/link";
import { AlertTriangle, ChevronRight, Landmark, Monitor } from "lucide-react";
import { avatarTone, getInitials } from "@/lib/utils";
import { prisma } from "@/lib/prisma";
import { ConsultationStatus, PaymentGateway, PaymentStatus, QuoteStatus } from "@prisma/client";
import { ConsultationDeleteControl } from "@/components/admin/ConsultationDeleteControl";
import { ConsultationPaymentControl } from "@/components/admin/ConsultationPaymentControl";
import {
  getOfferingTypeIcon,
  getOfferingTypeLabel,
  getVirtualPlatformLabel,
  isOfferingTypeVirtual,
  type OfferingTypeKey,
} from "@/lib/consultation-types";
import { isVirtualDelivery } from "@/lib/consultation";
import { formatConsultationQuotationStatus } from "@/lib/consultation-quotation-status";

function formatStatus(status: ConsultationStatus) {
  return status.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

function isWithinTwoHours(confirmedDate: Date | null, confirmedTime: string | null): boolean {
  if (!confirmedDate || !confirmedTime) return false;
  const [h, m] = confirmedTime.split(":").map(Number);
  const session = new Date(confirmedDate);
  session.setUTCHours(h - 1, m, 0, 0);
  const now = Date.now();
  const diff = session.getTime() - now;
  return diff > 0 && diff <= 2 * 60 * 60 * 1000;
}

const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;

type PageProps = {
  searchParams?: Promise<{ awaitingQuote?: string }>;
};

export default async function AdminConsultationsPage({ searchParams }: PageProps) {
  const sp = (await searchParams) ?? {};
  const awaitingQuote = sp.awaitingQuote === "1" || sp.awaitingQuote === "true";
  const quoteCutoff = new Date(Date.now() - FORTY_EIGHT_HOURS_MS);

  const bookings = await prisma.consultationBooking.findMany({
    where: awaitingQuote
      ? {
          status: ConsultationStatus.COMPLETED,
          completedAt: { lte: quoteCutoff, not: null },
          quotations: { none: { status: { not: QuoteStatus.SUPERSEDED } } },
        }
      : undefined,
    orderBy: awaitingQuote ? { completedAt: "asc" } : { createdAt: "desc" },
    take: 100,
    include: {
      consultant: { select: { name: true } },
      offering: { select: { deliveryMode: true } },
      quotations: {
        where: { status: { not: QuoteStatus.SUPERSEDED } },
        orderBy: { version: "desc" },
        take: 1,
        include: {
          bespokeOrders: { select: { orderRef: true }, take: 1 },
        },
      },
    },
  });

  const pendingConfirm = await prisma.consultationBooking.count({
    where: { status: ConsultationStatus.PENDING_CONFIRMATION },
  });

  const awaitingQuoteCount = await prisma.consultationBooking.count({
    where: {
      status: ConsultationStatus.COMPLETED,
      completedAt: { lte: quoteCutoff, not: null },
      quotations: { none: { status: { not: QuoteStatus.SUPERSEDED } } },
    },
  });

  const unsentVirtual = bookings.filter((b) => {
    const isVirtual =
      (b.offeringType && isOfferingTypeVirtual(b.offeringType as OfferingTypeKey)) ||
      isVirtualDelivery(b.offering.deliveryMode);
    return (
      isVirtual &&
      !b.meetingLinkSentAt &&
      isWithinTwoHours(b.confirmedDate, b.confirmedTime) &&
      b.status !== ConsultationStatus.CANCELLED_BY_ADMIN &&
      b.status !== ConsultationStatus.CANCELLED_BY_CLIENT
    );
  });

  const alertBooking = unsentVirtual[0];

  const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
  const paidFees = bookings
    .filter((b) => b.paymentStatus === PaymentStatus.PAID)
    .reduce((sum, b) => sum + (Number(b.feeNGN) || 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-ink">Bookings</h1>
        <p className="calm-ops-sub">
          Paid and upcoming consultations ·{" "}
          <Link href="/admin/consultations/enquiries" className="underline underline-offset-2 hover:text-ink">
            enquiries
          </Link>{" "}
          come first
        </p>
      </div>

      <div className="calm-ops-kpis">
        <Link
          href="/admin/consultations"
          aria-current={!awaitingQuote ? "true" : undefined}
          className="calm-ops-kpi"
        >
          <span className="calm-ops-kpi-label">{awaitingQuote ? "All bookings" : "Bookings shown"}</span>
          <span className="calm-ops-kpi-value">{awaitingQuote ? "View" : bookings.length}</span>
        </Link>
        <div className="calm-ops-kpi">
          <span className="calm-ops-kpi-label">To confirm</span>
          <span className="calm-ops-kpi-value" data-tone={pendingConfirm > 0 ? "wine" : undefined}>
            {pendingConfirm}
          </span>
        </div>
        <Link
          href={awaitingQuote ? "/admin/consultations" : "/admin/consultations?awaitingQuote=1"}
          aria-current={awaitingQuote ? "true" : undefined}
          className="calm-ops-kpi"
        >
          <span className="calm-ops-kpi-label">Awaiting a quotation (48h+)</span>
          <span className="calm-ops-kpi-value" data-tone={awaitingQuoteCount > 0 ? "wine" : undefined}>
            {awaitingQuoteCount}
          </span>
        </Link>
        <div className="calm-ops-kpi">
          <span className="calm-ops-kpi-label">Fees paid (shown)</span>
          <span className="calm-ops-kpi-value">{naira(paidFees)}</span>
        </div>
      </div>

      {unsentVirtual.length > 0 && alertBooking && !awaitingQuote ? (
        <div className="calm-ops-card flex flex-wrap items-center justify-between gap-3 font-sans text-sm" data-accent="gold">
          <span className="flex items-center gap-2 text-warning">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
            {unsentVirtual.length} virtual consultation{unsentVirtual.length > 1 ? "s" : ""} within 2 hours — meeting
            link not sent
          </span>
          <Link href={`/admin/consultations/${alertBooking.id}`} className="calm-ops-btn" data-size="sm">
            Send link
          </Link>
        </div>
      ) : null}

      <div className="calm-ops-chips">
        <Link href="/admin/consultations" aria-current={!awaitingQuote ? "true" : undefined} className="calm-ops-chip">
          All
        </Link>
        <Link
          href="/admin/consultations?awaitingQuote=1"
          aria-current={awaitingQuote ? "true" : undefined}
          className="calm-ops-chip"
        >
          Awaiting quote
          {awaitingQuoteCount > 0 ? <span className="calm-ops-chip-count">{awaitingQuoteCount}</span> : null}
        </Link>
        {pendingConfirm > 0 && !awaitingQuote ? (
          <span className="font-sans text-sm text-warning">
            {pendingConfirm} booking{pendingConfirm === 1 ? "" : "s"} awaiting manual confirmation
          </span>
        ) : null}
      </div>

      {bookings.length === 0 ? (
        <p className="calm-ops-empty">Nothing here with this filter.</p>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <table className="pill-rows w-full min-w-[900px] text-left font-sans text-sm text-ink">
            <thead className="text-13px text-text-light">
              <tr>
                <th className="px-3 pb-1 font-normal">Client</th>
                <th className="px-3 pb-1 font-normal">Kind</th>
                <th className="px-3 pb-1 font-normal">Status</th>
                <th className="px-3 pb-1 font-normal">Quotation</th>
                <th className="px-3 pb-1 font-normal">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => {
                const isVirtual =
                  (b.offeringType && isOfferingTypeVirtual(b.offeringType as OfferingTypeKey)) ||
                  isVirtualDelivery(b.offering.deliveryMode);
                const href = `/admin/consultations/${b.id}`;
                const q = formatConsultationQuotationStatus(b.quotations[0]);
                const awaitingProof =
                  b.paymentGateway === PaymentGateway.BANK_TRANSFER && b.paymentStatus === PaymentStatus.PENDING;
                return (
                  <tr key={b.id} className="pill-clickable">
                    <td className="rounded-l-full px-3 py-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="calm-avatar" data-tone={avatarTone(b.clientName)} aria-hidden>
                          {getInitials(b.clientName)}
                        </span>
                        <div className="min-w-0">
                          <Link href={href} className="block truncate text-base font-medium text-ink hover:underline">
                            {b.clientName}
                          </Link>
                          <div className="truncate text-xs text-text-light">
                            {b.bookingNumber} · {b.clientEmail}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1.5 text-ink">
                        {isVirtual ? (
                          <Monitor className="h-4 w-4 text-text-mid" aria-hidden />
                        ) : getOfferingTypeIcon(b.offeringType) ? (
                          <Landmark className="h-4 w-4 text-text-mid" aria-hidden />
                        ) : null}
                        {getOfferingTypeLabel(b.offeringType)}
                      </div>
                      {isVirtual ? (
                        <div className="text-xs text-text-light">{getVirtualPlatformLabel(b.virtualPlatform) || "—"}</div>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className="calm-chip"
                        data-tone={
                          b.status === ConsultationStatus.COMPLETED ||
                          b.status === ConsultationStatus.CONFIRMED ||
                          b.status === ConsultationStatus.SCHEDULED
                            ? "done"
                            : b.status === ConsultationStatus.PENDING_CONFIRMATION ||
                                b.status === ConsultationStatus.PENDING_PAYMENT
                              ? "needs"
                              : b.status === ConsultationStatus.NO_SHOW
                                ? "wine"
                                : "neutral"
                        }
                      >
                        {formatStatus(b.status)}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <span className={q.className}>{q.label}</span>
                    </td>
                    <td className="rounded-r-full px-3 py-2">
                      <div className="flex flex-wrap items-center justify-end gap-3 text-13px">
                        {awaitingProof ? (
                          <ConsultationPaymentControl
                            id={b.id}
                            bookingNumber={b.bookingNumber}
                            feeNGN={Number(b.feeNGN) || 0}
                            receiptUrl={b.paymentReceiptUrl}
                            compact
                          />
                        ) : null}
                        <ConsultationDeleteControl id={b.id} bookingNumber={b.bookingNumber} />
                        <Link href={href} aria-label={`Open ${b.bookingNumber}`} className="pill-chevron">
                          <ChevronRight className="h-4 w-4" aria-hidden />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
