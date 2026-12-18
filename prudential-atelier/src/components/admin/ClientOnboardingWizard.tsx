"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { Check } from "lucide-react";
import type { BespokeStage } from "@prisma/client";
import { Button } from "@/components/ui/Button";
import { STAGE_DESCRIPTIONS, STAGE_LABELS, STAGE_ORDER } from "@/lib/bespoke-stages";
import { cn, formatNGN } from "@/lib/utils";
import { calmBtnPrimary, calmBtnSecondary, CalmPageHeader } from "@/components/admin/calm/CalmKit";
import { profileMeasurementProblems, type MeasurementData } from "@/lib/measurements";
import {
  ATELIER_TEXT_MAX,
  DEFAULT_ATELIER_SHEET,
  FIGURE_HINT,
  firstFigure,
  isPlainFigure,
  isStandardMeasurementColumn,
  writtenKey,
  type AtelierExtraValue,
  type AtelierMeasurementField,
} from "@/lib/atelier/measurement-fields-shared";

/**
 * Admin → Clients → New client. Three steps: about her, her measurements (these can
 * wait), and her first commission with its price, payments and stage. The server
 * (POST /api/admin/clients/onboard) makes her account, quotation, commission, invoice,
 * payments and stage history; the order code comes from the website's own conversion.
 * Figures typed under Measurements are then saved to that commission, which also makes
 * them her latest set. An unsent draft is kept in this browser only.
 */

type PaymentRow = { amount: string; date: string; method: "BANK_TRANSFER" | "MANUAL"; note: string };
type StageRow = { note: string; doneOn: string };
type Draft = {
  client: { name: string; noEmail: boolean; email: string; phone: string; street: string; city: string; state: string; country: string; teamNote: string };
  commission: {
    title: string;
    occasion: string;
    garmentTypeId: string;
    description: string;
    brief: string;
    orderDate: string;
    eventDate: string;
    eventLocation: string;
    deliveryDate: string;
  };
  money: { price: string; payments: PaymentRow[] };
  progress: { currentStage: BespokeStage; stages: Partial<Record<BespokeStage, StageRow>> };
  /** Typed as the house writes them (34, 32.5-34); by sheet key. */
  measure: { unit: "inches" | "cm"; values: Record<string, string>; notes: string };
};

type Created = {
  clientId: string;
  email: string;
  placeholder: boolean;
  orderId: string;
  orderRef: string;
  invoiceNumber: string;
  quoteRef: string;
  productionUnlocked: boolean;
};

const DRAFT_KEY = "pa:new-client-draft:v1";
const today = () => new Date().toISOString().slice(0, 10);

const INTAKE: BespokeStage[] = STAGE_ORDER.slice(0, STAGE_ORDER.indexOf("SKETCHING_CONCEPT" as BespokeStage));
const PRODUCTION: BespokeStage[] = STAGE_ORDER.slice(STAGE_ORDER.indexOf("SKETCHING_CONCEPT" as BespokeStage));
const IN_PERSON = new Set<string>(["DESIGN_APPROVAL", "FINAL_FITTING"]);

const OCCASIONS = ["Wedding", "Traditional wedding", "Birthday", "Engagement", "Owambe / party", "Red carpet", "Graduation", "Church service", "Anniversary"];

function blankDraft(): Draft {
  return {
    client: { name: "", noEmail: false, email: "", phone: "", street: "", city: "", state: "", country: "Nigeria", teamNote: "" },
    commission: { title: "", occasion: "", garmentTypeId: "", description: "", brief: "", orderDate: today(), eventDate: "", eventLocation: "", deliveryDate: "" },
    money: { price: "", payments: [] },
    progress: { currentStage: "SKETCHING_CONCEPT" as BespokeStage, stages: {} },
    measure: { unit: "inches", values: {}, notes: "" },
  };
}

/** "1,200,000" or "₦1.2m"-ish typing → 1200000; empty or nonsense → NaN. */
function amount(v: string): number {
  const cleaned = v.replace(/[₦,\s]/g, "");
  return cleaned ? Number(cleaned) : NaN;
}

const STEPS = [
  { key: "about", title: "About her" },
  { key: "measure", title: "Measurements" },
  { key: "commission", title: "First commission" },
] as const;

/** A length box with no figure in it ("abc"), or figures that cannot be right. Only cup size takes words. */
function measureErrors(m: Draft["measure"], fields: AtelierMeasurementField[]): Record<string, string> {
  const e: Record<string, string> = {};
  const columns: Record<string, number | null> = {};
  for (const f of fields) {
    const raw = (m.values[f.key] ?? "").trim();
    if (!raw) continue;
    const first = firstFigure(raw);
    if (f.type !== "text" && first == null) e[`m_${f.key}`] = "Enter a figure, e.g. 34 or 32.5-34.";
    else if (isStandardMeasurementColumn(f.key)) columns[f.key] = first;
    else if (isPlainFigure(raw) && !(Number(raw) > 0 && Number(raw) <= 400)) e[`m_${f.key}`] = "That figure does not look right.";
  }
  const problems = profileMeasurementProblems({ ...columns, unit: m.unit } as MeasurementData);
  for (const [k, msg] of Object.entries(problems?.fieldErrors ?? {})) if (msg) e[`m_${k}`] = msg;
  return e;
}

