"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { BespokeStage } from "@prisma/client";
import toast from "react-hot-toast";
import { ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";
import { avatarTone, formatDate, formatPrice, formatNGN, getInitials } from "@/lib/utils";
import { ClientMeasurementsPanel, type MeasurementData } from "@/components/admin/ClientMeasurementsPanel";
import { CommissionMeasurementsCard } from "@/components/admin/CommissionFilePanels";
import { UploadProgressBar } from "@/components/admin/UploadProgressBar";
import { xhrPostFormData } from "@/lib/admin-upload-xhr";
import {
  ClientFileNav,
  ClientFileStageBar,
  ClientFileSummary,
  isSectionId,
  sectionInfos,
  type SectionId,
} from "@/components/admin/ClientFileSections";
import { NOTE_MAX, NOTE_SECTION_LABELS, type NoteSection } from "@/lib/atelier/commission-notes-shared";

/**
 * Slice BC1 — the client file. Everything about her gown in one place: a side menu
 * with one section open at a time, her pictures first. What each viewer gets is decided by the API
 * (GET /api/clients/:id/file); a section that is not theirs arrives as a reason,
 * never as data, and is shown as such rather than left blank.
 *
 * Slice BD3 — the sections as the house named them on 12 October.
 *
 * Every section stays mounted and is only hidden, so words typed in one are still
 * there when she comes back to it. The open section is the page's #hash.
 */

type Hidden = { visible: false; reason: string };
type Shown<T> = { visible: true; data: T };
type Section<T> = Hidden | Shown<T>;

type FileNote = {
  /** The note row; a step's completion note has none and cannot be corrected here. */
  id?: string;
  /** The commission it is read under: a correction is posted there. */
  orderId?: string;
  section?: string;
  sectionLabel: string;
  body: string;
  authorName: string;
  createdAt: string;
  corrected: boolean;
  correction: boolean;
  /** Left at a pipeline step; sectionLabel names the step. */
  stage?: boolean;
};

type Booking = {
  id: string;
  bookingNumber: string;
  status: string;
  consultant: string;
  date: string | null;
  time: string | null;
  completedAt: string | null;
  occasion: string;
  discussed: string;
  referenceImages: string[];
  sessionNotes: string | null;
  moodboardImages: string[];
  moodboardNotes: string | null;
};
type Consultation = {
  bookings: Booking[];
  enquiries: {
    enquiryNumber: string;
    eventDate: string | null;
    eventType: string;
    /** Her answers on the enquiry form, as lines. */
    answers?: string[];
    notes: string | null;
    moodboardImages: string[];
  }[];
  moodboards: { id: string; title: string; images: string[]; notes: string | null; createdAt: string }[];
  briefs: { orderRef: string; occasion: string | null; brief: string | null; moodboardImages: string[] }[];
  notes?: FileNote[];
};
type MeasureRow = { key: string; label: string; value: number; unit: string };
type Measurements = {
  profile: { rows: MeasureRow[]; notes: string | null; firstRecordedAt: string | null; lastUpdatedAt: string | null } | null;
  orderLines: { orderNumber: string; product: string; takenAt: string | null; rows: MeasureRow[] }[];
  commissions?: { orderRef: string; source: "commission" | "client" | "none"; takenAt: string | null }[];
};
type About = {
  orderRef: string;
  occasion: string | null;
  garment: string | null;
  description: string | null;
  features: { key: string; label: string; group: string | null; note: string | null }[];
  notes: FileNote[];
}[];
type Brief = { orderId: string; orderRef: string; brief: string | null; notes: FileNote[] }[];
type Quote = {
  orderRefs: string[];
  quoteRef: string;
  status: string;
  currency: string;
  total: number;
  depositPercent: number;
  lines: { description: string; quantity: number }[];
  notes: string | null;
  agreedAt: string | null;
  expectedDeliveryDate: string | null;
}[];
type Invoices = {
  orderRef: string;
  invoices: {
    invoiceNumber: string;
    status: string;
    currency: string;
    total: number;
    depositRequired: number;
    balanceDue: number;
    dueDate: string | null;
    paidAt: string | null;
    raisedAt: string | null;
  }[];
}[];
type Balance = {
  orderRef: string;
  totalNGN: number;
  paidNGN: number;
  balanceNGN: number;
  payments: {
    reference: string;
    amount: number;
    currency: string;
    purpose: string;
    status: string;
    receiptUrl: string | null;
    createdAt: string | null;
  }[];
}[];
type SpecItem = { id: string; name: string; quantity: string | null; notes: string | null; images: string[]; kindLabel: string; issued: boolean };
type Spec = { orderRef: string; items: SpecItem[]; notes: FileNote[] }[];
type Illustrations = {
  houseMoodboards: { id: string; title: string; images: string[]; notes: string | null; createdAt: string | null }[];
  commissions: {
    orderId?: string;
    orderRef: string;
    herUploads: string[];
    sessionMoodboard: string[];
    sketches: { id: string; url: string; kind: string; uploadedAt: string | null }[];
    /** Photos uploaded on the other steps (consultation, fabric, fittings…), by step. */
    stepPhotos?: { step: string; items: { id: string; url: string; kind: string; uploadedAt: string | null }[] }[];
    designApproval: { status: string; requestedAt?: string | null; respondedAt?: string | null; clientComment?: string | null };
  }[];
};
type Fitting = {
  orderRef: string;
  stages: { stage: string; label: string | null; doneAt: string | null; history: { notes: string | null; at: string | null; by: string | null; images: string[] }[] }[];
  alterationRequests: { description: string; reason: string; status: string; at: string | null }[];
  notes: FileNote[];
}[];
type Making = {
  orderRef: string;
  currentStageLabel: string | null;
  people: { name: string; roleLabel: string; stageLabel: string | null; assignedAt: string | null }[];
}[];
type Delivery = {
  orderRef: string;
  expectedDate: string | null;
  deliveredAt: string | null;
  receiptConfirmedAt: string | null;
  confirmation: "RECEIPT_CONFIRMED" | "DELIVERED_AWAITING_CLIENT" | "DATE_SET" | "NO_DATE";
  address: { saved: string | null; clientLocation: string | null; eventLocation: string | null } | null;
  notes?: FileNote[];
}[];
type Cost = {
  orderRef: string;
  cost: {
    materials: { totalNGN: number; unpriced: number };
    sheet: { status: string; labourNGN?: number; labour?: { id: string; role: string; person: string | null; amountNGN: number }[] } | null;
    costOfProductionNGN?: number;
    agreedPriceNGN?: number;
    marginNGN?: number;
  } | null;
}[];

export type Commission = {
  id: string;
  orderRef: string;
  title: string;
  currentStage: BespokeStage;
  currentStageLabel: string | null;
  status: string;
  createdAt: string;
};

export type ClientFile = {
  client: { id: string; firstName: string | null; name?: string | null; email?: string; phone?: string | null; loyaltyTier?: string };
  scope: "house" | "workroom";
  contactHidden: boolean;
  /** Decided on the server by canPreviewClientDashboard, the same check as the preview page. */
  canViewAs: boolean;
  /** Mrs. Prudent: the pictures section shows only each order number and its pictures. */
  picturesOnly?: boolean;
  /** Admins may take pictures and house mood boards off the file. */
  canRemovePictures?: boolean;
  /** Creative Team: the whole file, view only. */
  readOnly?: boolean;
  /** The Illustrator adds sketches and design pictures to each order. */
  canUploadSketches?: boolean;
  canChangeEmail?: boolean;
  accountUserId?: string | null;
  commissions: Commission[];
  sections: {
    consultation: Section<Consultation>;
    measurements: Section<Measurements>;
    about: Section<About>;
    brief: Section<Brief>;
    quotation: Section<Quote>;
    invoice: Section<Invoices>;
    balance: Section<Balance>;
    beads: Section<Spec>;
    fabric: Section<Spec>;
    illustrations: Section<Illustrations>;
    fitting: Section<Fitting>;
    making: Section<Making>;
    delivery: Section<Delivery>;
    cost: Section<Cost>;
  };
};

const CONFIRMATION_LABEL: Record<Delivery[number]["confirmation"], string> = {
  RECEIPT_CONFIRMED: "Delivered — she has confirmed receipt",
  DELIVERED_AWAITING_CLIENT: "Delivered — waiting for her to confirm receipt",
  DATE_SET: "Expected — not yet delivered",
  NO_DATE: "No delivery date set",
};

const APPROVAL_LABEL: Record<string, string> = {
  APPROVED: "Design approved by the client",
  PENDING: "Sent for approval — waiting on the client",
  CHANGES_REQUESTED: "The client asked for changes",
  NOT_REQUESTED: "Not yet sent for approval",
};

const QUOTE_STATUS: Record<string, string> = {
  DRAFT: "Draft, not sent",
  SENT: "Sent, awaiting her answer",
  APPROVED: "Agreed",
  CONVERTED: "Agreed, commission started",
  REJECTED: "Declined",
  SUPERSEDED: "Replaced by a revision",
};

function money(amount: number, currency: string) {
  return formatPrice(amount, (["NGN", "USD", "GBP"].includes(currency) ? currency : "NGN") as "NGN" | "USD" | "GBP");
}

function date(value: string | null | undefined) {
  return value ? formatDate(value, "d MMM yyyy") : "—";
}

/** Super Admin only: change the client's sign-in email (signs her out, tells the old address). */
function ChangeClientEmail({ userId, currentEmail, onDone }: { userId: string; currentEmail: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(currentEmail);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const j = (await res.json().catch(() => ({}))) as {
        error?: string;
        changed?: boolean;
        records?: Record<string, number> | null;
      };
      if (!res.ok) throw new Error(j.error ?? "Could not change the email");
      const moved = Object.values(j.records ?? {}).reduce((s, n) => s + n, 0);
      toast.success(
        j.changed
          ? `Email changed. She has been signed out and told at her old address.${moved ? ` ${moved} of her orders, invoices and other records, and any mail still waiting to go, now use the new email.` : ""}`
          : "No change",
      );
      setOpen(false);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not change the email");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-[44px] items-center rounded-full border border-sand px-4 font-sans text-sm text-ink hover:border-nut"
      >
        Change sign-in email
      </button>
    );
  }
  return (
    <div className="card-surface mt-3 w-full max-w-md p-4">
      <label className="block font-sans text-11px uppercase tracking-[0.08em] text-text-mid" htmlFor="client-new-email">
        New sign-in email
      </label>
      <input
        id="client-new-email"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby="client-new-email-note"
        className="mt-1 w-full rounded-xl border border-input-border bg-input-bg px-3 py-2 font-sans text-sm text-ink"
      />
      <p id="client-new-email-note" className="mt-1 font-sans text-xs text-text-mid">
        She is signed out everywhere, must confirm the new address, and her old address is told about the change.
      </p>
      {error ? <p className="mt-1 font-sans text-xs text-error">{error}</p> : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void save()}
          className="inline-flex min-h-[44px] items-center rounded-full bg-choc px-5 font-sans text-sm text-cream hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "Saving…" : "Change email"}
        </button>
        <button type="button" disabled={busy} onClick={() => setOpen(false)} className="min-h-[44px] px-3 font-sans text-sm text-text-mid underline underline-offset-2">
          Cancel
        </button>
      </div>
    </div>
  );
}

