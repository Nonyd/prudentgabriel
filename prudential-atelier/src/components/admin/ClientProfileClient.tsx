"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { STAGE_LABELS } from "@/lib/bespoke-stages";
import {
  atelierExtrasFrom,
  DEFAULT_ATELIER_SHEET,
  measurementSheetRows,
  type AtelierMeasurementField,
} from "@/lib/atelier/measurement-fields-shared";
import { avatarTone, formatDate, formatPrice, getInitials } from "@/lib/utils";

type ClientDetail = {
  id: string;
  loyaltyTier: string;
  loyaltyPoints: number;
  totalSpend: number;
  preferredSilhouettes: string[];
  preferredColors: string[];
  budgetRange: string | null;
  user: {
    name: string | null;
    email: string;
    phone: string | null;
    createdAt: string;
    orders: { id: string; orderNumber: string; status: string; total: number; createdAt: string }[];
    consultationBookings: {
      id: string;
      bookingNumber: string;
      status: string;
      confirmedDate: string | null;
      createdAt: string;
    }[];
  };
  measurements: {
    bust: number | null;
    waist: number | null;
    hips: number | null;
    shoulderWidth: number | null;
    sleeveLength: number | null;
    dressLength: number | null;
    thigh: number | null;
    inseam: number | null;
    neck: number | null;
    armhole: number | null;
    /** The atelier sheet's own fields (and the shop's custom-size extras). */
    values?: unknown;
    unit: string;
    notes: string | null;
  } | null;
  bespokeOrders: {
    id: string;
    orderRef: string;
    currentStage: string;
    status: string;
    totalAmount: number | null;
    createdAt: string;
  }[];
  moodboards: { id: string; title: string; images: string[]; createdAt: string }[];
  adminNotes: { id: string; note: string; addedByName: string | null; createdAt: string }[];
  eventDates: { id: string; label: string; date: string }[];
  payments?: {
    id: string;
    reference: string;
    amount: number;
    currency: string;
    purpose: string;
    status: string;
    createdAt: string;
    confirmedAt: string | null;
  }[];
};

const STATUS_TONE: Record<string, "done" | "needs" | "wine" | "neutral"> = {
  DELIVERED: "done",
  READY: "done",
  CONFIRMED: "neutral",
  CANCELLED: "wine",
  REFUNDED: "wine",
  FAILED: "wine",
  REJECTED: "wine",
  COMPLETED: "done",
  PENDING: "needs",
};

function words(value: string) {
  const w = value.toLowerCase().replace(/_/g, " ");
  return w.charAt(0).toUpperCase() + w.slice(1);
}

const pillPrimary =
  "inline-flex min-h-[40px] items-center rounded-full bg-choc px-5 font-sans text-sm text-cream hover:opacity-90 disabled:opacity-50";
const pillSecondary =
  "inline-flex min-h-[40px] items-center rounded-full border border-sand px-4 font-sans text-sm text-ink hover:border-nut disabled:opacity-50";

