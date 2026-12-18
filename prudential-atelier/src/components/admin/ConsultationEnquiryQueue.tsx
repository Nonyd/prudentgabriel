"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import toast from "react-hot-toast";
import { fittingModeLabel, wearerLabel } from "@/lib/consultation-enquiry-shared";
import { adminReceiptSrc } from "@/lib/media/admin-receipt-src";
import { avatarTone, getInitials } from "@/lib/utils";

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="inline text-text-mid">{label}: </dt>
      <dd className="inline text-ink">{value}</dd>
    </div>
  );
}

type Status = "PENDING" | "APPROVED" | "BOOKED" | "DECLINED";

type Enquiry = {
  id: string;
  enquiryNumber: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  eventDate: string;
  eventType: string;
  /** Retired screening answers: only on enquiries from before 30 September 2026. */
  wearer: string | null;
  outfitType: string | null;
  notes: string | null;
  occasionDetails: string | null;
  dressCount: number | null;
  eventLocation: string | null;
  presentCity: string | null;
  presentState: string | null;
  presentCountry: string | null;
  fittingMode: string | null;
  fittingNote: string | null;
  deliveryDate: string | null;
  colourPalette: string | null;
  moodboardImages: string[];
  shortNotice: boolean;
  status: Status;
  decisionReason: string | null;
  decidedAt: string | null;
  decidedBy: string | null;
  publicTokenExpiresAt: string | null;
  bookingId: string | null;
  booking: {
    bookingNumber: string;
    status: string;
    paymentStatus: string;
    paymentReceiptUrl: string | null;
  } | null;
  createdAt: string;
};

const TABS: { status: Status; label: string }[] = [
  { status: "PENDING", label: "Waiting" },
  { status: "APPROVED", label: "Invited" },
  { status: "BOOKED", label: "Booked" },
  { status: "DECLINED", label: "Declined" },
];

const DAY_MS = 24 * 60 * 60 * 1000;

function hoursWaiting(createdAt: string): number {
  return Math.floor((Date.now() - new Date(createdAt).getTime()) / 3_600_000);
}

function waitingLabel(h: number): string {
  if (h < 1) return "just now";
  if (h < 48) return `${h}h waiting`;
  return `${Math.floor(h / 24)} days waiting`;
}

function eventLabel(ymd: string): string {
  const d = new Date(ymd);
  const days = Math.round((d.getTime() - Date.now()) / DAY_MS);
  const date = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return `${date} (${days <= 0 ? "today" : `in ${days} day${days === 1 ? "" : "s"}`})`;
}