export function ClientFileClient({
  clientId,
  portal = "admin",
  tabs,
  active = true,
}: {
  clientId: string;
  portal?: "admin" | "staff";
  /** The admin page's switch between the file and the record, shown under the header. */
  tabs?: React.ReactNode;
  /** False while the admin page shows the record instead; the file reloads when it is shown again. */
  active?: boolean;
}) {
  const [file, setFile] = useState<ClientFile | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/clients/${clientId}/file`);
    if (!res.ok) {
      setError(res.status === 403 ? "This client's file is not open to you." : "Could not load the client file.");
      return;
    }
    setFile((await res.json()) as ClientFile);
  }, [clientId]);

  const wasActive = useRef(false);
  useEffect(() => {
    if (active && !wasActive.current) void load();
    wasActive.current = active;
  }, [active, load]);

  const { section, chosenRef, openSection, chooseCommission } = useFileLocation(active);

  // Her newest piece still being made, unless the link names another.
  const commission = useMemo(() => {
    const list = file?.commissions ?? [];
    const newest = (rows: Commission[]) =>
      [...rows].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
    return (
      list.find((c) => c.orderRef === chosenRef) ??
      newest(list.filter((c) => c.status !== "DELIVERED" && c.status !== "CANCELLED")) ??
      newest(list) ??
      null
    );
  }, [file, chosenRef]);

  if (error || !file) {
    return (
      <div className="space-y-6">
        {tabs}
        {error ? (
          <p className="card-surface p-6 font-sans text-sm text-text-mid">{error}</p>
        ) : (
          <p className="font-sans text-sm text-text-mid">Loading the client file…</p>
        )}
      </div>
    );
  }

  const { sections: s } = file;
  const orderHref = (id: string) => (portal === "admin" ? `/admin/bespoke/${id}` : `/staff/orders/${id}`);
  const clientName = file.client.name ?? file.client.firstName ?? "Client";
  const pictures = collectPictures(s, commission?.orderRef ?? null);
  const canAddPictures = portal === "admin" && file.scope === "house";
  const infos = sectionInfos(s, commission?.orderRef ?? null, pictures.length);

  // Admins edit from the file (the notes routes and the order page check again).
  const edit: FileEdit = {
    canEdit: portal === "admin" && file.scope === "house",
    commissions: file.commissions.map((c) => ({ id: c.id, orderRef: c.orderRef })),
    chosenRef: commission?.orderRef ?? null,
    reload: () => void load(),
  };

  const contact = [file.client.email, file.client.phone].filter(Boolean).join(" · ");
  const showViewAs = portal === "admin" && file.canViewAs;
  const emailChange =
    portal === "admin" && file.canChangeEmail && file.accountUserId && file.client.email
      ? { userId: file.accountUserId, email: file.client.email }
      : null;

  return (
    <FileEditContext.Provider value={edit}>
    <OpenSectionContext.Provider value={section}>
    <div className="space-y-6">
      <header className="flex flex-wrap items-center gap-4 sm:gap-5">
        <span className="calm-avatar calm-client-avatar" data-tone={avatarTone(clientName)} aria-hidden>
          {getInitials(clientName)}
        </span>
        <div className="calm-file-heading min-w-0">
          <h1 className="break-words font-display leading-tight text-ink">{clientName}</h1>
          {commission ? (
            <p className="mt-1 break-words font-sans text-sm text-ink">
              {commission.title} <span className="text-text-mid">· {commission.orderRef}</span>
            </p>
          ) : null}
          {file.contactHidden ? (
            <p className="mt-1 font-sans text-sm text-text-mid">Contact details are kept for the client desk.</p>
          ) : contact ? (
            <p className="mt-1 break-words font-sans text-sm text-text-mid">{contact}</p>
          ) : null}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {file.client.loyaltyTier ? <span className="calm-tag">{file.client.loyaltyTier}</span> : null}
            <span className="calm-chip" data-tone="neutral">
              {file.commissions.length === 0
                ? "No commissions yet"
                : `${file.commissions.length} commission${file.commissions.length === 1 ? "" : "s"}`}
            </span>
            {file.readOnly ? (
              <span className="calm-chip" data-tone="needs">
                View only{file.canUploadSketches ? " · you can add sketches under Photos & mood board" : ""}
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex w-full flex-wrap items-start gap-2 xl:w-auto xl:justify-end">
          {emailChange ? (
            <ChangeClientEmail userId={emailChange.userId} currentEmail={emailChange.email} onDone={() => void load()} />
          ) : null}
          {showViewAs ? <ViewAsClientButton clientId={clientId} /> : null}
          {commission ? (
            <Link
              href={orderHref(commission.id)}
              className="inline-flex min-h-[44px] items-center rounded-full bg-choc px-5 font-sans text-sm text-cream hover:opacity-90"
            >
              Open the order
            </Link>
          ) : null}
        </div>
      </header>

      {tabs}

      {file.commissions.length > 1 && commission ? (
        <CommissionSwitch commissions={file.commissions} current={commission.orderRef} onChoose={chooseCommission} />
      ) : null}

      {commission ? <ClientFileStageBar commission={commission} /> : null}

      <div className="calm-file-layout">
        <ClientFileNav infos={infos} current={section} onSelect={(id) => openSection(id)} />

        <div className="min-w-0">
          <div id="overview" hidden={section !== "overview"} className="calm-file-panel scroll-mt-24">
            <div className="card-surface space-y-5 rounded-2xl p-5 md:p-6">
              {/* The owner, 18 December: her pictures and mood boards come first, they are what remind the house who she is. */}
              <PictureStrip pictures={pictures} canAdd={canAddPictures} onAll={() => openSection("illustrations", true)} />
              <ClientFileSummary
                file={file}
                orderRef={commission?.orderRef ?? null}
                infos={infos}
                canAdd={edit.canEdit}
                onSelect={(id) => openSection(id, true)}
              />
            </div>

            {/* BD6: every job she has commissioned, each its own file. */}
            <section aria-labelledby="client-commissions-title" className="mt-6">
              <h2 id="client-commissions-title" className="font-display text-24px font-semibold leading-tight text-ink">
                Her commissions
              </h2>
              {file.commissions.length === 0 ? (
                <p className="mt-3 font-sans text-sm text-text-mid">No commissions yet.</p>
              ) : (
                <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {file.commissions.map((c) => (
                    <li key={c.id} className="calm-card card-surface relative flex items-center gap-3 p-4 sm:p-5">
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-11px text-text-light">{c.orderRef}</p>
                        <Link
                          href={orderHref(c.id)}
                          className="mt-0.5 block truncate font-sans text-base font-medium text-ink after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none"
                        >
                          {c.title}
                        </Link>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <CommissionChip status={c.status} stageLabel={c.currentStageLabel} />
                          <span className="font-sans text-xs text-text-mid">Since {date(c.createdAt)}</span>
                        </div>
                      </div>
                      <span className="pill-chevron shrink-0" aria-hidden>
                        <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <FileSection id="illustrations" title="Illustration, mood board and photos" section={s.illustrations}>
            {(d) => (
              <IllustrationsView
                data={d}
                clientId={clientId}
                canAdd={portal === "admin" && file.scope === "house"}
                canRemove={portal === "admin" && Boolean(file.canRemovePictures)}
                picturesOnly={Boolean(file.picturesOnly)}
                canUploadSketches={Boolean(file.canUploadSketches)}
                onAdded={() => void load()}
              />
            )}
          </FileSection>

          <FileSection id="consultation" title="Consultation" section={s.consultation}>
            {(d) => (
              <>
                <ConsultationView data={d} />
                <CardTools section="consultation" placeholder="Add to the consultation — what she said, a call, a decision…" />
              </>
            )}
          </FileSection>

          {/* The brief sits under the consultation: what she asked for, then everything since. */}
          <FileSection id="brief" title="Production brief" section={s.brief}>
            {(d) => (
              <PerCommission rows={d}>
                {(g) => (
                  <>
                    {g.brief ? <p className="whitespace-pre-line font-sans text-sm text-ink">{g.brief}</p> : <Empty>No brief written yet.</Empty>}
                    <Notes notes={g.notes} />
                    {portal === "admin" ? (
                      <AddNote
                        section="brief"
                        commissions={[{ id: g.orderId, orderRef: g.orderRef }]}
                        placeholder="Add a note to the brief — a change she asked for, a call, a decision…"
                        onAdded={() => void load()}
                      />
                    ) : null}
                  </>
                )}
              </PerCommission>
            )}
          </FileSection>

          <FileSection id="measurements" title="Measurements" section={s.measurements}>
            {(d) => (
              <>
                <MeasurementsView data={d} />
                {portal === "admin" ? (
                  <MeasurementsEntry
                    clientId={file.client.id}
                    clientName={file.client.name ?? file.client.firstName ?? "the client"}
                    commissions={file.commissions}
                    profile={d.profile}
                    onSaved={() => void load()}
                  />
                ) : null}
              </>
            )}
          </FileSection>

          <FileSection id="about" title="About the dress" section={s.about}>
            {(d) => (
              <>
              <PerCommission rows={d}>
                {(g) => (
                  <>
                    <p className="font-sans text-sm text-ink">
                      {[g.occasion, g.garment].filter(Boolean).join(" · ") || "Occasion not recorded"}
                    </p>
                    {g.features.length ? (
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {g.features.map((f) => (
                          <li key={f.key} className="border border-sand px-3 py-1.5 font-sans text-sm text-ink">
                            {f.label}
                            {f.note ? <span className="text-text-mid"> — {f.note}</span> : null}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {g.description ? <p className="mt-2 whitespace-pre-line font-sans text-sm text-text-mid">{g.description}</p> : null}
                    <Notes notes={g.notes} />
                  </>
                )}
              </PerCommission>
              <CardTools section="about_dress" editWhat="the dress, its features and description" placeholder="Add about the dress…" />
              </>
            )}
          </FileSection>

            <FileSection id="quotation" title="Quotation — what was agreed" section={s.quotation}>
              {(d) => (
                <>
                  <QuotationView data={d} />
                  <CardTools editWhat="the quotation" />
                </>
              )}
            </FileSection>
            <FileSection id="invoice" title="Invoice" section={s.invoice}>
              {(d) => (
                <>
                  <InvoiceView data={d} />
                  <CardTools editWhat="the invoice" />
                </>
              )}
            </FileSection>

          <FileSection id="balance" title="Balance" section={s.balance}>
            {(d) => (
              <>
                <BalanceView data={d} />
                <CardTools editWhat="the price and payments" />
              </>
            )}
          </FileSection>

            <FileSection id="beads" title="Beads needed" section={s.beads}>
              {(d) => (
                <>
                  <SpecView data={d} empty="No beads specified yet." />
                  <CardTools section="beads" editWhat="the beads" placeholder="Add about the beads…" />
                </>
              )}
            </FileSection>
            <FileSection id="fabric" title="Fabric type" section={s.fabric}>
              {(d) => (
                <>
                  <SpecView data={d} empty="No fabric specified yet." />
                  <CardTools section="fabric" editWhat="the fabric" placeholder="Add about the fabric…" />
                </>
              )}
            </FileSection>

          <FileSection id="fitting" title="Fitting and alteration" section={s.fitting}>
            {(d) => (
              <>
                <FittingView data={d} />
                <CardTools section="fitting" editWhat="the fittings" placeholder="Add about a fitting or an alteration…" />
              </>
            )}
          </FileSection>

          <FileSection id="making" title="Who is making it" section={s.making}>
            {(d) => (
              <>
              <PerCommission rows={d} head={(g) => `${g.orderRef} · now at ${g.currentStageLabel}`}>
                {(g) =>
                  g.people.length === 0 ? (
                    <Empty>Nobody assigned yet.</Empty>
                  ) : (
                    <ul className="space-y-1 font-sans text-sm">
                      {g.people.map((p, i) => (
                        <li key={`${p.name}-${i}`}>
                          <span className="text-ink">{p.name}</span>{" "}
                          <span className="text-text-mid">
                            — {p.roleLabel}, on {p.stageLabel ?? "—"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )
                }
              </PerCommission>
              <CardTools editWhat="who is making it" />
              </>
            )}
          </FileSection>

          <FileSection id="delivery" title="Delivery" section={s.delivery}>
            {(d) => (
              <>
              <PerCommission rows={d} head={(g) => `${g.orderRef} · ${g.expectedDate ? date(g.expectedDate) : "no date"}`}>
                {(g) => (
                  <div className="font-sans text-sm">
                    <p className="text-text-mid">{CONFIRMATION_LABEL[g.confirmation]}</p>
                    {g.address ? (
                      <p className="mt-1 text-ink">
                        {g.address.saved ?? g.address.clientLocation ?? "No address on file"}
                        {g.address.eventLocation ? <span className="text-text-mid"> · Event: {g.address.eventLocation}</span> : null}
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-text-light">The address is kept for the client desk.</p>
                    )}
                    <Notes notes={g.notes ?? []} />
                  </div>
                )}
              </PerCommission>
              <CardTools section="delivery" editWhat="the delivery date and address" placeholder="Add about the delivery…" />
              </>
            )}
          </FileSection>

          <FileSection id="cost" title="Cost of production" section={s.cost}>
            {(d) => (
              <>
                <CostView data={d} />
                <CardTools editWhat="the costs" />
              </>
            )}
          </FileSection>
        </div>
      </div>
    </div>
    </OpenSectionContext.Provider>
    </FileEditContext.Provider>
  );
}

/** The #hash names the open section and ?commission= the piece, so links, Back and refresh keep both. */
function useFileLocation(active: boolean) {
  const [section, setSection] = useState<SectionId>("overview");
  const [chosenRef, setChosenRef] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    const read = () => {
      const id = window.location.hash.slice(1);
      setSection(isSectionId(id) ? id : "overview");
      setChosenRef(new URLSearchParams(window.location.search).get("commission"));
    };
    read();
    window.addEventListener("hashchange", read);
    window.addEventListener("popstate", read);
    return () => {
      window.removeEventListener("hashchange", read);
      window.removeEventListener("popstate", read);
    };
  }, [active]);

  /** `moveFocus`: opened from inside a section, whose own button is about to be hidden. */
  const openSection = useCallback((id: SectionId, moveFocus = false) => {
    setSection(id);
    if (window.location.hash.slice(1) !== id) window.history.pushState(null, "", `#${id}`);
    requestAnimationFrame(() => {
      const panel = document.getElementById(id);
      if (!panel) return;
      if (moveFocus) panel.querySelector<HTMLElement>("[data-file-title]")?.focus({ preventScroll: true });
      // The menu stays in view; only bring the section back if its top has scrolled away or is far down.
      const top = panel.getBoundingClientRect().top;
      if (top < 80 || top > window.innerHeight * 0.6) {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        panel.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      }
    });
  }, []);

  // On a phone the menu is a row: slide the chosen chip into view without moving the page.
  useEffect(() => {
    const chip = document.getElementById(`file-nav-${section}`);
    const strip = chip?.closest<HTMLElement>(".calm-file-nav");
    if (chip && strip && strip.scrollWidth > strip.clientWidth) {
      const left = chip.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft;
      strip.scrollTo({ left: Math.max(0, left - 16) });
    }
  }, [section]);

  const chooseCommission = useCallback((orderRef: string) => {
    setChosenRef(orderRef);
    const url = new URL(window.location.href);
    url.searchParams.set("commission", orderRef);
    window.history.replaceState(null, "", url);
  }, []);

  return { section, chosenRef, openSection, chooseCommission };
}