/** What PATCH /api/bespoke/:id/measurements takes; null when nothing was typed. */
function measureBody(m: Draft["measure"], fields: AtelierMeasurementField[]) {
  const columns: Record<string, number | null> = {};
  const extra: Record<string, AtelierExtraValue> = {};
  for (const f of fields) {
    const raw = (m.values[f.key] ?? "").trim();
    if (!raw) continue;
    if (isStandardMeasurementColumn(f.key)) {
      columns[f.key] = firstFigure(raw);
      if (!isPlainFigure(raw)) extra[writtenKey(f.key)] = raw;
    } else {
      extra[f.key] = f.type !== "text" && isPlainFigure(raw) ? Number(raw) : raw;
    }
  }
  if (!Object.keys(columns).length && !Object.keys(extra).length && !m.notes.trim()) return null;
  return { ...columns, extra, unit: m.unit, notes: m.notes.trim() };
}

async function saveMeasurements(orderId: string, body: NonNullable<ReturnType<typeof measureBody>>): Promise<string | null> {
  try {
    const res = await fetch(`/api/bespoke/${orderId}/measurements`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) return null;
    const j = (await res.json().catch(() => ({}))) as { error?: unknown };
    return typeof j.error === "string" ? j.error : "The server did not accept them.";
  } catch {
    return "The server could not be reached.";
  }
}

const inputCls =
  "mt-1.5 min-h-[44px] w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2.5 font-sans text-sm text-ink transition-colors focus:border-nut focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40";
const labelCls = "block font-sans text-sm font-medium text-text-mid";

function Field({ label, hint, error, required, children }: { label: string; hint?: string; error?: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={labelCls}>
        {label}
        {required ? <span className="text-error"> *</span> : null}
      </span>
      {children}
      {error ? <span data-field-error className="mt-1 block font-sans text-xs text-error">{error}</span> : hint ? <span className="mt-1 block font-sans text-xs text-text-light">{hint}</span> : null}
    </label>
  );
}

