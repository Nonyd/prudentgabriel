"use client";

import { Check, Lock } from "lucide-react";
import type { BespokeStage } from "@prisma/client";
import { STAGE_ORDER } from "@/lib/bespoke-stages";
import { formatDate, formatNGN } from "@/lib/utils";
import type { ClientFile, Commission } from "@/components/admin/ClientFileClient";

/**
 * The client file's side menu, stage bar and overview cards. Every status here is
 * read from the file the API sent for this viewer, for the commission being shown;
 * a section kept from them says so and gives nothing away.
 */

export type SectionKey = keyof ClientFile["sections"];
export type SectionId = "overview" | SectionKey;
export type SectionStatus = "done" | "needs" | "none" | "locked";
export type SectionInfo = {
  key: SectionKey;
  label: string;
  status: SectionStatus;
  /** Nothing recorded yet: offered under "Not added yet". */
  missing: boolean;
  /** A count or short value on the right of the menu. */
  hint?: string;
  summary: string;
};

export const SECTION_GROUPS: { label: string; items: { key: SectionKey; label: string }[] }[] = [
  {
    label: "The piece",
    items: [
      { key: "illustrations", label: "Photos & mood board" },
      { key: "about", label: "The dress" },
      { key: "brief", label: "Production brief" },
      { key: "fabric", label: "Fabric type" },
      { key: "beads", label: "Beads needed" },
    ],
  },
  {
    label: "Client",
    items: [
      { key: "consultation", label: "Consultation" },
      { key: "measurements", label: "Measurements" },
    ],
  },
  {
    label: "Money",
    items: [
      { key: "quotation", label: "Quotation" },
      { key: "invoice", label: "Invoice" },
      { key: "balance", label: "Balance" },
      { key: "cost", label: "Cost of production" },
    ],
  },
  {
    label: "Making",
    items: [
      { key: "making", label: "Who is making it" },
      { key: "fitting", label: "Fitting and alteration" },
      { key: "delivery", label: "Delivery" },
    ],
  },
];

const KEYS = SECTION_GROUPS.flatMap((g) => g.items.map((i) => i.key));

export function isSectionId(v: string): v is SectionId {
  return v === "overview" || (KEYS as string[]).includes(v);
}

const day = (v: string | null | undefined) => (v ? formatDate(v, "d MMM yyyy") : "");

/** "₦2.1m" for the menu, where there is no room for the figure in full. */
function shortNGN(n: number): string {
  if (n >= 1_000_000) return `₦${Number((n / 1_000_000).toFixed(2))}m`;
  if (n >= 1_000) return `₦${Math.round(n / 1_000)}k`;
  return formatNGN(n);
}