/** Which of her pieces the file is showing. */
function CommissionSwitch({
  commissions,
  current,
  onChoose,
}: {
  commissions: Commission[];
  current: string;
  onChoose: (orderRef: string) => void;
}) {
  return (
    <div role="group" aria-label="Choose a commission" className="calm-file-switch">
      {commissions.map((c) => (
        <button
          key={c.id}
          type="button"
          aria-pressed={c.orderRef === current}
          title={`${c.title} · ${c.orderRef}`}
          onClick={() => onChoose(c.orderRef)}
          className="calm-file-switch-btn font-sans text-sm"
        >
          {c.title}
          {commissions.some((o) => o !== c && o.title === c.title) ? ` · ${c.orderRef}` : ""}
        </button>
      ))}
    </div>
  );
}

/** Delivered and cancelled read as such; otherwise the step she is on. */
function CommissionChip({ status, stageLabel }: { status: string; stageLabel: string | null }) {
  if (status === "DELIVERED") return <span className="calm-chip" data-tone="done">Delivered</span>;
  if (status === "CANCELLED") return <span className="calm-chip" data-tone="wine">Cancelled</span>;
  return (
    <span className="calm-chip" data-tone={status === "READY" ? "done" : "neutral"}>
      {stageLabel ?? status.toLowerCase().replace(/_/g, " ")}
    </span>
  );
}