export function ClientOnboardingWizard() {
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [restored, setRestored] = useState(false);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [garments, setGarments] = useState<{ id: string; label: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<{ message: string; clientId?: string } | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [sheet, setSheet] = useState<AtelierMeasurementField[]>(DEFAULT_ATELIER_SHEET);
  /** Her file is made but her figures were not saved: why, with the figures kept for another try. */
  const [measureFailed, setMeasureFailed] = useState<string | null>(null);
  /** After "Save and add another": who was just added. */
  const [lastAdded, setLastAdded] = useState<{ name: string; clientId: string; orderRef: string } | null>(null);

  // Restore an unsent draft, once.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Draft;
        if (saved?.client && saved?.commission && saved?.money && saved?.progress) {
          // A draft from before measurements were on this form has none.
          setDraft({ ...saved, measure: saved.measure ?? blankDraft().measure });
          // A form opened and left blank is not worth a message.
          setRestored(Boolean(saved.client.name || saved.client.phone || saved.commission.title || saved.money.price));
        }
      }
    } catch {
      /* no storage: start blank */
    }
  }, []);

  useEffect(() => {
    if (created) return;
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* no storage */
    }
  }, [draft, created]);

  useEffect(() => {
    void fetch("/api/bespoke/garment-types")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((j: { items?: { id: string; label: string }[] }) => setGarments(j.items ?? []))
      .catch(() => undefined);
    void fetch("/api/atelier/measurement-fields")
      .then((r) => (r.ok ? r.json() : { fields: [] }))
      .then((j: { fields?: AtelierMeasurementField[] }) => {
        if (j.fields?.length) setSheet(j.fields);
      })
      .catch(() => undefined);
  }, []);

  // Asked for now, plus anything typed before a field was retired.
  const measureFields = sheet.filter((f) => !f.retired || draft.measure.values[f.key]);

  const set = <K extends keyof Draft>(section: K, patch: Partial<Draft[K]>) =>
    setDraft((d) => ({ ...d, [section]: { ...d[section], ...patch } }));

  const price = amount(draft.money.price);
  const paid = draft.money.payments.reduce((s, p) => s + (amount(p.amount) || 0), 0);
  const balance = (Number.isFinite(price) ? price : 0) - paid;
  const targetIndex = PRODUCTION.indexOf(draft.progress.currentStage);
  const doneStages = PRODUCTION.slice(0, targetIndex);

  function validate(i: number): Record<string, string> {
    const e: Record<string, string> = {};
    const { client: c, commission: k, money: m } = draft;
    if (i === 0) {
      if (c.name.trim().length < 2) e.name = "Her name is needed.";
      if (!c.noEmail) {
        if (!c.email.trim()) e.email = "Add her email, or tick “She has no email”.";
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email.trim())) e.email = "That email does not look right.";
      }
      if (c.country.trim().length < 2) e.country = "Country is needed.";
    }
    if (i === 1) Object.assign(e, measureErrors(draft.measure, measureFields));
    if (i === 2) {
      if (k.title.trim().length < 2) e.title = "Name the piece, e.g. “Birthday dress”.";
      if (k.occasion.trim().length < 2) e.occasion = "The occasion is needed.";
      if (k.description.trim().length < 2) e.description = "Describe the piece in a line or two.";
      if (!k.orderDate) e.orderDate = "When did she order?";
      else if (k.orderDate > today()) e.orderDate = "The order date cannot be in the future.";
      if (k.deliveryDate && k.deliveryDate < k.orderDate) e.deliveryDate = "Delivery is before the order date.";
      if (!(price > 0)) e.price = "Enter the agreed price.";
      m.payments.forEach((p, n) => {
        if (!(amount(p.amount) > 0)) e[`pay${n}`] = "Enter the amount.";
        else if (!p.date) e[`pay${n}`] = "Enter the date she paid.";
        else if (p.date > today()) e[`pay${n}`] = "A payment cannot be in the future.";
      });
      if (price > 0 && paid > price + 0.01) e.paid = "She has paid more than the agreed price.";
    }
    return e;
  }

  function goTo(next: number) {
    // Forward moves check every step on the way; going back never blocks.
    for (let i = step; i < next; i++) {
      const e = validate(i);
      if (Object.keys(e).length) {
        setErrors(e);
        setStep(i);
        return;
      }
    }
    setErrors({});
    setStep(next);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById("onboard-top")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  // Save works from any step, so a step with something missing opens at the first thing to fix.
  useEffect(() => {
    if (!Object.keys(errors).length) return;
    const first = document.querySelector<HTMLElement>("#onboard-top [data-field-error]");
    const input = first?.closest("label, li")?.querySelector<HTMLElement>("input, textarea, select");
    (input ?? first)?.scrollIntoView({ block: "center" });
    input?.focus({ preventScroll: true });
  }, [errors]);

  async function save(another: boolean) {
    if (saving) return;
    for (let i = 0; i < STEPS.length; i++) {
      const e = validate(i);
      if (Object.keys(e).length) {
        setErrors(e);
        setStep(i);
        return;
      }
    }
    setErrors({});
    setSaving(true);
    setServerError(null);
    const { client: c, commission: k } = draft;
    const body = {
      client: {
        name: c.name,
        email: c.noEmail ? "" : c.email,
        phone: c.phone,
        street: c.street,
        city: c.city,
        state: c.state,
        country: c.country,
        teamNote: c.teamNote,
      },
      commission: { ...k, garmentTypeId: k.garmentTypeId || null },
      money: {
        price,
        payments: draft.money.payments.map((p) => ({ amount: amount(p.amount), date: p.date, method: p.method, note: p.note })),
      },
      progress: {
        currentStage: draft.progress.currentStage,
        stages: Object.fromEntries(doneStages.map((s) => [s, draft.progress.stages[s] ?? { note: "", doneOn: "" }])),
      },
    };
    try {
      const res = await fetch("/api/admin/clients/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const j = (await res.json().catch(() => ({}))) as Partial<Created> & { error?: string; ok?: boolean };
      if (!res.ok || !j.ok) {
        setServerError({ message: j.error ?? "Could not add the client.", clientId: j.clientId });
        document.getElementById("onboard-top")?.scrollIntoView({ block: "start" });
        return;
      }
      const made = j as Created;
      const figures = measureBody(draft.measure, measureFields);
      const failed = figures ? await saveMeasurements(made.orderId, figures) : null;
      if (another && !failed) {
        toast.success(`${draft.client.name.trim()} added`);
        const name = draft.client.name.trim();
        startOver();
        setLastAdded({ name, clientId: made.clientId, orderRef: made.orderRef });
        document.getElementById("onboard-top")?.scrollIntoView({ block: "start" });
        return;
      }
      setMeasureFailed(failed);
      setCreated(made);
      try {
        window.localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* no storage */
      }
    } catch {
      setServerError({ message: "Could not reach the server. Your answers are kept; try again." });
    } finally {
      setSaving(false);
    }
  }

  async function retryMeasurements() {
    const figures = measureBody(draft.measure, measureFields);
    if (!created || !figures || saving) return;
    setSaving(true);
    const failed = await saveMeasurements(created.orderId, figures);
    setSaving(false);
    setMeasureFailed(failed);
    if (failed) toast.error(failed);
    else toast.success("Measurements saved");
  }

  function startOver() {
    setMeasureFailed(null);
    setLastAdded(null);
    setDraft(blankDraft());
    setRestored(false);
    setStep(0);
    setErrors({});
    setServerError(null);
    setCreated(null);
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* no storage */
    }
  }

  const garmentLabel = useMemo(() => garments.find((g) => g.id === draft.commission.garmentTypeId)?.label ?? null, [garments, draft.commission.garmentTypeId]);

  if (created) {
    return (
      <Done
        created={created}
        name={draft.client.name}
        onAnother={startOver}
        measured={measureBody(draft.measure, measureFields) !== null}
        measureFailed={measureFailed}
        retrying={saving}
        onRetry={() => void retryMeasurements()}
      />
    );
  }

  const { client: c, commission: k, money: m, progress: p } = draft;

  const typedCount = measureFields.filter((f) => draft.measure.values[f.key]?.trim()).length;
  const jumpTo = (id: string) => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  return (
    <div id="onboard-top" className="scroll-mt-6 space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/clients", label: "Clients" }}
        title="New client"
        sub="Three short steps, for a client who came to the house directly. Nothing is emailed to her."
        actions={
          <>
            <button type="button" disabled={saving} onClick={() => void save(true)} className={cn(calmBtnSecondary, "min-h-[44px]")}>
              Save and add another
            </button>
            <button type="button" disabled={saving} onClick={() => void save(false)} className={cn(calmBtnPrimary, "min-h-[44px]")}>
              {saving ? "Making her file…" : "Save client"}
            </button>
          </>
        }
      />

      {lastAdded ? (
        <div role="status" className="calm-new-added flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2 font-sans text-sm">
          <span>
            {lastAdded.name} is added, order {lastAdded.orderRef}. You can add the next client now.
          </span>
          <Link href={`/admin/clients/${lastAdded.clientId}`} className="inline-flex min-h-[44px] items-center font-medium underline underline-offset-2">
            Open her file
          </Link>
        </div>
      ) : null}

      {restored ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sand bg-bg-surface px-4 py-2 font-sans text-sm text-text-mid">
          <span>Your unsaved answers from last time are back.</span>
          <button type="button" onClick={startOver} className="min-h-[44px] text-sm font-medium text-nut underline underline-offset-2">
            Start a blank form instead
          </button>
        </div>
      ) : null}

      {serverError ? (
        <div role="alert" className="rounded-2xl border border-error/40 bg-error/5 p-4 font-sans text-sm text-error">
          {serverError.message}
          {serverError.clientId ? (
            <Link href={`/admin/clients/${serverError.clientId}`} className="ml-2 inline-flex min-h-[44px] items-center font-semibold underline">
              Open her file
            </Link>
          ) : null}
        </div>
      ) : null}

      {/* Each step is a button, so going back is one tap; going on checks the step first. */}
      <ol className="grid grid-cols-3 gap-2">
        {STEPS.map((s, i) => {
          const state = i === step ? "current" : i < step ? "done" : "todo";
          return (
            <li key={s.key}>
              <button
                type="button"
                onClick={() => (i !== step ? goTo(i) : undefined)}
                aria-current={state === "current" ? "step" : undefined}
                className="group min-h-[44px] w-full rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lightbr focus-visible:ring-offset-2"
              >
                <span
                  data-status={state === "done" ? "DONE" : state === "current" ? "ACTIVE" : undefined}
                  className="calm-seg block h-1.5 rounded-full"
                />
                <span className={`mt-2 block font-sans text-13px sm:text-sm ${state === "current" ? "font-medium text-ink" : "text-text-mid group-hover:text-ink"}`}>
                  {i + 1}. {s.title}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div key={step} className="calm-tabpanel min-w-0 space-y-5">
          {step === 0 ? (
            <>
              <Card title="About her">
              <Field label="Full name" required error={errors.name} hint="As the house addresses her, e.g. “Mrs Adaeze Azazi”.">
                <input className={inputCls} value={c.name} onChange={(e) => set("client", { name: e.target.value })} autoFocus />
              </Field>

              <div className="rounded-2xl border border-sand bg-bg-surface p-4">
                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 accent-choc"
                    checked={c.noEmail}
                    onChange={(e) => set("client", { noEmail: e.target.checked })}
                  />
                  <span>
                    <span className="font-sans text-sm font-semibold text-ink">She has no email</span>
                    <span className="mt-0.5 block font-sans text-xs leading-relaxed text-text-mid">
                      The system gives her a placeholder address that never receives mail. She cannot sign in until her real email is added.
                      Approvals she gives in person are recorded by the team.
                    </span>
                  </span>
                </label>
                {!c.noEmail ? (
                  <div className="mt-4">
                    <Field label="Email" required error={errors.email} hint="Nothing is sent to it now.">
                      <input type="email" className={inputCls} value={c.email} onChange={(e) => set("client", { email: e.target.value })} />
                    </Field>
                  </div>
                ) : null}
              </div>

              <Field label="Phone" hint="With country code, e.g. +234 803 000 0000.">
                <input type="tel" className={inputCls} value={c.phone} onChange={(e) => set("client", { phone: e.target.value })} />
              </Field>

              <Field label="Street address" hint="Where the piece is delivered. Leave blank if you only know the city.">
                <input className={inputCls} value={c.street} onChange={(e) => set("client", { street: e.target.value })} />
              </Field>
              <div className="grid gap-5 sm:grid-cols-3">
                <Field label="City">
                  <input className={inputCls} value={c.city} onChange={(e) => set("client", { city: e.target.value })} />
                </Field>
                <Field label="State">
                  <input className={inputCls} value={c.state} onChange={(e) => set("client", { state: e.target.value })} />
                </Field>
                <Field label="Country" required error={errors.country}>
                  <input className={inputCls} value={c.country} onChange={(e) => set("client", { country: e.target.value })} />
                </Field>
              </div>
              </Card>
              <Card title="Notes">
              <Field label="Note for the team" hint="Only staff see this, e.g. how she found the house, who looks after her.">
                <textarea rows={3} className={inputCls} value={c.teamNote} onChange={(e) => set("client", { teamNote: e.target.value })} />
              </Field>
              </Card>
            </>
          ) : null}

          {step === 1 ? (
            <Card title="Measurements" hint="Type what you have. Leave the rest empty, or skip this step and add them on her file later.">
              <fieldset className="flex flex-wrap gap-2 font-sans text-sm text-ink">
                <legend className="sr-only">Measured in</legend>
                {(["inches", "cm"] as const).map((u) => (
                  <label key={u} className="calm-new-unit">
                    <input
                      type="radio"
                      name="onboard-unit"
                      className="accent-choc"
                      checked={draft.measure.unit === u}
                      onChange={() => set("measure", { unit: u })}
                    />
                    {u === "inches" ? "Inches" : "Centimetres"}
                  </label>
                ))}
              </fieldset>
              <p className="font-sans text-xs text-text-light">{FIGURE_HINT}.</p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-4 md:grid-cols-3">
                {measureFields.map((f) => (
                  <Field key={f.key} label={f.label} hint={f.help} error={errors[`m_${f.key}`]}>
                    <input
                      className={inputCls}
                      autoComplete="off"
                      maxLength={ATELIER_TEXT_MAX}
                      placeholder={f.type === "text" ? "34C" : undefined}
                      value={draft.measure.values[f.key] ?? ""}
                      onChange={(e) => set("measure", { values: { ...draft.measure.values, [f.key]: e.target.value } })}
                    />
                  </Field>
                ))}
              </div>
              <Field label="Notes on her measurements">
                <textarea rows={2} className={inputCls} value={draft.measure.notes} onChange={(e) => set("measure", { notes: e.target.value })} />
              </Field>
            </Card>
          ) : null}

          {step === 2 ? (
            <>
              <Card id="onboard-piece" title="The commission" hint="What she has asked the house to make.">
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="What is being made" required error={errors.title} hint="Short, e.g. “Birthday dress”. It names the commission everywhere.">
                  <input className={inputCls} value={k.title} onChange={(e) => set("commission", { title: e.target.value })} autoFocus />
                </Field>
                <Field label="Occasion" required error={errors.occasion}>
                  <input list="onboard-occasions" className={inputCls} value={k.occasion} onChange={(e) => set("commission", { occasion: e.target.value })} />
                  <datalist id="onboard-occasions">
                    {OCCASIONS.map((o) => (
                      <option key={o} value={o} />
                    ))}
                  </datalist>
                </Field>
              </div>
              <Field label="Garment type" hint={garments.length ? undefined : "No garment types set up yet; you can skip this."}>
                <select className={inputCls} value={k.garmentTypeId} onChange={(e) => set("commission", { garmentTypeId: e.target.value })}>
                  <option value="">Not chosen</option>
                  {garments.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Description" required error={errors.description} hint="One or two lines: the shape and the fabric.">
                <textarea rows={3} className={inputCls} value={k.description} onChange={(e) => set("commission", { description: e.target.value })} />
              </Field>
              <Field label="Production brief" hint="Everything the workroom needs: details, beading, changes she asked for.">
                <textarea rows={5} className={inputCls} value={k.brief} onChange={(e) => set("commission", { brief: e.target.value })} />
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Date she ordered" required error={errors.orderDate} hint="When the price was agreed.">
                  <input type="date" max={today()} className={inputCls} value={k.orderDate} onChange={(e) => set("commission", { orderDate: e.target.value })} />
                </Field>
                <Field label="Delivery date" error={errors.deliveryDate} hint="When the house promised it.">
                  <input type="date" className={inputCls} value={k.deliveryDate} onChange={(e) => set("commission", { deliveryDate: e.target.value })} />
                </Field>
                <Field label="Event date">
                  <input type="date" className={inputCls} value={k.eventDate} onChange={(e) => set("commission", { eventDate: e.target.value })} />
                </Field>
                <Field label="Event location">
                  <input className={inputCls} value={k.eventLocation} onChange={(e) => set("commission", { eventLocation: e.target.value })} />
                </Field>
              </div>
              </Card>
              <Card id="onboard-money" title="Price and payments" hint="What was agreed and what she has paid so far.">
              <Field label="Agreed price (₦)" required error={errors.price} hint="The full price of the piece, in naira.">
                <input inputMode="decimal" className={inputCls} value={m.price} onChange={(e) => set("money", { price: e.target.value })} placeholder="e.g. 8,000,000" />
              </Field>

              <div>
                <p className={labelCls}>Payments she has made</p>
                <p className="mt-1 font-sans text-xs text-text-light">Each transfer or cash payment on its own line, oldest first. Leave empty if she has paid nothing yet.</p>
                <ul className="mt-3 space-y-3">
                  {m.payments.map((row, n) => (
                    <li key={n} className="rounded-2xl border border-sand p-4">
                      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
                        <Field label={`Payment ${n + 1} (₦)`}>
                          <input
                            inputMode="decimal"
                            className={inputCls}
                            value={row.amount}
                            onChange={(e) => set("money", { payments: m.payments.map((x, i) => (i === n ? { ...x, amount: e.target.value } : x)) })}
                          />
                        </Field>
                        <Field label="Date paid">
                          <input
                            type="date"
                            max={today()}
                            className={inputCls}
                            value={row.date}
                            onChange={(e) => set("money", { payments: m.payments.map((x, i) => (i === n ? { ...x, date: e.target.value } : x)) })}
                          />
                        </Field>
                        <Field label="How">
                          <select
                            className={inputCls}
                            value={row.method}
                            onChange={(e) =>
                              set("money", { payments: m.payments.map((x, i) => (i === n ? { ...x, method: e.target.value as PaymentRow["method"] } : x)) })
                            }
                          >
                            <option value="BANK_TRANSFER">Bank transfer</option>
                            <option value="MANUAL">Cash or other</option>
                          </select>
                        </Field>
                        <button
                          type="button"
                          onClick={() => set("money", { payments: m.payments.filter((_, i) => i !== n) })}
                          className="min-h-[44px] font-sans text-sm text-error underline underline-offset-2"
                        >
                          Remove
                        </button>
                      </div>
                      <input
                        className={`${inputCls} mt-3`}
                        placeholder="Note (optional), e.g. “paid by her sister”"
                        value={row.note}
                        onChange={(e) => set("money", { payments: m.payments.map((x, i) => (i === n ? { ...x, note: e.target.value } : x)) })}
                      />
                      {errors[`pay${n}`] ? <p data-field-error className="mt-1 font-sans text-xs text-error">{errors[`pay${n}`]}</p> : null}
                    </li>
                  ))}
                </ul>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="mt-3 min-h-[44px]"
                  onClick={() => set("money", { payments: [...m.payments, { amount: "", date: today(), method: "BANK_TRANSFER", note: "" }] })}
                >
                  + Add a payment
                </Button>
              </div>

              <dl className="grid grid-cols-3 gap-3 rounded-2xl bg-bg-surface p-4 font-sans">
                <div>
                  <dt className="text-sm text-text-mid">Price</dt>
                  <dd className="mt-0.5 font-display text-2xl font-semibold text-ink">{price > 0 ? formatNGN(price) : "—"}</dd>
                </div>
                <div>
                  <dt className="text-sm text-text-mid">Paid</dt>
                  <dd className="mt-0.5 font-display text-2xl font-semibold text-ink">
                    {formatNGN(paid)}
                    {price > 0 ? <span className="ml-1 font-sans text-xs font-normal text-text-mid">({Math.round((paid / price) * 100)}%)</span> : null}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-text-mid">Balance</dt>
                  <dd className={`mt-0.5 font-display text-2xl font-semibold ${balance < 0 ? "text-error" : "text-wine"}`}>{price > 0 ? formatNGN(balance) : "—"}</dd>
                </div>
              </dl>
              {errors.paid ? <p data-field-error className="font-sans text-xs text-error">{errors.paid}</p> : null}
              <p className="font-sans text-xs leading-relaxed text-text-light">
                Production unlocks in the app once the deposit set in Settings is paid. Payments are recorded as confirmed, with today’s
                admin as the person who confirmed them.
              </p>
              </Card>
              <Card id="onboard-stage" title="Where it stands" hint="The stage the work is at today.">
              <p className="font-sans text-sm leading-relaxed text-text-mid">
                Tap the stage the work is at <strong className="text-ink">now</strong>. Every stage before it is recorded as done; you can add when it
                was done and a note. Stages 1–4 (consultation and invoice) are recorded automatically.
              </p>
              <ol className="space-y-2">
                {INTAKE.map((s) => (
                  <li key={s} className="flex items-center gap-3 rounded-2xl px-4 py-2 font-sans text-sm text-text-light">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sand text-text-mid">
                      <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
                    </span>
                    {STAGE_LABELS[s]} <span className="text-xs">· recorded automatically</span>
                  </li>
                ))}
                {PRODUCTION.map((s, i) => {
                  const isNow = s === p.currentStage;
                  const isDone = i < targetIndex;
                  const row = p.stages[s] ?? { note: "", doneOn: "" };
                  return (
                    <li
                      key={s}
                      className={`rounded-2xl border transition-colors ${isNow ? "border-gold bg-gold/10" : isDone ? "border-sand" : "border-transparent hover:border-sand/70"}`}
                    >
                      <button
                        type="button"
                        onClick={() => set("progress", { currentStage: s })}
                        aria-pressed={isNow}
                        className="flex w-full items-start gap-3 px-4 py-3 text-left"
                      >
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                            isNow ? "bg-choc text-cream" : isDone ? "bg-success text-white" : "border border-sand text-text-light"
                          }`}
                        >
                          {isDone ? <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> : STAGE_LABELS[s].split(".")[0]}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block font-sans text-sm font-semibold ${isNow || isDone ? "text-ink" : "text-text-mid"}`}>
                            {STAGE_LABELS[s]}
                            {isNow ? <span className="calm-chip ml-2 !min-h-[24px]" data-tone="needs">She is here</span> : null}
                          </span>
                          <span className="mt-0.5 block font-sans text-xs text-text-light">{STAGE_DESCRIPTIONS[s]}</span>
                        </span>
                      </button>
                      {isDone ? (
                        <div className="grid gap-3 border-t border-sand px-4 py-3 sm:grid-cols-[180px_1fr]">
                          <label className="block">
                            <span className="font-sans text-sm text-text-mid">Done on</span>
                            <input
                              type="date"
                              max={today()}
                              className={inputCls}
                              value={row.doneOn}
                              onChange={(e) => set("progress", { stages: { ...p.stages, [s]: { ...row, doneOn: e.target.value } } })}
                            />
                          </label>
                          <label className="block">
                            <span className="font-sans text-sm text-text-mid">Note (she can see it on her dashboard)</span>
                            <input
                              className={inputCls}
                              placeholder={IN_PERSON.has(s) ? (s === "DESIGN_APPROVAL" ? "Design approved in person." : "Final fitting approved in person.") : "Completed."}
                              value={row.note}
                              onChange={(e) => set("progress", { stages: { ...p.stages, [s]: { ...row, note: e.target.value } } })}
                            />
                          </label>
                          {IN_PERSON.has(s) ? (
                            <p className="font-sans text-xs text-text-mid sm:col-span-2">Recorded as her approval given in person, under your name.</p>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
              </Card>
              <Card title="Check and save" hint="One last look before the file is made.">
              <Review title="About her" onEdit={() => goTo(0)}>
                <Row k="Name" v={c.name} />
                <Row k="Email" v={c.noEmail ? "None — a placeholder address is made for her" : c.email} />
                <Row k="Phone" v={c.phone || "—"} />
                <Row k="Address" v={[c.street, c.city, c.state, c.country].filter(Boolean).join(", ")} />
                {c.teamNote ? <Row k="Team note" v={c.teamNote} /> : null}
              </Review>
              <Review title="Measurements" onEdit={() => goTo(1)}>
                <Row k="Typed in" v={typedCount ? `${typedCount} of ${measureFields.length}` : "None yet. You can add them on her file."} />
              </Review>
              <Review title="The commission" onEdit={() => jumpTo("onboard-piece")}>
                <Row k="Piece" v={[k.title, garmentLabel].filter(Boolean).join(" · ")} />
                <Row k="Occasion" v={k.occasion} />
                <Row k="Description" v={k.description} />
                {k.brief ? <Row k="Brief" v={k.brief} /> : null}
                <Row k="Ordered" v={k.orderDate} />
                <Row k="Delivery" v={k.deliveryDate || "No date yet"} />
                {k.eventDate || k.eventLocation ? <Row k="Event" v={[k.eventDate, k.eventLocation].filter(Boolean).join(" · ")} /> : null}
              </Review>
              <Review title="Price and payments" onEdit={() => jumpTo("onboard-money")}>
                <Row k="Price" v={formatNGN(price || 0)} />
                <Row
                  k="Paid"
                  v={`${formatNGN(paid)} in ${m.payments.length} payment${m.payments.length === 1 ? "" : "s"}${m.payments.length ? ` (${m.payments.map((x) => x.date).join(", ")})` : ""}`}
                />
                <Row k="Balance" v={formatNGN(balance)} />
              </Review>
              <Review title="Where it stands" onEdit={() => jumpTo("onboard-stage")}>
                <Row k="Now at" v={STAGE_LABELS[p.currentStage]} />
                <Row k="Recorded as done" v={doneStages.length ? doneStages.map((s) => STAGE_LABELS[s].replace(/^\d+\.\s*/, "")).join(", ") : "Nothing beyond intake"} />
              </Review>
              </Card>
            </>
          ) : null}

          <footer className="flex flex-wrap items-center justify-between gap-3">
            {step > 0 ? (
              <button type="button" onClick={() => goTo(step - 1)} className={cn(calmBtnSecondary, "min-h-[44px]")}>
                Back
              </button>
            ) : (
              <span />
            )}
            {step < STEPS.length - 1 ? (
              <button type="button" onClick={() => goTo(step + 1)} className={cn(calmBtnPrimary, "min-h-[44px]")}>
                Next: {STEPS[step + 1].title}
              </button>
            ) : (
              <button type="button" disabled={saving} onClick={() => void save(false)} className={cn(calmBtnPrimary, "min-h-[44px]")}>
                {saving ? "Making her file…" : "Save client and commission"}
              </button>
            )}
          </footer>
        </div>

        <aside className="card-surface rounded-2xl p-5 font-sans text-sm xl:sticky xl:top-4" aria-label="Tip">
          <h2 className="font-display text-2xl font-semibold leading-tight text-ink">Tip</h2>
          <dl className="mt-3 divide-y divide-sand/50">
            <TipRow k="About her" v={c.noEmail ? "Name and country" : "Name, country and email (or tick no email)"} />
            <TipRow k="Measurements" v="Can wait" />
            <TipRow k="First commission" v="Piece, occasion, description, order date and price" />
          </dl>
          <p className="mt-3 rounded-xl bg-bg-surface p-3.5 text-13px leading-relaxed text-text-mid">
            If her email is already on a client file, nothing new is made. We show you her file instead.
          </p>
          <h3 className="mt-5 font-medium text-ink">When you save</h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-13px leading-relaxed text-text-mid">
            <li>The order code (ORD-…), quotation and invoice numbers are given by the website, as for any order.</li>
            <li>Her file opens with the brief, payments and stage history filled in.</li>
            <li>Measurements you typed are saved for this commission, dated today.</li>
            <li>No email, message or payment link is sent to her.</li>
          </ul>
        </aside>
      </div>
    </div>
  );
}

function Card({ id, title, hint, children }: { id?: string; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="card-surface scroll-mt-6 rounded-2xl p-5 sm:p-6">
      <h2 className="font-display text-2xl font-semibold leading-tight text-ink">{title}</h2>
      {hint ? <p className="mt-1 font-sans text-sm text-text-mid">{hint}</p> : null}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

function TipRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-text-mid">{k}</dt>
      <dd className="text-right font-medium text-ink">{v}</dd>
    </div>
  );
}

function Review({ title, onEdit, children }: { title: string; onEdit: () => void; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-baseline justify-between border-b border-sand/70 pb-2">
        <h3 className="font-display text-xl font-semibold text-ink">{title}</h3>
        <button type="button" onClick={onEdit} className="min-h-[44px] font-sans text-sm font-medium text-nut underline underline-offset-2">
          Change
        </button>
      </div>
      <dl className="mt-2 space-y-1.5">{children}</dl>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="grid gap-1 font-sans text-sm sm:grid-cols-[160px_1fr]">
      <dt className="text-text-light">{k}</dt>
      <dd className="whitespace-pre-line text-ink">{v || "—"}</dd>
    </div>
  );
}

function Done({
  created,
  name,
  onAnother,
  measured,
  measureFailed,
  retrying,
  onRetry,
}: {
  created: Created;
  name: string;
  onAnother: () => void;
  /** Figures were typed on the form. */
  measured: boolean;
  /** Why they were not saved, if they were not. */
  measureFailed: string | null;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="card-surface p-6 md:p-8">
        <span className="calm-chip" data-tone="done">
          <Check className="mr-1.5 h-3.5 w-3.5" strokeWidth={2} aria-hidden />
          Client added
        </span>
        <h1 className="mt-3 font-display text-ink">{name}</h1>
        <dl className="mt-5 space-y-2 font-sans text-sm">
          <Row k="Order code" v={created.orderRef} />
          <Row k="Quotation" v={created.quoteRef} />
          <Row k="Invoice" v={created.invoiceNumber} />
          <Row k="Sign-in email" v={created.placeholder ? `${created.email} (placeholder, receives nothing)` : created.email} />
          <Row k="Production" v={created.productionUnlocked ? "Unlocked: the deposit is paid" : "Locked until the deposit is paid"} />
        </dl>
        {created.placeholder ? (
          <p className="mt-4 rounded-2xl bg-bg-surface p-3.5 font-sans text-sm leading-relaxed text-text-mid">
            When she gives you her real email, a Super Admin can change it on her file with “Change sign-in email”. Until then, use “Record
            progress” on the commission for approvals she gives in person.
          </p>
        ) : null}
        {measureFailed ? (
          <div role="alert" className="mt-4 rounded-2xl border border-error/40 bg-error/5 p-4 font-sans text-sm text-error">
            <p>Her file is made, but her measurements were not saved. {measureFailed}</p>
            <button type="button" disabled={retrying} onClick={onRetry} className={cn(calmBtnSecondary, "mt-3 min-h-[44px]")}>
              {retrying ? "Saving…" : "Try saving them again"}
            </button>
          </div>
        ) : null}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={`/admin/clients/${created.clientId}`}
            className="inline-flex min-h-[44px] items-center rounded-full bg-choc px-5 font-sans text-sm text-cream hover:opacity-90"
          >
            Open her file
          </Link>
          <Link
            href={`/admin/bespoke/${created.orderId}`}
            className="inline-flex min-h-[44px] items-center rounded-full border border-sand px-4 font-sans text-sm text-ink hover:border-nut"
          >
            Open the commission
          </Link>
          <Button variant="ghost" onClick={onAnother}>
            Add another client
          </Button>
        </div>
        {measured && !measureFailed ? (
          <p className="mt-4 font-sans text-13px text-text-mid">Her measurements are saved to this commission.</p>
        ) : !measured ? (
          <p className="mt-4 font-sans text-13px text-text-mid">
            Next:{" "}
            <Link href={`/admin/clients/${created.clientId}#measurements`} className="text-nut underline underline-offset-2">
              add her measurements
            </Link>{" "}
            on her file.
          </p>
        ) : null}
      </section>
    </div>
  );
}