export function ClientProfileClient({ clientId, tabs }: { clientId: string; tabs?: React.ReactNode }) {
  const [item, setItem] = useState<ClientDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [noteText, setNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [freshNoteId, setFreshNoteId] = useState<string | null>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [communications, setCommunications] = useState<
    { id: string; date: string; subject: string; type: string; status: string }[]
  >([]);

  /** The house measurement sheet, for the names and order of her figures. */
  const [sheet, setSheet] = useState<AtelierMeasurementField[]>(DEFAULT_ATELIER_SHEET);
  useEffect(() => {
    void fetch("/api/atelier/measurement-fields")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { fields?: AtelierMeasurementField[] } | null) => {
        if (j?.fields?.length) setSheet(j.fields);
      })
      .catch(() => undefined);
  }, []);

  const refresh = useCallback(async (): Promise<ClientDetail | null> => {
    const [profileRes, commRes] = await Promise.all([
      fetch(`/api/clients/${clientId}`),
      fetch(`/api/clients/${clientId}/communications`),
    ]);
    if (!profileRes.ok) {
      toast.error("Failed to load client");
      setLoading(false);
      return null;
    }
    const data = (await profileRes.json()) as { item: ClientDetail };
    setItem(data.item);
    if (commRes.ok) {
      const comm = (await commRes.json()) as {
        items: { id: string; date: string; subject: string; type: string; status: string }[];
      };
      setCommunications(comm.items);
    }
    setLoading(false);
    return data.item;
  }, [clientId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function sendCustomEmail() {
    if (!emailSubject.trim() || !emailBody.trim()) return;
    setSendingEmail(true);
    try {
      const res = await fetch(`/api/clients/${clientId}/communications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject: emailSubject, body: emailBody }),
      });
      if (!res.ok) {
        toast.error("Failed to send email");
        return;
      }
      toast.success("Email sent");
      setEmailOpen(false);
      setEmailSubject("");
      setEmailBody("");
      await refresh();
    } finally {
      setSendingEmail(false);
    }
  }

  async function addNote() {
    if (!noteText.trim()) return;
    setSavingNote(true);
    try {
      const before = new Set((item?.adminNotes ?? []).map((n) => n.id));
      const res = await fetch(`/api/clients/${clientId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: noteText }),
      });
      if (!res.ok) {
        toast.error("Failed to add note");
        return;
      }
      toast.success("Note added");
      setNoteText("");
      const next = await refresh();
      setFreshNoteId(next?.adminNotes.find((n) => !before.has(n.id))?.id ?? null);
    } finally {
      setSavingNote(false);
    }
  }

  function focusNote() {
    const el = noteRef.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    el.focus({ preventScroll: true });
  }

  if (loading) {
    return (
      <div className="space-y-6">
        {tabs}
        <p className="font-sans text-sm text-text-mid">Loading client…</p>
      </div>
    );
  }
  if (!item) {
    return (
      <div className="space-y-6">
        {tabs}
        <div className="card-surface p-8 text-center">
          <p className="font-display text-xl text-ink">Client not found</p>
          <Link href="/admin/clients" className={`${pillSecondary} mt-4`}>
            Back to clients
          </Link>
        </div>
      </div>
    );
  }

  const name = item.user.name ?? item.user.email;
  const measurementRows = item.measurements
    ? measurementSheetRows(sheet, {
        ...item.measurements,
        extra: atelierExtrasFrom(item.measurements.values as Record<string, unknown> | null | undefined),
      })
    : [];
  const taste = [...item.preferredSilhouettes, ...item.preferredColors];
  const notes = [...item.adminNotes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="space-y-8">
      <div className="space-y-6">
        <header className="flex flex-wrap items-center gap-4 sm:gap-5">
          <span className="calm-avatar calm-client-avatar" data-tone={avatarTone(name)} aria-hidden>
            {getInitials(name)}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="font-display leading-tight text-ink">{name}</h1>
            <p className="mt-1 break-words font-sans text-sm text-text-mid">
              {[item.user.email, item.user.phone].filter(Boolean).join(" · ")}
            </p>
            <p className="font-sans text-sm text-text-mid">Client since {formatDate(item.user.createdAt, "MMMM yyyy")}</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="calm-chip" data-tone="needs">{item.loyaltyTier}</span>
              {item.budgetRange ? <span className="calm-tag">Budget {item.budgetRange}</span> : null}
              {taste.slice(0, 4).map((t) => (
                <span key={t} className="calm-tag">
                  {t}
                </span>
              ))}
            </div>
          </div>
          <div className="flex w-full flex-wrap gap-2 lg:w-auto lg:max-w-[28rem] lg:justify-end">
            <Link href="/admin/bespoke" className={pillPrimary}>
              Create bespoke order
            </Link>
            <Link href="/admin/consultations" className={pillSecondary}>
              Book consultation
            </Link>
            <Link href="/admin/invoices/new" className={pillSecondary}>
              Send invoice
            </Link>
            <button type="button" className={pillSecondary} onClick={() => setEmailOpen(true)}>
              Send message
            </button>
            <button type="button" className={pillSecondary} onClick={focusNote}>
              Add note
            </button>
          </div>
        </header>

        {tabs}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Figure label="Lifetime spend" value={formatPrice(item.totalSpend, "NGN")} />
        <Figure label="Commissions" value={String(item.bespokeOrders.length)} />
        <Figure label="Shop orders" value={String(item.user.orders.length)} />
        <Figure label="Prudent Points" value={item.loyaltyPoints.toLocaleString("en-NG")} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <Card title="Commissions and orders">
            {item.bespokeOrders.length + item.user.orders.length === 0 ? (
              <Empty />
            ) : (
              <ul className="-mx-2 divide-y divide-sand/60">
                {item.bespokeOrders.map((o) => (
                  <li key={o.id}>
                    <Row
                      href={`/admin/bespoke/${o.id}`}
                      title={o.orderRef}
                      sub="Bespoke"
                      chip={
                        o.status === "DELIVERED" || o.status === "CANCELLED"
                          ? words(o.status)
                          : (STAGE_LABELS[o.currentStage as keyof typeof STAGE_LABELS] ?? words(o.currentStage))
                      }
                      tone={STATUS_TONE[o.status] ?? "neutral"}
                      end={formatDate(o.createdAt)}
                    />
                  </li>
                ))}
                {item.user.orders.map((o) => (
                  <li key={o.id}>
                    <Row
                      href={`/admin/orders/${o.id}`}
                      title={o.orderNumber}
                      sub={`Shop · ${formatPrice(o.total, "NGN")}`}
                      chip={words(o.status)}
                      tone={STATUS_TONE[o.status] ?? "neutral"}
                      end={formatDate(o.createdAt)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {item.measurements ? (
            <Card title="Measurements" aside={<span className="font-sans text-xs text-text-mid">Unit: {item.measurements.unit}</span>}>
              {measurementRows.length === 0 ? (
                <p className="font-sans text-sm text-text-mid">None taken yet.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                  {measurementRows.map((r) => (
                    <div key={r.key} className="calm-client-figure rounded-xl px-3.5 py-3">
                      <p className="font-sans text-xs text-text-mid">{r.label}</p>
                      <p className="mt-0.5 font-sans text-base font-medium text-ink">{r.value}</p>
                    </div>
                  ))}
                </div>
              )}
              {item.measurements.notes ? (
                <p className="mt-3 whitespace-pre-line font-sans text-sm text-text-mid">{item.measurements.notes}</p>
              ) : null}
            </Card>
          ) : null}

          <Card title="Payments">
            {(item.payments ?? []).length === 0 ? (
              <Empty />
            ) : (
              <ul className="divide-y divide-sand/60">
                {(item.payments ?? []).map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 font-sans text-sm">
                    <div className="min-w-0">
                      <p className="text-ink">{words(p.purpose)}</p>
                      <p className="truncate text-xs text-text-mid">
                        {formatDate(p.confirmedAt ?? p.createdAt)} · {p.reference}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="calm-chip" data-tone={p.status === "PAID" || p.status === "CONFIRMED" ? "done" : (STATUS_TONE[p.status] ?? "neutral")}>
                        {words(p.status)}
                      </span>
                      <span className="font-medium text-ink">{formatPrice(p.amount, (p.currency as "NGN") || "NGN")}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Consultations">
            {item.user.consultationBookings.length === 0 ? (
              <Empty />
            ) : (
              <ul className="divide-y divide-sand/60">
                {item.user.consultationBookings.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3 font-sans text-sm">
                    <span className="text-ink">{b.bookingNumber}</span>
                    <span className="flex items-center gap-3">
                      <span className="calm-chip" data-tone={STATUS_TONE[b.status] ?? "neutral"}>
                        {words(b.status)}
                      </span>
                      <span className="text-xs text-text-mid">{formatDate(b.confirmedDate ?? b.createdAt)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {item.moodboards.length > 0 ? (
            <Card title="Mood boards">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {item.moodboards.flatMap((m) =>
                  m.images.slice(0, 1).map((url) => (
                    <a
                      key={m.id}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="calm-client-thumb block overflow-hidden rounded-xl border border-sand/70"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt={m.title} className="aspect-square w-full object-cover" loading="lazy" />
                      <span className="block truncate px-2.5 py-2 font-sans text-xs text-text-mid">{m.title}</span>
                    </a>
                  )),
                )}
              </div>
            </Card>
          ) : null}
        </div>

        <div className="min-w-0 space-y-6">
          <Card title="Notes">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void addNote();
              }}
              className="space-y-2"
            >
              <label htmlFor="client-admin-note" className="sr-only">
                New note
              </label>
              <textarea
                id="client-admin-note"
                ref={noteRef}
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Add a note for the team"
                className="w-full rounded-xl border border-sand bg-transparent px-3 py-2.5 font-sans text-sm text-ink"
              />
              <button type="submit" disabled={savingNote || !noteText.trim()} className={pillPrimary}>
                {savingNote ? "Saving…" : "Add note"}
              </button>
            </form>
            {notes.length === 0 ? (
              <p className="mt-4 font-sans text-sm text-text-mid">No notes yet.</p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {notes.map((n) => (
                  <li
                    key={n.id}
                    className={`calm-client-figure rounded-xl px-3.5 py-3 ${n.id === freshNoteId ? "calm-client-note" : ""}`}
                  >
                    <p className="whitespace-pre-line font-sans text-sm leading-relaxed text-ink">{n.note}</p>
                    <p className="mt-1 font-sans text-xs text-text-mid">
                      {n.addedByName ?? "Admin"} · {formatDate(n.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {item.eventDates.length ? (
            <Card title="Her dates">
              <ul className="divide-y divide-sand/60">
                {item.eventDates.map((d) => (
                  <li key={d.id} className="flex justify-between gap-3 py-2.5 font-sans text-sm">
                    <span className="text-ink">{d.label}</span>
                    <span className="text-text-mid">{formatDate(d.date)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          <Card title="Communication log">
            {communications.length === 0 ? (
              <Empty />
            ) : (
              <ul className="divide-y divide-sand/60">
                {communications.map((c) => (
                  <li key={c.id} className="flex justify-between gap-4 py-3 font-sans text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-ink">{c.subject}</p>
                      <p className="text-xs text-text-mid">
                        {words(c.type)} · {words(c.status)}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-text-mid">{formatDate(c.date)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <Modal open={emailOpen} onClose={() => setEmailOpen(false)} title="Send custom email">
        <input
          type="text"
          placeholder="Subject"
          aria-label="Subject"
          value={emailSubject}
          onChange={(e) => setEmailSubject(e.target.value)}
          className="mt-4 w-full rounded-xl border border-sand bg-transparent px-3 py-2 font-sans text-sm text-ink"
        />
        <textarea
          rows={6}
          placeholder="Message body (HTML supported)"
          aria-label="Message"
          value={emailBody}
          onChange={(e) => setEmailBody(e.target.value)}
          className="mt-3 w-full rounded-xl border border-sand bg-transparent px-3 py-2 font-sans text-sm text-ink"
        />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setEmailOpen(false)}>
            Cancel
          </Button>
          <Button loading={sendingEmail} onClick={() => void sendCustomEmail()}>
            Send
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="card-surface px-4 py-3.5 sm:px-5 sm:py-4">
      <p className="font-sans text-sm text-text-mid">{label}</p>
      <p className="mt-0.5 font-display text-[1.9rem] font-semibold leading-tight text-ink">{value}</p>
    </div>
  );
}

function Card({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card-surface p-5 sm:p-6">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-[1.5rem] font-semibold leading-tight text-ink">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Empty() {
  return <p className="font-sans text-sm text-text-mid">No records</p>;
}

/** One commission or order inside a card: the whole row opens it. */
function Row({
  href,
  title,
  sub,
  chip,
  tone,
  end,
}: {
  href: string;
  title: string;
  sub: string;
  chip: string;
  tone: "done" | "needs" | "wine" | "neutral";
  end: string;
}) {
  return (
    <Link href={href} className="calm-client-row flex items-center gap-3 rounded-xl px-2 py-3 font-sans text-sm">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-ink">{title}</span>
        <span className="block truncate text-xs text-text-mid">{sub}</span>
      </span>
      <span className="calm-chip" data-tone={tone}>
        {chip}
      </span>
      <span className="hidden w-24 shrink-0 text-right text-xs text-text-mid sm:block">{end}</span>
      <span className="pill-chevron shrink-0" aria-hidden>
        <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
      </span>
    </Link>
  );
}