type StripPicture = { url: string; caption: string };

/**
 * Every picture already on her file, mood boards and sketches first, then each
 * step's photos, then what came in with the consultation. Videos stay in their
 * section. Each picture once, under the first name it was found with. The piece
 * being shown leads; pictures from her other pieces follow.
 */
function collectPictures(s: ClientFile["sections"], firstRef: string | null): StripPicture[] {
  const out: StripPicture[] = [];
  const seen = new Set<string>();
  const add = (urls: string[], caption: string) => {
    for (const url of urls) {
      if (!url || seen.has(url)) continue;
      seen.add(url);
      out.push({ url, caption });
    }
  };
  const ill = s.illustrations?.visible ? s.illustrations.data : null;
  const con = s.consultation?.visible ? s.consultation.data : null;
  const pieces = [...(ill?.commissions ?? [])].sort(
    (a, b) => Number(b.orderRef === firstRef) - Number(a.orderRef === firstRef),
  );
  if (ill) {
    for (const g of pieces) {
      add(
        g.sketches.filter((m) => m.kind !== "VIDEO").map((m) => m.url),
        g.designApproval.status === "APPROVED" ? `Sketch, approved by her · ${g.orderRef}` : `Sketch · ${g.orderRef}`,
      );
      add(g.sessionMoodboard, `Mood board from the session · ${g.orderRef}`);
      add(g.herUploads, `Her mood board · ${g.orderRef}`);
    }
    for (const m of ill.houseMoodboards) add(m.images, m.title || "House mood board");
  }
  if (con) {
    for (const m of con.moodboards) add(m.images, m.title || "Mood board");
    for (const b of con.bookings) {
      add(b.moodboardImages, `Consultation mood board · ${b.bookingNumber}`);
      add(b.referenceImages, `Her reference · ${b.bookingNumber}`);
    }
    for (const b of con.briefs) add(b.moodboardImages, `Mood board · ${b.orderRef}`);
    for (const e of con.enquiries) add(e.moodboardImages, `From her enquiry · ${e.enquiryNumber}`);
  }
  if (ill) {
    for (const g of pieces) {
      for (const p of g.stepPhotos ?? []) {
        add(
          p.items.filter((m) => m.kind !== "VIDEO").map((m) => m.url),
          `${p.step} · ${g.orderRef}`,
        );
      }
    }
  }
  return out;
}

const STRIP_SHOWN = 5;

/**
 * The top of her file: a big first picture and four beside it. Each opens in a
 * viewer that steps through all of them; the last tile leads to the rest.
 */