function DecisionForm({
  enquiry,
  onDone,
}: {
  enquiry: Enquiry;
  onDone: () => void;
}) {
  const [mode, setMode] = useState<"approve" | "decline" | null>(null);
  const [reason, setReason] = useState("");
  const [notifyClient, setNotifyClient] = useState(true);
  const [busy, setBusy] = useState(false);

  async function send(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/consultations/enquiries/${enquiry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const j = (await res.json()) as { error?: unknown };
      if (!res.ok) throw new Error(typeof j.error === "string" ? j.error : "Could not save the decision");
      toast.success(
        body.action === "approve"
          ? "Approved — booking link emailed"
          : body.action === "resend"
            ? "A fresh booking link was emailed"
            : "Declined — reason recorded",
      );
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  // Same rule as RESUMABLE_BOOKING_WHERE: booked from the link but never paid.
  const unpaidBooking =
    enquiry.status === "BOOKED" &&
    enquiry.booking?.status === "PENDING_PAYMENT" &&
    (enquiry.booking.paymentStatus === "PENDING" || enquiry.booking.paymentStatus === "FAILED") &&
    !enquiry.booking.paymentReceiptUrl;

  if (enquiry.status === "APPROVED" || unpaidBooking) {
    return (
      <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-text-mid">
        {unpaidBooking ? <span className="text-ink">Not paid yet — the client can reopen the link and pay another way.</span> : null}
        <span>
          Link valid until{" "}
          {enquiry.publicTokenExpiresAt ? new Date(enquiry.publicTokenExpiresAt).toLocaleDateString("en-GB") : "—"}
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() => void send({ action: "resend" })}
          className="calm-ops-btn"
          data-variant="ghost"
          data-size="sm"
        >
          Send a fresh link
        </button>
      </div>
    );
  }
  if (enquiry.status !== "PENDING") return null;

  if (!mode) {
    return (
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={() => setMode("approve")}
          className="calm-ops-btn"
        >
          Approve
        </button>
        <button
          type="button"
          onClick={() => setMode("decline")}
          className="calm-ops-btn"
          data-variant="ghost"
        >
          Decline
        </button>
      </div>
    );
  }

  return (
    <form
      className="mt-4 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void send(mode === "approve" ? { action: "approve", reason } : { action: "decline", reason, notifyClient });
      }}
    >
      <label className="block text-xs text-text-mid">
        {mode === "approve" ? "Note (optional, recorded, not sent)" : "Why decline? (recorded, not sent to her)"}
        <textarea
          className="input-field mt-1 min-h-[70px] w-full text-sm"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required={mode === "decline"}
          minLength={mode === "decline" ? 3 : undefined}
          maxLength={1000}
        />
      </label>
      {mode === "decline" ? (
        <label className="flex items-center gap-2 text-xs text-text-mid">
          <input type="checkbox" checked={notifyClient} onChange={(e) => setNotifyClient(e.target.checked)} />
          Send her the courteous decline email
        </label>
      ) : null}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy || (mode === "decline" && reason.trim().length < 3)}
          className="calm-ops-btn"
        >
          {mode === "approve" ? "Approve and email the link" : "Decline"}
        </button>
        <button type="button" onClick={() => setMode(null)} className="calm-ops-btn" data-variant="ghost">
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Delete an enquiry that never became a booking. Who did it goes to the activity log. */
function DeleteEnquiry({ enquiry, onDone }: { enquiry: Enquiry; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  if (enquiry.bookingId) return null;

  async function remove() {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/consultations/enquiries/${enquiry.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() || undefined }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error ?? "Could not delete");
      toast.success(`Enquiry ${enquiry.enquiryNumber} deleted`);
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="calm-ops-btn"
        data-variant="danger"
        data-size="sm"
      >
        Delete enquiry
      </button>
    );
  }

  return (
    <div className="mt-3 w-full rounded-2xl border border-error/30 bg-error-soft p-4">
      <p className="text-xs text-ink">
        Delete {enquiry.enquiryNumber} and its inspiration pictures for good? This cannot be undone. Your name is
        recorded in the activity log.
      </p>
      <input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={500}
        placeholder="Reason (optional), e.g. spam, duplicate, client asked"
        className="calm-ops-field mt-2 w-full"
      />
      <div className="mt-2 flex gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void remove()}
          className="calm-ops-btn !border-wine !bg-wine !text-white"
          data-size="sm"
        >
          {busy ? "Deleting…" : "Delete permanently"}
        </button>
        <button type="button" disabled={busy} onClick={() => setOpen(false)} className="calm-ops-btn" data-variant="ghost" data-size="sm">
          Cancel
        </button>
      </div>
    </div>
  );
}