function clip(text: string | null | undefined, max = 110): string {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

type Found = Omit<SectionInfo, "key" | "label">;
const nothing = (summary = "Nothing added yet"): Found => ({ status: "none", missing: true, summary });

function spec(g: { items: { name: string; quantity: string | null }[]; notes: unknown[] } | undefined): Found {
  if (!g || !(g.items.length || g.notes.length)) return nothing();
  return {
    status: "done",
    missing: false,
    hint: g.items.length ? String(g.items.length) : undefined,
    summary:
      clip(g.items.map((m) => (m.quantity ? `${m.name}, ${m.quantity}` : m.name)).join(" · ")) ||
      plural(g.notes.length, "note"),
  };
}

/** Pure: what each section holds for one commission. */
export function sectionInfos(s: ClientFile["sections"], orderRef: string | null, pictureCount: number): SectionInfo[] {
  const mine = <T extends { orderRef?: string }>(rows: T[]) => rows.find((r) => r.orderRef === orderRef);

  const read: { [K in SectionKey]: () => Found } = {
    illustrations: () => {
      if (!s.illustrations.visible) return nothing();
      const approval = mine(s.illustrations.data.commissions)?.designApproval.status;
      const hint = pictureCount ? String(pictureCount) : undefined;
      const count = plural(pictureCount, "picture");
      if (approval === "CHANGES_REQUESTED") {
        return { status: "needs", missing: false, hint, summary: `She asked for changes · ${count}` };
      }
      if (approval === "PENDING") {
        return { status: "needs", missing: false, hint, summary: `Waiting for her approval · ${count}` };
      }
      if (!pictureCount) return nothing("No pictures yet");
      return { status: "done", missing: false, hint, summary: approval === "APPROVED" ? `Design approved · ${count}` : count };
    },
    about: () => {
      const g = s.about.visible ? mine(s.about.data) : undefined;
      if (!g || !(g.description || g.features.length || g.notes.length)) return nothing();
      const words =
        clip(g.description) || clip(g.features.map((f) => f.label).join(", ")) || plural(g.notes.length, "note");
      return { status: "done", missing: false, summary: words };
    },
    brief: () => {
      const g = s.brief.visible ? mine(s.brief.data) : undefined;
      if (!g || !(g.brief || g.notes.length)) return nothing();
      return {
        status: "done",
        missing: false,
        hint: g.notes.length ? String(g.notes.length) : undefined,
        summary: clip(g.brief) || plural(g.notes.length, "note"),
      };
    },
    fabric: () => spec(s.fabric.visible ? mine(s.fabric.data) : undefined),
    beads: () => spec(s.beads.visible ? mine(s.beads.data) : undefined),
    consultation: () => {
      if (!s.consultation.visible) return nothing();
      const d = s.consultation.data;
      const live = d.bookings.filter((b) => !b.status.startsWith("CANCELLED"));
      const held = live.find((b) => b.completedAt || b.status === "COMPLETED");
      if (held) {
        const on = held.completedAt ?? held.date;
        return {
          status: "done",
          missing: false,
          summary: [on ? `Held ${day(on)}` : "Held", held.sessionNotes ? "session notes" : null, held.consultant]
            .filter(Boolean)
            .join(" · "),
        };
      }
      const brief = mine(d.briefs);
      if (brief && (brief.brief || brief.moodboardImages.length)) {
        return { status: "done", missing: false, summary: clip(brief.brief) || "Her mood board" };
      }
      if (live[0]) {
        return {
          status: "needs",
          missing: false,
          summary: live[0].date ? `Booked for ${day(live[0].date)}, not marked as held` : "Booked, no date yet",
        };
      }
      const notes = d.notes ?? [];
      if (notes.length) return { status: "done", missing: false, summary: plural(notes.length, "note") };
      if (d.enquiries.length) {
        return { status: "needs", missing: false, summary: "She sent an enquiry. No consultation on record." };
      }
      return nothing("No consultation on record");
    },
    measurements: () => {
      if (!s.measurements.visible) return nothing();
      const d = s.measurements.data;
      const c = d.commissions?.find((x) => x.orderRef === orderRef);
      if (c?.source === "commission") {
        return {
          status: "done",
          missing: false,
          summary: c.takenAt ? `Taken for this commission, ${day(c.takenAt)}` : "Taken for this commission",
        };
      }
      if (c?.source === "client") {
        const last = d.profile?.lastUpdatedAt;
        return {
          status: "needs",
          missing: false,
          hint: "To take",
          summary: `Not taken for this commission.${last ? ` Her last set is from ${day(last)}.` : ""}`,
        };
      }
      if (!orderRef && d.profile) {
        return { status: "done", missing: false, summary: `Last updated ${day(d.profile.lastUpdatedAt)}` };
      }
      return nothing("None on record");
    },
    quotation: () => {
      const all = s.quotation.visible ? s.quotation.data.filter((x) => orderRef && x.orderRefs.includes(orderRef)) : [];
      const q = all.filter((x) => x.status !== "SUPERSEDED").at(-1) ?? all.at(-1);
      if (!q) return nothing();
      const total = q.currency === "NGN" ? formatNGN(q.total) : `${q.currency} ${q.total.toLocaleString("en-GB")}`;
      if (q.status === "APPROVED" || q.status === "CONVERTED") {
        return { status: "done", missing: false, summary: `${total} agreed${q.agreedAt ? ` ${day(q.agreedAt)}` : ""}` };
      }
      const words: Record<string, string> = {
        DRAFT: "draft, not sent",
        SENT: "waiting for her answer",
        REJECTED: "she declined",
        SUPERSEDED: "replaced",
      };
      return { status: "needs", missing: false, summary: `${total} · ${words[q.status] ?? q.status.toLowerCase()}` };
    },
    invoice: () => {
      const list = (s.invoice.visible ? (mine(s.invoice.data)?.invoices ?? []) : []).filter(
        (i) => i.status !== "CANCELLED",
      );
      const last = list.at(-1);
      if (!last) return nothing();
      const wrong = list.some((i) => i.status === "OVERDUE" || i.status === "DRAFT");
      return {
        status: wrong ? "needs" : "done",
        missing: false,
        hint: list.length > 1 ? String(list.length) : undefined,
        summary: `${last.invoiceNumber} · ${last.status.toLowerCase().replace(/_/g, " ")}`,
      };
    },
    balance: () => {
      const b = s.balance.visible ? mine(s.balance.data) : undefined;
      if (!b || !(b.totalNGN > 0)) return nothing("No price agreed yet");
      if (b.balanceNGN > 0) {
        return {
          status: "needs",
          missing: false,
          hint: shortNGN(b.balanceNGN),
          summary: `${formatNGN(b.paidNGN)} paid · ${formatNGN(b.balanceNGN)} still to pay`,
        };
      }
      return { status: "done", missing: false, hint: "Paid", summary: `${formatNGN(b.paidNGN)} paid in full` };
    },
    cost: () => {
      const c = s.cost.visible ? mine(s.cost.data)?.cost : undefined;
      if (!c || (!c.sheet && !c.materials.totalNGN && !c.materials.unpriced)) return nothing();
      const left = c.agreedPriceNGN && c.marginNGN != null ? Math.round((c.marginNGN / c.agreedPriceNGN) * 100) : null;
      const made = c.costOfProductionNGN ?? c.materials.totalNGN;
      if (!c.sheet || c.materials.unpriced) {
        return {
          status: "needs",
          missing: false,
          summary: c.materials.unpriced
            ? `${plural(c.materials.unpriced, "material")} with no cost recorded`
            : `${formatNGN(made)} of materials. Labour not counted yet.`,
        };
      }
      return {
        status: "done",
        missing: false,
        hint: left != null ? `${left}%` : undefined,
        summary: `${formatNGN(made)} to make${c.marginNGN != null ? ` · ${formatNGN(c.marginNGN)} left after cost` : ""}`,
      };
    },
    making: () => {
      const people = s.making.visible ? (mine(s.making.data)?.people ?? []) : [];
      if (!people.length) return nothing("Nobody assigned yet");
      const names = [...new Set(people.map((p) => p.name))];
      return { status: "done", missing: false, hint: String(names.length), summary: clip(names.join(", ")) };
    },
    fitting: () => {
      const f = s.fitting.visible ? mine(s.fitting.data) : undefined;
      if (!f) return nothing();
      const open = f.alterationRequests.filter(
        (a) => a.status === "REQUESTED" || a.status === "ACCEPTED" || a.status === "IN_PROGRESS",
      );
      const done = f.stages.filter((x) => x.doneAt);
      const hint = done.length ? `${done.length} of ${f.stages.length}` : undefined;
      if (open.length) {
        return { status: "needs", missing: false, hint, summary: `${plural(open.length, "alteration")} still open` };
      }
      if (f.stages.length && done.length === f.stages.length) {
        return { status: "done", missing: false, hint, summary: "All fittings done" };
      }
      if (done.length) {
        const next = f.stages.find((x) => !x.doneAt);
        return {
          status: "needs",
          missing: false,
          hint,
          summary: `${done.map((x) => x.label).join(", ")} done. ${next?.label ?? "The next"} still to do.`,
        };
      }
      if (f.notes.length || f.stages.some((x) => x.history.length)) {
        return { status: "needs", missing: false, summary: "Notes added. No fitting marked as done." };
      }
      return nothing("No fitting yet");
    },
    delivery: () => {
      const d = s.delivery.visible ? mine(s.delivery.data) : undefined;
      if (!d) return nothing();
      if (d.receiptConfirmedAt) {
        return { status: "done", missing: false, summary: `She confirmed receipt ${day(d.receiptConfirmedAt)}` };
      }
      if (d.deliveredAt) {
        return { status: "needs", missing: false, summary: `Delivered ${day(d.deliveredAt)}. Waiting for her to confirm.` };
      }
      if (!d.expectedDate) return nothing("No delivery date set");
      const late = new Date(d.expectedDate).getTime() < new Date().setHours(0, 0, 0, 0);
      return {
        status: late ? "needs" : "none",
        missing: false,
        hint: formatDate(d.expectedDate, "d MMM"),
        summary: late ? `Was expected ${day(d.expectedDate)}` : `Expected ${day(d.expectedDate)}`,
      };
    },
  };

  return SECTION_GROUPS.flatMap((g) => g.items)
    .filter((i) => s[i.key])
    .map(({ key, label }) =>
      s[key].visible
        ? { key, label, ...read[key]() }
        : { key, label, status: "locked" as const, missing: false, summary: "Not open to you" },
    );
}

const STATUS_WORD: Record<SectionStatus, string> = {
  done: "Done",
  needs: "Needs attention",
  none: "Not started",
  locked: "Not open to you",
};

/** The side menu on a wide screen; a row of chips that scrolls sideways on a phone. */
export function ClientFileNav({
  infos,
  current,
  onSelect,
}: {
  infos: SectionInfo[];
  current: SectionId;
  onSelect: (id: SectionId) => void;
}) {
  const byKey = new Map(infos.map((i) => [i.key, i]));
  const item = (id: SectionId, label: string, info?: SectionInfo) => (
    <li key={id}>
      <a
        href={`#${id}`}
        id={`file-nav-${id}`}
        aria-current={current === id ? "true" : undefined}
        onClick={(e) => {
          // A new tab still opens the link as usual.
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          onSelect(id);
        }}
        className="calm-file-link font-sans text-sm"
      >
        {info?.status === "locked" ? (
          <Lock className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden />
        ) : info ? (
          <span className="calm-file-dot" data-status={info.status} aria-hidden />
        ) : null}
        <span className="calm-file-link-label">{label}</span>
        {info ? <span className="sr-only">, {STATUS_WORD[info.status]}</span> : null}
        {info?.hint ? <span className="calm-file-hint text-xs">{info.hint}</span> : null}
      </a>
    </li>
  );

  return (
    <nav aria-label="Sections of the client file" className="calm-file-nav">
      <ul className="calm-file-list">
        {item("overview", "Overview")}
        {SECTION_GROUPS.map((g) => {
          const shown = g.items.filter((i) => byKey.has(i.key));
          if (!shown.length) return null;
          return (
            <li key={g.label} className="calm-file-group">
              <p className="calm-file-group-label font-sans text-xs font-medium">{g.label}</p>
              <ul className="calm-file-list">{shown.map((i) => item(i.key, i.label, byKey.get(i.key)))}</ul>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The thirteen steps in nine words she would use. */
const PHASES: { label: string; stages: BespokeStage[] }[] = [
  { label: "Consultation", stages: ["CONSULTATION_BOOKING", "CONSULTATION_SESSION"] },
  { label: "Invoice", stages: ["INVOICE_ISSUANCE"] },
  { label: "Consultation fee", stages: ["PAYMENT_CONFIRMATION"] },
  { label: "Sketch", stages: ["SKETCHING_CONCEPT"] },
  { label: "Fabric", stages: ["FABRIC_SOURCING"] },
  { label: "Approval", stages: ["DESIGN_APPROVAL"] },
  { label: "Tailoring", stages: ["TAILORING"] },
  { label: "Fittings and finishing", stages: ["FIRST_FITTING", "ALTERATIONS", "BEADING_FINISHING", "FINAL_FITTING"] },
  { label: "Delivery", stages: ["DELIVERY"] },
];

export function ClientFileStageBar({ commission }: { commission: Commission }) {
  const { currentStage, status } = commission;
  const delivered = status === "DELIVERED";
  const cancelled = status === "CANCELLED";
  const at = STAGE_ORDER.indexOf(currentStage);
  const words = delivered
    ? "Delivered"
    : cancelled
      ? "Cancelled"
      : `Now at ${commission.currentStageLabel ?? "a step the atelier added"}`;
  // A step the atelier added has no place among the nine, and a cancelled piece is not on its way.
  if (!delivered && (cancelled || at < 0)) {
    return <p className="font-sans text-sm text-text-mid">{words}</p>;
  }
  return (
    <section aria-label="Stages">
      <p className="calm-file-now font-sans text-sm text-ink">{words}</p>
      <ol className="calm-file-stages" aria-hidden>
        {PHASES.map((p) => {
          const first = STAGE_ORDER.indexOf(p.stages[0]!);
          const last = STAGE_ORDER.indexOf(p.stages.at(-1)!);
          const state = delivered || at > last ? "DONE" : at >= first ? "ACTIVE" : undefined;
          return (
            <li key={p.label} data-status={state}>
              <span data-status={state} className="calm-seg block h-1.5 rounded-full" />
              <span className="calm-file-stage-label font-sans text-xs">{p.label}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const CHIP_TONE: Record<SectionStatus, string> = { done: "done", needs: "needs", none: "neutral", locked: "neutral" };

/** Under the pictures: the few facts asked for most, each section in a line, and what is still missing. */
export function ClientFileSummary({
  file,
  orderRef,
  infos,
  canAdd,
  onSelect,
}: {
  file: ClientFile;
  orderRef: string | null;
  infos: SectionInfo[];
  /** Admins add from the file; everyone else is only told. */
  canAdd: boolean;
  onSelect: (id: SectionId) => void;
}) {
  const s = file.sections;
  const balance = s.balance.visible ? s.balance.data.find((b) => b.orderRef === orderRef) : undefined;
  const delivery = s.delivery.visible ? s.delivery.data.find((d) => d.orderRef === orderRef) : undefined;
  const fitting = s.fitting.visible ? s.fitting.data.find((f) => f.orderRef === orderRef) : undefined;
  const nextFitting = fitting?.stages.find((f) => !f.doneAt);

  const facts: { label: string; value: string; tone?: "wine" }[] = [];
  if (delivery) {
    facts.push(
      delivery.deliveredAt
        ? { label: "Delivered", value: day(delivery.deliveredAt) }
        : { label: "Ready by", value: delivery.expectedDate ? day(delivery.expectedDate) : "No date" },
    );
  }
  if (balance) {
    const priced = balance.totalNGN > 0;
    facts.push({ label: "Price agreed", value: priced ? formatNGN(balance.totalNGN) : "Not yet" });
    if (priced) {
      facts.push(
        balance.balanceNGN > 0
          ? { label: "Balance", value: formatNGN(balance.balanceNGN), tone: "wine" }
          : { label: "Balance", value: "Paid" },
      );
    }
  }
  if (fitting?.stages.length) facts.push({ label: "Next fitting step", value: nextFitting?.label ?? "All done" });

  const cards = infos.filter((i) => i.key !== "illustrations" && !i.missing && i.status !== "locked");
  const missing = infos.filter((i) => i.missing);

  return (
    <>
      {facts.length ? (
        <dl className="calm-file-facts">
          {facts.map((f) => (
            <div key={f.label} className="calm-client-figure rounded-xl p-3.5">
              <dt className="font-sans text-13px text-text-mid">{f.label}</dt>
              <dd
                className={`mt-0.5 break-words font-display text-24px font-semibold leading-tight ${f.tone === "wine" ? "calm-file-wine" : "text-ink"}`}
              >
                {f.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {cards.length ? (
        <ul className="calm-file-cards" aria-label="Sections">
          {cards.map((c) => (
            <li key={c.key}>
              <button type="button" onClick={() => onSelect(c.key)} className="calm-file-card">
                <span className="flex items-start justify-between gap-2">
                  <span className="font-sans text-15px font-medium text-ink">{c.label}</span>
                  <span className="calm-chip shrink-0 whitespace-nowrap" data-tone={CHIP_TONE[c.status]}>
                    {c.status === "done" ? <Check className="mr-1 h-3 w-3" strokeWidth={2.5} aria-hidden /> : null}
                    {STATUS_WORD[c.status]}
                  </span>
                </span>
                <span className="mt-1.5 block break-words font-sans text-13px leading-relaxed text-text-mid">
                  {c.summary}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {missing.length ? (
        <div className="calm-file-missing">
          <p className="font-sans text-sm text-text-mid">Not added yet:</p>
          <ul className="flex flex-wrap gap-2">
            {missing.map((m) => (
              <li key={m.key}>
                <button type="button" onClick={() => onSelect(m.key)} className="calm-file-add font-sans text-13px">
                  {canAdd ? <span aria-hidden>+ </span> : null}
                  {m.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