function PictureStrip({ pictures, canAdd, onAll }: { pictures: StripPicture[]; canAdd: boolean; onAll: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [openAt, setOpenAt] = useState<number | null>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (openAt !== null && !d.open) d.showModal();
    if (openAt === null && d.open) d.close();
  }, [openAt]);

  function jumpToAll(e: React.MouseEvent) {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    onAll();
  }

  if (pictures.length === 0) {
    return (
      <section
        aria-label="Her pictures and mood boards"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-sand px-5 py-6"
      >
        <p className="font-sans text-sm text-text-mid">
          No pictures on her file yet. Sketches, mood boards and fitting photos will show here first.
        </p>
        {canAdd ? (
          <a
            href="#illustrations"
            onClick={jumpToAll}
            className="inline-flex min-h-[44px] items-center rounded-full border border-sand px-4 font-sans text-sm text-ink hover:border-nut"
          >
            Add a mood board
          </a>
        ) : null}
      </section>
    );
  }

  const shown = pictures.slice(0, STRIP_SHOWN);
  const more = pictures.length - shown.length;
  const current = openAt !== null ? pictures[openAt] : null;
  const step = (by: number) =>
    setOpenAt((i) => (i === null ? i : (i + by + pictures.length) % pictures.length));

  return (
    <section aria-labelledby="client-pictures-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="client-pictures-title" data-file-title tabIndex={-1} className="font-display text-[1.6rem] font-semibold leading-tight text-ink">
          Her pictures and mood boards
        </h2>
        <a
          href="#illustrations"
          onClick={jumpToAll}
          className="inline-flex min-h-[44px] items-center gap-1 font-sans text-sm text-nut hover:underline"
        >
          All {pictures.length} picture{pictures.length === 1 ? "" : "s"}
          <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        </a>
      </div>
      <ul className="calm-client-strip mt-3 grid auto-rows-[150px] grid-cols-2 gap-2.5 sm:auto-rows-[170px] lg:grid-cols-4 lg:auto-rows-[190px]">
        {shown.map((p, i) => {
          const last = i === shown.length - 1 && more > 0;
          return (
            <li
              key={p.url}
              className={i === 0 ? "col-span-2 row-span-2" : undefined}
              style={{ animationDelay: `${0.04 + i * 0.05}s` }}
            >
              <button
                type="button"
                onClick={() => setOpenAt(i)}
                aria-label={`Open ${p.caption}`}
                className="calm-client-tile group relative block h-full w-full overflow-hidden rounded-2xl bg-sand/40 text-left"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" loading={i === 0 ? "eager" : "lazy"} className="h-full w-full object-cover" />
                {last ? (
                  <span className="absolute inset-0 flex items-center justify-center bg-ink/55 font-display text-3xl text-cream">
                    +{more}
                  </span>
                ) : (
                  <span className="calm-client-caption absolute bottom-2.5 left-2.5 max-w-[calc(100%-1.25rem)] truncate rounded-full px-3 py-1 font-sans text-xs font-medium">
                    {p.caption}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <dialog
        ref={dialogRef}
        onClose={() => setOpenAt(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpenAt(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") step(1);
          if (e.key === "ArrowLeft") step(-1);
        }}
        aria-label={current ? current.caption : "Picture"}
        className="calm-client-lightbox w-[min(92vw,880px)] max-w-none overflow-hidden rounded-2xl bg-bg p-0 text-ink"
      >
        {current && openAt !== null ? (
          <figure className="m-0">
            <div className="relative flex h-[min(72vh,640px)] items-center justify-center bg-sand/30">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={current.url} src={current.url} alt={current.caption} className="calm-client-lightbox-img max-h-full max-w-full object-contain" />
              {pictures.length > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() => step(-1)}
                    aria-label="Previous picture"
                    className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-bg/90 text-ink shadow hover:bg-bg"
                  >
                    <ChevronLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => step(1)}
                    aria-label="Next picture"
                    className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-bg/90 text-ink shadow hover:bg-bg"
                  >
                    <ChevronRight className="h-5 w-5" strokeWidth={1.75} aria-hidden />
                  </button>
                </>
              ) : null}
              <button
                type="button"
                onClick={() => setOpenAt(null)}
                aria-label="Close picture"
                className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-bg/90 text-ink shadow hover:bg-bg"
              >
                <X className="h-5 w-5" strokeWidth={1.75} aria-hidden />
              </button>
            </div>
            <figcaption className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 font-sans text-sm">
              <span className="text-ink">{current.caption}</span>
              <span className="flex items-center gap-4 text-text-mid">
                <span>
                  {openAt + 1} of {pictures.length}
                </span>
                <a href={current.url} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] items-center gap-1 text-nut hover:underline">
                  Full size
                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                </a>
              </span>
            </figcaption>
          </figure>
        ) : null}
      </dialog>
    </section>
  );
}

/**
 * Each commission under its own subhead. Only the chosen one shows; the others stay
 * mounted behind it, so a note half typed for one piece is kept when she looks at another.
 */
function PerCommission<T extends { orderRef?: string }>({
  rows,
  head,
  all = false,
  children,
}: {
  rows: T[];
  head?: (row: T) => string;
  /** Show every piece, not only the one chosen at the top. */
  all?: boolean;
  children: (row: T) => React.ReactNode;
}) {
  const { chosenRef } = useContext(FileEditContext);
  if (rows.length === 0) return <Empty>No commission yet.</Empty>;
  return (
    <div className="space-y-5">
      {rows.map((r, i) => (
        <div key={r.orderRef ?? i} hidden={!all && notChosen(r.orderRef, chosenRef)}>
          <SubHead>{head ? head(r) : r.orderRef}</SubHead>
          <div className="mt-1">{children(r)}</div>
        </div>
      ))}
    </div>
  );
}

/** Belongs to another of her pieces than the one being shown. */
function notChosen(orderRef: string | undefined, chosenRef: string | null): boolean {
  return Boolean(orderRef && chosenRef && orderRef !== chosenRef);
}

/** BD2: notes under the record they belong to. A corrected note stays, struck through. */
const NOTES_SHOWN = 3;

function Notes({ notes }: { notes: FileNote[] }) {
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const { canEdit } = useContext(FileEditContext);
  if (!notes.length) return null;
  // Oldest first; a long history opens on the latest few.
  const hidden = showAll ? 0 : Math.max(0, notes.length - NOTES_SHOWN);
  return (
    <div className="mt-4">
      {notes.length > NOTES_SHOWN ? (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="mb-1 min-h-[44px] font-sans text-13px font-medium text-nut underline underline-offset-2"
        >
          {showAll ? "Show only the latest notes" : `Show ${hidden} earlier note${hidden === 1 ? "" : "s"}`}
        </button>
      ) : null}
      <ol className="space-y-2">
        {notes.slice(hidden).map((n, i) => (
          <li key={`${n.createdAt}-${i}`} className={`calm-client-figure rounded-xl px-4 py-3 ${n.corrected ? "opacity-60" : ""}`}>
            <p className="font-sans text-11px uppercase tracking-wide text-text-light">
              {n.stage ? `Step · ${n.sectionLabel}` : "Note"} · {n.authorName} · {formatDate(n.createdAt, "d MMM yyyy, HH:mm")}
              {n.correction ? " · correction" : ""}
            </p>
            <p className={`mt-0.5 whitespace-pre-wrap font-sans text-sm text-ink ${n.corrected ? "line-through" : ""}`}>{n.body}</p>
            {editing === n.id ? (
              <CorrectNote note={n} onDone={() => setEditing(null)} />
            ) : canEdit && n.id && n.orderId && n.section && !n.corrected && !n.stage ? (
              <button
                type="button"
                onClick={() => setEditing(n.id ?? null)}
                className="min-h-[44px] pr-4 font-sans text-13px text-text-mid underline underline-offset-2 hover:text-nut"
              >
                Correct
              </button>
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * Admins edit the file from it: notes are added on every card and corrected in
 * place (BD2: a correction is a new note, the old one stays struck through), and
 * the records kept on the order (quotation, invoice, payments, beads, fabric,
 * fittings, people, costs) are a link away.
 */
type FileEdit = {
  canEdit: boolean;
  commissions: { id: string; orderRef: string }[];
  /** The piece being shown; null when she has none. */
  chosenRef: string | null;
  reload: () => void;
};
const FileEditContext = createContext<FileEdit>({
  canEdit: false,
  commissions: [],
  chosenRef: null,
  reload: () => undefined,
});
const OpenSectionContext = createContext<SectionId>("overview");

/** Under a card: add a note to it, and where its records are changed. */
function CardTools({ section, editWhat, placeholder }: { section?: NoteSection; editWhat?: string; placeholder?: string }) {
  const { canEdit, commissions, chosenRef, reload } = useContext(FileEditContext);
  if (!canEdit) return null;
  if (!commissions.length) {
    return section ? (
      <p className="mt-4 font-sans text-xs text-text-light">Notes can be added once she has a commission.</p>
    ) : null;
  }
  return (
    <div className="mt-5 border-t border-sand pt-4">
      {/* One box per piece, the chosen one showing: a note always goes to the piece on screen. */}
      {commissions.map((c) => (
        <div key={c.id} hidden={notChosen(c.orderRef, chosenRef)}>
          {section ? <AddNote section={section} commissions={[c]} placeholder={placeholder} onAdded={reload} /> : null}
          {editWhat ? (
            <p className="mt-2 font-sans text-13px text-text-mid">
              Change {editWhat} on the order:{" "}
              <Link
                href={`/admin/bespoke/${c.id}`}
                className="inline-flex min-h-[44px] items-center font-medium text-nut underline underline-offset-2"
              >
                {c.orderRef}
              </Link>
            </p>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/** "Add note": appended with its author and time (BD2). With several commissions, she picks which. */
function AddNote({
  section,
  commissions,
  placeholder,
  onAdded,
}: {
  section: NoteSection;
  commissions: { id: string; orderRef: string }[];
  placeholder?: string;
  onAdded: () => void;
}) {
  const [body, setBody] = useState("");
  const [orderId, setOrderId] = useState(commissions[commissions.length - 1]?.id ?? "");
  const [saving, setSaving] = useState(false);
  const label = NOTE_SECTION_LABELS[section];

  async function save() {
    if (!body.trim() || saving || !orderId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/bespoke/${orderId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section, body }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(res.status === 403 ? "You cannot add notes to this commission." : (j.error ?? "Could not add the note"));
      setBody("");
      toast.success("Note added — the team has been told");
      onAdded();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not add the note");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-4 space-y-2">
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={2}
        maxLength={NOTE_MAX}
        placeholder={placeholder ?? `Add to ${label.toLowerCase()}…`}
        aria-label={`Add a note to ${label}`}
        className="input-field min-h-[4rem] rounded-xl text-sm"
      />
      <div className="flex flex-wrap items-center gap-2">
        {commissions.length > 1 ? (
          <select
            value={orderId}
            onChange={(e) => setOrderId(e.target.value)}
            aria-label="Which commission"
            className="min-h-[44px] rounded-full border border-sand bg-transparent px-3 font-sans text-sm text-ink"
          >
            {commissions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.orderRef}
              </option>
            ))}
          </select>
        ) : null}
        <button
          type="button"
          disabled={!body.trim() || saving}
          onClick={() => void save()}
          className="inline-flex min-h-[44px] items-center rounded-full bg-choc px-5 font-sans text-sm text-cream hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Adding…" : "Add note"}
        </button>
      </div>
    </div>
  );
}

/** Correct a note: the new words are saved as a correction, the old ones stay struck through. */
function CorrectNote({ note, onDone }: { note: FileNote; onDone: () => void }) {
  const { reload } = useContext(FileEditContext);
  const [body, setBody] = useState(note.body);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!body.trim() || body.trim() === note.body.trim() || saving || !note.orderId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/bespoke/${note.orderId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: note.section, body, supersedesId: note.id }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error ?? "Could not save the correction");
      toast.success("Note corrected");
      onDone();
      reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the correction");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-2 space-y-2">
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        maxLength={NOTE_MAX}
        aria-label="Corrected note"
        className="input-field min-h-[4rem] rounded-xl text-sm"
      />
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!body.trim() || body.trim() === note.body.trim() || saving}
          onClick={() => void save()}
          className="inline-flex min-h-[44px] items-center rounded-full bg-choc px-5 font-sans text-sm text-cream hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save correction"}
        </button>
        <button type="button" onClick={onDone} className="min-h-[44px] px-3 font-sans text-sm text-text-mid underline underline-offset-2">
          Cancel
        </button>
      </div>
    </div>
  );
}

function InvoiceView({ data }: { data: Invoices }) {
  return (
    <PerCommission rows={data}>
      {(g) =>
        g.invoices.length === 0 ? (
          <Empty>No invoice raised yet.</Empty>
        ) : (
          <ul className="space-y-1 font-sans text-sm">
            {g.invoices.map((i) => (
              <li key={i.invoiceNumber}>
                <span className="text-ink">{i.invoiceNumber}</span>{" "}
                <span className="text-text-mid">
                  · {i.status.toLowerCase().replace(/_/g, " ")} · {money(i.total, i.currency)} · deposit{" "}
                  {money(i.depositRequired, i.currency)} · raised {date(i.raisedAt)}
                  {i.paidAt ? ` · paid ${date(i.paidAt)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )
      }
    </PerCommission>
  );
}

function SpecView({ data, empty }: { data: Spec; empty: string }) {
  return (
    <PerCommission rows={data}>
      {(g) => (
        <>
          {g.items.length === 0 ? (
            <Empty>{empty}</Empty>
          ) : (
            <ul className="space-y-2 font-sans text-sm">
              {g.items.map((m) => (
                <li key={m.id}>
                  <span className="font-medium text-ink">{m.name}</span>
                  {m.quantity ? <span className="text-text-mid"> · {m.quantity}</span> : null}
                  {m.issued ? <span className="ml-2 text-10px uppercase tracking-wide text-text-light">Issued</span> : null}
                  {m.notes ? <p className="text-text-mid">{m.notes}</p> : null}
                  <Gallery urls={m.images} />
                </li>
              ))}
            </ul>
          )}
          <Notes notes={g.notes} />
        </>
      )}
    </PerCommission>
  );
}

function IllustrationsView({
  data,
  clientId,
  canAdd,
  canRemove,
  picturesOnly,
  canUploadSketches = false,
  onAdded,
}: {
  data: Illustrations;
  clientId: string;
  canAdd: boolean;
  /** Admins: remove a picture or a house mood board. */
  canRemove: boolean;
  /** Only the order number and the pictures: no approval line, labels or empty notes. */
  picturesOnly: boolean;
  /** The Illustrator: add sketches to each order. */
  canUploadSketches?: boolean;
  onAdded: () => void;
}) {
  const { removePicture, removeBoard } = useRemovePicture(clientId, onAdded);
  const onRemove = canRemove ? (url: string) => void removePicture(url) : undefined;
  if (picturesOnly) {
    return <PicturesOnly data={data} clientId={clientId} canAdd={canAdd} canRemove={canRemove} onAdded={onAdded} />;
  }
  return (
    <div className="space-y-6">
      <PerCommission
        all
        rows={data.commissions}
        head={(g) =>
          `${g.orderRef} · ${APPROVAL_LABEL[g.designApproval.status] ?? g.designApproval.status}${
            g.designApproval.respondedAt ? ` (${date(g.designApproval.respondedAt)})` : ""
          }`
        }
      >
        {(g) => (
          <div className="space-y-3">
            {g.designApproval.clientComment ? (
              <p className="font-sans text-sm italic text-text-mid">“{g.designApproval.clientComment}”</p>
            ) : null}
            <div>
              <p className="font-sans text-xs uppercase tracking-wide text-text-light">Illustrations</p>
              <Gallery urls={g.sketches.map((m) => m.url)} empty="No sketches uploaded at Sketching yet." onRemove={onRemove} />
              {canUploadSketches && g.orderId ? <AddSketch orderId={g.orderId} onAdded={onAdded} /> : null}
            </div>
            {(g.stepPhotos ?? []).map((p) => (
              <div key={p.step}>
                <p className="font-sans text-xs uppercase tracking-wide text-text-light">Photos · {p.step}</p>
                <Gallery urls={p.items.filter((m) => m.kind !== "VIDEO").map((m) => m.url)} onRemove={onRemove} />
                {p.items.some((m) => m.kind === "VIDEO") ? (
                  <div className="mt-1 flex flex-wrap gap-3">
                    {p.items
                      .filter((m) => m.kind === "VIDEO")
                      .map((m, i) => (
                        <a key={m.id} href={m.url} target="_blank" rel="noreferrer" className="font-sans text-xs text-nut underline">
                          Video {i + 1}
                        </a>
                      ))}
                  </div>
                ) : null}
              </div>
            ))}
            {g.herUploads.length ? (
              <div>
                <p className="font-sans text-xs uppercase tracking-wide text-text-light">Her mood board (from her forms)</p>
                <Gallery urls={g.herUploads} onRemove={onRemove} />
              </div>
            ) : null}
            {g.sessionMoodboard.length ? (
              <div>
                <p className="font-sans text-xs uppercase tracking-wide text-text-light">Mood board from the session</p>
                <Gallery urls={g.sessionMoodboard} onRemove={onRemove} />
              </div>
            ) : null}
          </div>
        )}
      </PerCommission>
      <div>
        <SubHead>Mood boards made by Prudent Gabriel</SubHead>
        {data.houseMoodboards.length === 0 ? <Empty>None yet.</Empty> : null}
        {data.houseMoodboards.map((m) => (
          <div key={m.id} className="mt-2">
            <div className="flex flex-wrap items-center gap-3">
              <p className="font-sans text-sm text-ink">{m.title}</p>
              {canRemove ? (
                <button
                  type="button"
                  onClick={() => void removeBoard(m.id, m.title)}
                  className="min-h-[44px] font-sans text-xs text-text-mid underline underline-offset-2 hover:text-nut"
                >
                  Remove mood board
                </button>
              ) : null}
            </div>
            <Gallery urls={m.images} onRemove={onRemove} />
            {m.notes ? <p className="mt-1 font-sans text-sm text-text-mid">{m.notes}</p> : null}
          </div>
        ))}
        {canAdd ? <AddHouseMoodboard clientId={clientId} onAdded={onAdded} /> : null}
      </div>
    </div>
  );
}

/** Admins take a picture off the file (asked first); the file reloads after. */
function useRemovePicture(clientId: string, onChanged: () => void) {
  const removePicture = useCallback(
    async (url: string) => {
      if (!window.confirm("Remove this picture from the client's file?")) return;
      const res = await fetch(`/api/clients/${clientId}/pictures`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(j.error ?? "Could not remove the picture");
        return;
      }
      toast.success("Picture removed");
      onChanged();
    },
    [clientId, onChanged],
  );
  const removeBoard = useCallback(
    async (id: string, title: string) => {
      if (!window.confirm(`Remove the mood board "${title}" and its pictures?`)) return;
      const res = await fetch(`/api/moodboards/${id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Could not remove the mood board");
        return;
      }
      toast.success("Mood board removed");
      onChanged();
    },
    [onChanged],
  );
  return { removePicture, removeBoard };
}

/** Every picture on her commissions under its order number, then the house's boards; no other words. */
function PicturesOnly({
  data,
  clientId,
  canAdd,
  canRemove,
  onAdded,
}: {
  data: Illustrations;
  clientId: string;
  canAdd: boolean;
  canRemove: boolean;
  onAdded: () => void;
}) {
  const { removePicture } = useRemovePicture(clientId, onAdded);
  const onRemove = canRemove ? (url: string) => void removePicture(url) : undefined;
  const orders = data.commissions
    .map((g) => {
      const all = [
        ...g.sketches,
        ...(g.stepPhotos ?? []).flatMap((p) => p.items),
      ];
      return {
        orderRef: g.orderRef,
        images: [
          ...new Set([
            ...all.filter((m) => m.kind !== "VIDEO").map((m) => m.url),
            ...g.herUploads,
            ...g.sessionMoodboard,
          ]),
        ],
        videos: all.filter((m) => m.kind === "VIDEO"),
      };
    })
    .filter((o) => o.images.length || o.videos.length);
  const boards = data.houseMoodboards.flatMap((m) => m.images);
  return (
    <div className="space-y-6">
      {orders.map((o) => (
        <div key={o.orderRef}>
          <SubHead>{o.orderRef}</SubHead>
          <Gallery urls={o.images} onRemove={onRemove} />
          {o.videos.length ? (
            <div className="mt-1 flex flex-wrap gap-3">
              {o.videos.map((m, i) => (
                <a key={m.id} href={m.url} target="_blank" rel="noreferrer" className="font-sans text-xs text-nut underline">
                  Video {i + 1}
                </a>
              ))}
            </div>
          ) : null}
        </div>
      ))}
      {boards.length ? <Gallery urls={[...new Set(boards)]} onRemove={onRemove} /> : null}
      {canAdd ? <AddHouseMoodboard clientId={clientId} onAdded={onAdded} /> : null}
    </div>
  );
}

/** The Illustrator's upload: each picture is filed on the order's Sketching step. */
function AddSketch({ orderId, onAdded }: { orderId: string; onAdded: () => void }) {
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  async function upload(files: File[]) {
    setBusy(true);
    let added = 0;
    try {
      for (const file of files) {
        setUploadProgress(0);
        const fd = new FormData();
        fd.set("file", file);
        const j = (await xhrPostFormData(`/api/staff/orders/${orderId}/sketches`, fd, {
          onProgress: setUploadProgress,
          credentials: true,
        })) as { url?: string; error?: string };
        if (!j.url) throw new Error(j.error ?? "Upload failed");
        added += 1;
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
      setUploadProgress(null);
      if (added) {
        toast.success(added === 1 ? "Sketch added" : `${added} sketches added`);
        onAdded();
      }
    }
  }

  return (
    <div className="mt-2 space-y-2">
      <label className="inline-flex cursor-pointer rounded-full font-sans text-xs focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-choc">
        <span className="inline-flex min-h-[44px] items-center rounded-full border border-sand px-4 text-sm text-ink hover:border-nut">{busy ? "Uploading…" : "Add sketch or design picture"}</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={busy}
          className="sr-only"
          onChange={(e) => {
            const fs = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (fs.length) void upload(fs);
          }}
        />
      </label>
      <UploadProgressBar value={uploadProgress} tone="admin" />
    </div>
  );
}

function AddHouseMoodboard({ clientId, onAdded }: { clientId: string; onAdded: () => void }) {
  const [title, setTitle] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setUploadProgress(0);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const j = (await xhrPostFormData("/api/admin/consultations/upload", fd, {
        onProgress: setUploadProgress,
        credentials: true,
      })) as { url?: string; error?: string };
      if (!j.url) throw new Error(j.error ?? "Upload failed");
      setImages((prev) => [...prev, j.url!]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
      setUploadProgress(null);
    }
  }

  async function save() {
    setBusy(true);
    try {
      const res = await fetch("/api/moodboards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId, title, images }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error ?? "Could not save");
      toast.success("Mood board added");
      setTitle("");
      setImages([]);
      onAdded();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-2 border-t border-sand pt-3">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Name this mood board"
        aria-label="Name this mood board"
        className="w-full rounded-xl border border-sand bg-transparent px-3 py-2 font-sans text-sm text-ink"
      />
      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex cursor-pointer rounded-full font-sans text-xs focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-choc">
          <span className="inline-flex min-h-[44px] items-center rounded-full border border-sand px-4 text-sm text-ink hover:border-nut">{busy ? "Working…" : "Add a picture"}</span>
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
              e.target.value = "";
            }}
          />
        </label>
        {images.length ? <span className="font-sans text-xs text-text-mid">{images.length} picture(s)</span> : null}
        <button
          type="button"
          disabled={busy || !title.trim() || images.length === 0}
          onClick={() => void save()}
          className="inline-flex min-h-[44px] items-center rounded-full bg-choc px-5 font-sans text-sm text-cream hover:opacity-90 disabled:opacity-50"
        >
          Add house mood board
        </button>
      </div>
      <UploadProgressBar value={uploadProgress} tone="admin" />
    </div>
  );
}

function FittingView({ data }: { data: Fitting }) {
  return (
    <PerCommission rows={data}>
      {(g) => (
        <div className="space-y-3 font-sans text-sm">
          {g.stages.map((st) => (
            <div key={st.stage}>
              <p className="text-ink">
                {st.label}
                <span className="text-text-mid"> · {st.doneAt ? `done ${date(st.doneAt)}` : "not yet"}</span>
              </p>
              {st.history.map((h, i) =>
                h.notes ? (
                  <p key={i} className="whitespace-pre-line text-text-mid">
                    {h.notes} <span className="text-xs text-text-light">— {h.by ?? "Prudent Gabriel"}, {date(h.at)}</span>
                  </p>
                ) : null,
              )}
            </div>
          ))}
          {g.alterationRequests.length ? (
            <div>
              <p className="text-xs uppercase tracking-wide text-text-light">Alterations she asked for after delivery</p>
              <ul className="space-y-1">
                {g.alterationRequests.map((a, i) => (
                  <li key={i} className="text-ink">
                    {a.description} <span className="text-text-mid">· {a.reason.toLowerCase()} · {a.status.toLowerCase()} · {date(a.at)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <Notes notes={g.notes} />
        </div>
      )}
    </PerCommission>
  );
}

function CostView({ data }: { data: Cost }) {
  return (
    <PerCommission rows={data}>
      {(g) =>
        !g.cost ? (
          <Empty>Nothing recorded.</Empty>
        ) : (
          <dl className="grid max-w-md grid-cols-[1fr_auto] gap-x-6 gap-y-1 font-sans text-sm">
            <dt className="text-text-mid">Materials taken</dt>
            <dd className="text-right">{formatNGN(g.cost.materials.totalNGN)}</dd>
            {g.cost.sheet?.labour?.map((l) => (
              <div key={l.id} className="contents">
                <dt className="text-text-mid">{l.person ?? l.role.toLowerCase()} · {l.role.toLowerCase().replace(/_/g, " ")}</dt>
                <dd className="text-right">{formatNGN(l.amountNGN)}</dd>
              </div>
            ))}
            {g.cost.costOfProductionNGN != null ? (
              <>
                <dt className="font-medium text-ink">Cost of production</dt>
                <dd className="text-right font-medium">{formatNGN(g.cost.costOfProductionNGN)}</dd>
              </>
            ) : null}
            {g.cost.agreedPriceNGN != null ? (
              <>
                <dt className="text-text-mid">Price agreed</dt>
                <dd className="text-right">{formatNGN(g.cost.agreedPriceNGN)}</dd>
                <dt className="font-medium text-nut">Left after cost</dt>
                <dd className="text-right font-medium text-nut">{formatNGN(g.cost.marginNGN ?? 0)}</dd>
              </>
            ) : null}
            {!g.cost.sheet ? <dd className="col-span-2 text-xs text-text-light">No cost sheet yet — labour not counted.</dd> : null}
            {g.cost.materials.unpriced ? (
              <dd className="col-span-2 text-xs text-warning">{g.cost.materials.unpriced} material(s) have no cost recorded.</dd>
            ) : null}
          </dl>
        )
      }
    </PerCommission>
  );
}

/** "View as client": your session becomes hers until you exit (lib/client-view-as.ts). */
function ViewAsClientButton({ clientId }: { clientId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/clients/${clientId}/view-as`, { method: "POST" });
      const body = (await res.json().catch(() => ({}))) as { redirect?: string; error?: string };
      if (!res.ok || !body.redirect) throw new Error(body.error ?? "Could not start viewing as this client.");
      window.location.assign(body.redirect);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start viewing as this client.");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-1 sm:items-end">
      <button
        type="button"
        onClick={start}
        disabled={busy}
        className="inline-flex min-h-[44px] items-center gap-2 self-start rounded-full border border-sand px-5 font-sans text-sm text-ink hover:border-nut disabled:opacity-60 sm:self-end"
      >
        <ExternalLink className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        {busy ? "Opening her account…" : "View as client"}
      </button>
      <p className={`max-w-[18rem] font-sans text-11px sm:text-right ${error ? "text-error" : "text-text-mid"}`}>
        {error ?? "Opens her account as her, for up to an hour. Everything you do is recorded in the activity log."}
      </p>
    </div>
  );
}

/** One section of the file: only the open one shows, the rest stay mounted behind it. */
function FileSection<T>({
  id,
  title,
  section,
  children,
}: {
  id: SectionId;
  title: string;
  section: Section<T> | undefined;
  children: (data: T) => React.ReactNode;
}) {
  const open = useContext(OpenSectionContext) === id;
  if (!section) return null;
  if (!section.visible) {
    return (
      <section id={id} hidden={!open} className="calm-file-panel card-surface rounded-2xl scroll-mt-24 border-dashed p-5 md:p-6">
        <h2 data-file-title tabIndex={-1} className="font-display text-[1.6rem] font-semibold leading-tight text-ink">{title}</h2>
        <p className="mt-2 font-sans text-sm text-text-mid">
          This section exists on her file but is not open to you. {section.reason}
        </p>
      </section>
    );
  }
  return (
    <section id={id} hidden={!open} className="calm-file-panel card-surface rounded-2xl scroll-mt-24 p-5 md:p-6">
      <h2 data-file-title tabIndex={-1} className="font-display text-[1.6rem] font-semibold leading-tight text-ink">{title}</h2>
      <div className="mt-4 leading-relaxed">{children(section.data)}</div>
    </section>
  );
}

function SubHead({ children }: { children: React.ReactNode }) {
  return <p className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">{children}</p>;
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="mt-1 font-sans text-sm text-text-mid">{children}</p>;
}

function Gallery({
  urls,
  empty,
  onRemove,
}: {
  urls: string[];
  empty?: string;
  /** Admins: a remove button on each picture. */
  onRemove?: (url: string) => void;
}) {
  if (urls.length === 0) return empty ? <Empty>{empty}</Empty> : null;
  return (
    // Big enough to read a sketch: two across on a phone, up to four on a wide screen.
    // The whole picture shows (no cropping); tap to open it full size.
    <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {urls.map((url) => (
        <div key={url} className="relative">
          <a href={url} target="_blank" rel="noreferrer" className="calm-client-thumb block aspect-[3/4] overflow-hidden rounded-xl bg-sand/40">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" className="h-full w-full object-contain" loading="lazy" />
          </a>
          {onRemove ? (
            <button
              type="button"
              aria-label="Remove this picture"
              title="Remove this picture"
              onClick={() => onRemove(url)}
              className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-full bg-ink/75 text-cream shadow hover:bg-ink"
            >
              <X className="h-4 w-4" strokeWidth={2} aria-hidden />
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}


function ConsultationView({ data }: { data: Consultation }) {
  const { chosenRef } = useContext(FileEditContext);
  const nothing =
    data.bookings.length + data.enquiries.length + data.moodboards.length + data.briefs.length === 0;
  if (nothing && !data.notes?.length) return <Empty>No consultation on record.</Empty>;
  return (
    <div className="space-y-6 font-sans text-sm">
      {data.briefs.map((b) => (
        <div key={b.orderRef} hidden={notChosen(b.orderRef, chosenRef)}>
          <SubHead>
            {b.orderRef}
            {b.occasion ? ` · ${b.occasion}` : ""}
          </SubHead>
          {b.brief ? <p className="mt-1 whitespace-pre-line text-ink">{b.brief}</p> : <Empty>No brief recorded.</Empty>}
          <Gallery urls={b.moodboardImages} />
        </div>
      ))}
      {data.bookings.map((b) => (
        <div key={b.id}>
          <SubHead>
            {b.bookingNumber} · {b.date ? `${date(b.date)}${b.time ? `, ${b.time}` : ""}` : "not yet dated"} · {b.consultant}
            {b.completedAt ? ` · held ${date(b.completedAt)}` : ""}
          </SubHead>
          <p className="mt-1 text-text-mid">
            <span className="text-ink">{b.occasion}.</span> {b.discussed}
          </p>
          {b.sessionNotes ? (
            <div className="mt-2">
              <p className="text-xs uppercase tracking-wide text-text-light">Session notes</p>
              <p className="whitespace-pre-line text-ink">{b.sessionNotes}</p>
            </div>
          ) : null}
          {b.moodboardImages.length ? (
            <div className="mt-2">
              <p className="text-xs uppercase tracking-wide text-text-light">Moodboard</p>
              <Gallery urls={b.moodboardImages} />
              {b.moodboardNotes ? <p className="mt-1 text-text-mid">{b.moodboardNotes}</p> : null}
            </div>
          ) : null}
          {b.referenceImages.length ? (
            <div className="mt-2">
              <p className="text-xs uppercase tracking-wide text-text-light">Her reference images</p>
              <Gallery urls={b.referenceImages} />
            </div>
          ) : null}
        </div>
      ))}
      {data.enquiries.map((e) => (
        <div key={e.enquiryNumber}>
          <SubHead>
            Enquiry {e.enquiryNumber} · {e.eventType} on {date(e.eventDate)}
          </SubHead>
          {e.answers?.length ? (
            <ul className="mt-1 space-y-0.5 text-text-mid">
              {e.answers.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : null}
          {e.notes ? <p className="mt-1 text-text-mid">{e.notes}</p> : null}
          <Gallery urls={e.moodboardImages} />
        </div>
      ))}
      {data.notes?.length ? (
        <div>
          <SubHead>Notes since the session</SubHead>
          <Notes notes={data.notes} />
        </div>
      ) : null}
    </div>
  );
}

function MeasureGrid({ rows }: { rows: MeasureRow[] }) {
  return (
    <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
      {rows.map((r) => (
        <div key={r.key}>
          <p className="font-sans text-10px uppercase text-text-light">{r.label}</p>
          <p className="font-sans text-sm text-ink">
            {r.value} {r.unit}
          </p>
        </div>
      ))}
    </div>
  );
}

const MEASURE_SOURCE: Record<"commission" | "client" | "none", string> = {
  commission: "taken for this commission",
  client: "not yet taken for this commission — her last set would be used",
  none: "none on record",
};

/**
 * Take or correct measurements from the file itself: per commission (which
 * also updates her latest set), or straight onto her profile if she has none.
 */
function MeasurementsEntry({
  clientId,
  clientName,
  commissions,
  profile,
  onSaved,
}: {
  clientId: string;
  clientName: string;
  commissions: ClientFile["commissions"];
  profile: Measurements["profile"];
  onSaved: () => void;
}) {
  const { chosenRef } = useContext(FileEditContext);
  if (commissions.length > 0) {
    return (
      <div className="mt-5 space-y-3">
        {commissions.map((c) => (
          <div key={c.id} hidden={notChosen(c.orderRef, chosenRef)}>
            <CommissionMeasurementsCard
              orderId={c.id}
              clientId={clientId}
              clientName={clientName}
              compact
              title={`${c.orderRef} · ${c.title}`}
              onSaved={onSaved}
            />
          </div>
        ))}
      </div>
    );
  }
  const initial: MeasurementData | null = profile
    ? ({
        ...Object.fromEntries(profile.rows.map((r) => [r.key, r.value])),
        unit: profile.rows[0]?.unit === "cm" ? "cm" : "inches",
        notes: profile.notes ?? "",
      } as MeasurementData)
    : null;
  return (
    <ClientMeasurementsPanel
      clientId={clientId}
      clientName={clientName}
      initial={initial}
      compact
      title="Her measurements"
      onSaved={onSaved}
    />
  );
}

function MeasurementsView({ data }: { data: Measurements }) {
  const { chosenRef } = useContext(FileEditContext);
  if (!data.profile && data.orderLines.length === 0 && !data.commissions?.length) {
    return <Empty>No measurements recorded.</Empty>;
  }
  return (
    <div className="space-y-5">
      {data.commissions?.length ? (
        <ul className="space-y-1 font-sans text-sm">
          {data.commissions.map((c) => (
            <li key={c.orderRef} hidden={notChosen(c.orderRef, chosenRef)}>
              <span className="text-ink">{c.orderRef}</span>{" "}
              <span className={c.source === "client" ? "text-warning" : "text-text-mid"}>
                · {MEASURE_SOURCE[c.source]}
                {c.source === "commission" && c.takenAt ? `, ${date(c.takenAt)}` : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {data.profile ? (
        <div>
          <SubHead>
            Her latest set · first taken {date(data.profile.firstRecordedAt)} · last updated {date(data.profile.lastUpdatedAt)}
          </SubHead>
          <MeasureGrid rows={data.profile.rows} />
          {data.profile.notes ? <p className="mt-2 font-sans text-sm text-text-mid">{data.profile.notes}</p> : null}
        </div>
      ) : null}
      {data.orderLines.map((l) => (
        <div key={`${l.orderNumber}-${l.product}`}>
          <SubHead>
            As entered on {l.orderNumber} ({l.product}) · {date(l.takenAt)}
          </SubHead>
          <MeasureGrid rows={l.rows} />
        </div>
      ))}
    </div>
  );
}

function QuotationView({ data }: { data: Quote }) {
  const { chosenRef } = useContext(FileEditContext);
  const other = (refs: string[]) => Boolean(chosenRef && refs.length && !refs.includes(chosenRef));
  if (data.every((q) => other(q.orderRefs))) return <Empty>No quotation on a commission yet.</Empty>;
  return (
    <div className="space-y-4 font-sans text-sm">
      {data.map((q) => (
        <div key={q.quoteRef} hidden={other(q.orderRefs)}>
          <SubHead>
            {q.quoteRef} · {QUOTE_STATUS[q.status] ?? q.status}
            {q.agreedAt ? ` · ${date(q.agreedAt)}` : ""}
          </SubHead>
          <ul className="mt-1 text-ink">
            {q.lines.map((l, i) => (
              <li key={i}>
                {l.quantity > 1 ? `${l.quantity} × ` : ""}
                {l.description}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-text-mid">
            {money(q.total, q.currency)} · {q.depositPercent}% deposit
            {q.expectedDeliveryDate ? ` · delivery ${date(q.expectedDeliveryDate)}` : ""}
          </p>
          {q.notes ? <p className="mt-1 text-text-mid">{q.notes}</p> : null}
        </div>
      ))}
    </div>
  );
}

function BalanceView({ data }: { data: Balance }) {
  const { chosenRef } = useContext(FileEditContext);
  if (data.length === 0) return <Empty>No commission yet.</Empty>;
  return (
    <div className="space-y-4 font-sans text-sm">
      {data.map((p) => (
        <div key={p.orderRef} hidden={notChosen(p.orderRef, chosenRef)}>
          <SubHead>{p.orderRef}</SubHead>
          {p.totalNGN > 0 ? (
            <dl className="mt-1 grid grid-cols-3 gap-2">
              {(
                [
                  ["Price", p.totalNGN],
                  ["Paid", p.paidNGN],
                  ["Balance", p.balanceNGN],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-10px uppercase text-text-light">{label}</dt>
                  <dd className="text-ink">{money(value, "NGN")}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-1 text-text-mid">No price agreed yet.</p>
          )}
          <ul className="mt-1 space-y-1">
            {p.payments.map((row) => (
              <li key={row.reference} className="flex flex-wrap justify-between gap-2">
                <span className="text-ink">
                  {money(row.amount, row.currency)} · {row.purpose.toLowerCase()} · {row.status.toLowerCase()}
                </span>
                <span className="text-text-mid">
                  {date(row.createdAt)}
                  {row.receiptUrl ? (
                    <>
                      {" · "}
                      <a href={row.receiptUrl} target="_blank" rel="noreferrer" className="underline">
                        receipt
                      </a>
                    </>
                  ) : null}
                </span>
              </li>
            ))}
            {p.payments.length === 0 && p.totalNGN > 0 ? (
              <li className="text-text-mid">No payments in the ledger yet.</li>
            ) : null}
          </ul>
        </div>
      ))}
    </div>
  );
}