export function ConsultationEnquiryQueue({ openId }: { openId: string | null }) {
  const [status, setStatus] = useState<Status>("PENDING");
  const [items, setItems] = useState<Enquiry[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/consultations/enquiries?status=${status}`, { cache: "no-store" });
      const j = (await res.json()) as { items?: Enquiry[] };
      setItems(j.items ?? []);
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!openId || loading) return;
    document.getElementById(`enquiry-${openId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [openId, loading]);

  return (
    <div>
      <div className="calm-ops-chips">
        {TABS.map((t) => (
          <button
            key={t.status}
            type="button"
            onClick={() => setStatus(t.status)}
            className="calm-ops-chip"
            aria-pressed={status === t.status}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="mt-6 font-sans text-sm text-text-mid">Loading…</p>
      ) : items.length === 0 ? (
        <p className="calm-ops-empty mt-6">Nothing here with this filter.</p>
      ) : (
        <ul className="mt-6 space-y-4">
          {items.map((e) => {
            const h = hoursWaiting(e.createdAt);
            const overdue = e.status === "PENDING" && h >= 24;
            return (
              <li
                key={e.id}
                id={`enquiry-${e.id}`}
                className={clsx(
                  "calm-ops-card font-sans text-sm",
                  openId === e.id ? "!border-choc" : overdue ? "!border-[#ead9b4]" : "",
                )}
                data-accent={overdue ? "gold" : undefined}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="calm-avatar" data-tone={avatarTone(e.clientName)} aria-hidden>
                      {getInitials(e.clientName)}
                    </span>
                    <div className="min-w-0">
                    <p className="text-lg font-medium text-ink">{e.clientName}</p>
                    <p className="text-xs text-text-light">{e.enquiryNumber}</p>
                    <p className="text-xs text-text-mid">
                      <a href={`tel:${e.clientPhone}`} className="underline">
                        {e.clientPhone}
                      </a>{" "}
                      · {e.clientEmail}
                    </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {e.shortNotice ? (
                      <span className="calm-chip" data-tone="wine">Short notice — call her</span>
                    ) : null}
                    {e.status === "PENDING" ? (
                      <span className="calm-chip" data-tone={overdue ? "needs" : "neutral"}>
                        {waitingLabel(h)}
                      </span>
                    ) : null}
                  </div>
                </div>

                <dl className="mt-4 grid gap-x-6 gap-y-1.5 text-13px sm:grid-cols-2">
                  <div>
                    <dt className="inline text-text-mid">Event: </dt>
                    <dd className="inline text-ink">
                      {e.eventType}
                      {e.occasionDetails ? ` (${e.occasionDetails})` : ""}, {eventLabel(e.eventDate)}
                    </dd>
                  </div>
                  {e.eventLocation ? <Fact label="Event at" value={e.eventLocation} /> : null}
                  {e.dressCount ? <Fact label="Dresses" value={String(e.dressCount)} /> : null}
                  {e.deliveryDate ? <Fact label="Needed by" value={eventLabel(e.deliveryDate)} /> : null}
                  {e.presentCity || e.presentCountry ? (
                    <Fact label="Lives in" value={[e.presentCity, e.presentState, e.presentCountry].filter(Boolean).join(", ")} />
                  ) : null}
                  {e.fittingMode ? (
                    <Fact
                      label="Fittings"
                      value={`${fittingModeLabel(e.fittingMode)}${e.fittingNote ? ` · ${e.fittingNote}` : ""}`}
                    />
                  ) : null}
                  {e.colourPalette ? (
                    <div>
                      <dt className="inline text-text-mid">Colour palette: </dt>
                      <dd className="inline text-ink">
                        {(e.colourPalette.match(/#[0-9a-f]{6}\b/gi) ?? []).map((hex, i) => (
                          <span
                            key={i}
                            title={hex}
                            className="mr-1 inline-block h-3.5 w-3.5 rounded-full border border-sand align-[-2px]"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                        {e.colourPalette}
                      </dd>
                    </div>
                  ) : null}
                  {e.wearer ? <Fact label="Wearer" value={wearerLabel(e.wearer)} /> : null}
                  {e.outfitType ? <Fact label="Outfit" value={e.outfitType} /> : null}
                  <div>
                    <dt className="inline text-text-mid">Received: </dt>
                    <dd className="inline text-ink">{new Date(e.createdAt).toLocaleString("en-GB")}</dd>
                  </div>
                </dl>
                {e.notes ? <p className="mt-3 whitespace-pre-line text-sm text-ink">{e.notes}</p> : null}
                {e.moodboardImages.length ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {e.moodboardImages.map((src) => (
                      <a key={src} href={adminReceiptSrc(src)} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element -- private media, served by our own route */}
                        <img src={adminReceiptSrc(src)} alt="" className="h-20 w-20 rounded-xl border border-sand object-cover" />
                      </a>
                    ))}
                  </div>
                ) : null}

                {e.decisionReason ? (
                  <p className="mt-3 text-xs text-text-mid">
                    {e.status === "DECLINED" ? "Declined" : "Approved"} by {e.decidedBy ?? "—"}
                    {e.decidedAt ? ` on ${new Date(e.decidedAt).toLocaleDateString("en-GB")}` : ""}: {e.decisionReason}
                  </p>
                ) : null}
                {e.bookingId && e.booking ? (
                  <p className="mt-2 text-xs">
                    Booked as{" "}
                    <Link href={`/admin/consultations/${e.bookingId}`} className="font-medium text-ink underline underline-offset-2">
                      {e.booking.bookingNumber}
                    </Link>
                  </p>
                ) : null}

                <DecisionForm enquiry={e} onDone={() => void load()} />
                <div className="mt-3 flex justify-end">
                  <DeleteEnquiry enquiry={e} onDone={() => void load()} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
