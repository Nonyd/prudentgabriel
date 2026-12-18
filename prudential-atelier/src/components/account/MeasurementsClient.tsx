"use client";

import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Download, Ruler } from "lucide-react";
import type { Measurement } from "@prisma/client";
import {
  FieldError,
  FormErrorSummary,
  MeasureGuide,
} from "@/components/measurements/MeasureGuide";
import {
  PROFILE_MEASUREMENT_GUIDE,
  readableApiError,
} from "@/lib/measurement-guide";
import { profileMeasurementProblems } from "@/lib/measurements";

const FIELDS = PROFILE_MEASUREMENT_GUIDE;

function convert(
  val: number | null | undefined,
  unit: "inches" | "cm",
  displayUnit: "inches" | "cm",
) {
  if (val == null) return null;
  if (unit === displayUnit) return val;
  return displayUnit === "cm"
    ? Math.round(val * 2.54 * 10) / 10
    : Math.round((val / 2.54) * 10) / 10;
}

export function MeasurementsClient({
  initial,
}: {
  initial: Measurement | null;
}) {
  const [data, setData] = useState(initial);
  const [displayUnit, setDisplayUnit] = useState<"inches" | "cm">(
    (initial?.unit as "inches" | "cm") ?? "inches",
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});
  const [formUnit, setFormUnit] = useState<"inches" | "cm">("inches");
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const storedUnit = (data?.unit as "inches" | "cm") ?? "inches";

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen, saving]);

  function openModal() {
    const next: Record<string, string> = {};
    FIELDS.forEach(({ key }) => {
      const v = data?.[key];
      next[key] = v != null ? String(v) : "";
    });
    setForm(next);
    setFormUnit(storedUnit);
    setFieldErrors({});
    setFormError(null);
    setModalOpen(true);
  }

  function showProblems(errors: Record<string, string>, summary: string) {
    setFieldErrors(errors);
    setFormError(summary);
    const first = FIELDS.find((f) => errors[f.key]);
    if (first) document.getElementById(`m-${first.key}`)?.focus();
    else
      dialogRef.current?.scrollTo({
        top: dialogRef.current.scrollHeight,
        behavior: "smooth",
      });
  }

  async function save() {
    // Check here first so she sees the reason the server would give, next to the field.
    const problems = profileMeasurementProblems({ ...form, unit: formUnit });
    if (problems) {
      showProblems(
        problems.fieldErrors as Record<string, string>,
        problems.error,
      );
      return;
    }
    setFieldErrors({});
    setFormError(null);
    setSaving(true);
    try {
      const payload: Record<string, unknown> = { unit: formUnit };
      FIELDS.forEach(({ key }) => {
        const raw = form[key]?.trim().replace(",", ".");
        payload[key] = raw ? Number(raw) : null;
      });
      if (data?.notes) payload.notes = data.notes;

      let res: Response;
      try {
        res = await fetch("/api/account/measurements", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } catch {
        showProblems(
          {},
          "We could not reach the atelier — check your connection and try again.",
        );
        return;
      }
      const json = (await res.json().catch(() => null)) as {
        measurements?: Measurement;
        error?: unknown;
        fieldErrors?: Record<string, string>;
      } | null;
      if (!res.ok || !json?.measurements) {
        const fallback =
          res.status === 401
            ? "Your session has ended — please sign in again, then save."
            : `Your measurements could not be saved (error ${res.status}). Please try again.`;
        showProblems(
          json?.fieldErrors ?? {},
          res.status === 401 ? fallback : readableApiError(json, fallback),
        );
        return;
      }
      setData(json.measurements);
      setDisplayUnit(formUnit);
      setModalOpen(false);
      toast.success("Measurements updated");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="calm-account-title">Measurements</h1>
          <p className="calm-account-lede">
            {data
              ? `Last updated ${new Date(data.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. Tell us if your size changes.`
              : "Saved once, ready for every piece we make you."}
          </p>
        </div>
        <div
          className="flex items-center gap-1.5"
          role="group"
          aria-label="Show in"
        >
          {(["inches", "cm"] as const).map((u) => (
            <button
              key={u}
              type="button"
              aria-pressed={displayUnit === u}
              onClick={() => setDisplayUnit(u)}
              className="calm-account-chip"
            >
              {u === "inches" ? "Inches" : "cm"}
            </button>
          ))}
        </div>
      </div>

      {!data ? (
        <div className="calm-account-card flex flex-col items-center px-6 py-14 text-center">
          <Ruler className="h-9 w-9 text-sand" strokeWidth={1.25} aria-hidden />
          <p className="mt-4 font-display text-2xl text-choc dark:text-cream">No measurements yet</p>
          <p className="mt-1 max-w-sm font-sans text-sm text-text-mid">
            Save your measurements securely for faster atelier commissions.
          </p>
          <button type="button" onClick={openModal} className="calm-account-btn mt-6">
            Add your measurements
          </button>
        </div>
      ) : (
        <>
          <section className="calm-account-card flex flex-col gap-4 px-5 py-5 sm:px-6">
            <h2 className="calm-account-h2">Your figures</h2>
            <dl className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-3">
              {FIELDS.map(({ key, label }) => {
                const val = convert(
                  data[key] as number | null,
                  storedUnit,
                  displayUnit,
                );
                return (
                  <div key={key}>
                    <dt className="font-sans text-[13px] text-text-mid">{label}</dt>
                    <dd
                      className={`mt-0.5 font-display text-[26px] leading-tight ${val == null ? "text-text-light" : "text-choc dark:text-cream"}`}
                    >
                      {val ?? "—"}
                      {val != null ? (
                        <span className="ml-1 font-sans text-[13px] text-text-mid">
                          {displayUnit === "cm" ? "cm" : "in"}
                        </span>
                      ) : null}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
          {data.notes ? (
            <section className="calm-account-card flex flex-col gap-3 px-5 py-5 sm:px-6">
              <h2 className="calm-account-h2">Fit notes</h2>
              <p className="font-sans text-[15px] leading-relaxed text-text-dark">{data.notes}</p>
            </section>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={openModal} className="calm-account-btn">
              Update measurements
            </button>
            <a href="/api/account/measurements/pdf" className="calm-account-btn-ghost">
              <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden />
              Download measurements
            </a>
          </div>
        </>
      )}

      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setModalOpen(false);
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="measurements-dialog-title"
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-[18px] border border-sand/60 bg-bg-page p-5 text-text-dark shadow-2xl sm:max-h-[90vh] sm:rounded-[18px] sm:p-7"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2
                id="measurements-dialog-title"
                className="calm-account-h2 text-[26px] sm:text-[30px]"
              >
                Update measurements
              </h2>
              <div
                className="flex shrink-0 gap-2"
                role="radiogroup"
                aria-label="Unit"
              >
                {(["inches", "cm"] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    role="radio"
                    aria-checked={formUnit === u}
                    onClick={() => {
                      setFormUnit(u);
                      setFieldErrors({});
                      setFormError(null);
                    }}
                    className={`min-h-9 rounded-full px-3.5 font-sans text-xs ${formUnit === u ? "bg-choc text-ivory dark:bg-cream dark:text-[#2a1a0e]" : "border border-sand text-text-mid"}`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>
            <p className="mt-2 font-body text-sm leading-6 text-text-mid">
              Every figure in {formUnit === "cm" ? "centimetres" : "inches"}.
              Leave a field empty if you are not sure — the atelier will take it
              at your fitting.
            </p>

            <MeasureGuide className="mt-4" defaultOpen={!data} />

            <div className="mt-5 grid gap-x-4 gap-y-4 sm:grid-cols-2">
              {FIELDS.map(({ key, label, how }) => {
                const err = fieldErrors[key];
                const hintId = `m-${key}-hint`;
                const errId = `m-${key}-error`;
                return (
                  <div key={key}>
                    <label
                      htmlFor={`m-${key}`}
                      className="font-sans text-xs font-medium tracking-wide text-text-dark"
                    >
                      {label}{" "}
                      <span className="font-normal text-text-light">
                        ({formUnit === "cm" ? "cm" : "in"})
                      </span>
                    </label>
                    <input
                      id={`m-${key}`}
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={form[key] ?? ""}
                      aria-invalid={err ? true : undefined}
                      aria-describedby={err ? `${errId} ${hintId}` : hintId}
                      onChange={(e) => {
                        const value = e.target.value;
                        setForm((f) => ({ ...f, [key]: value }));
                        if (err) {
                          setFieldErrors((prev) => {
                            const next = { ...prev };
                            delete next[key];
                            return next;
                          });
                        }
                      }}
                      className={`mt-1 w-full rounded-xl border bg-input-bg px-3.5 py-2.5 font-sans text-base text-text-dark outline-none transition-colors placeholder:text-text-light focus:border-choc ${err ? "border-error" : "border-input-border"}`}
                    />
                    <FieldError id={errId} message={err} />
                    <span
                      id={hintId}
                      className="mt-1 block font-body text-[12px] leading-5 text-text-mid"
                    >
                      {how}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Pinned to the bottom with Save, so the reason is in view wherever she has scrolled. */}
            <div className="sticky -bottom-5 -mx-5 -mb-5 mt-6 border-t border-sand/50 bg-bg-page px-5 py-4 sm:-bottom-7 sm:-mx-7 sm:-mb-7 sm:px-7">
              <FormErrorSummary message={formError} className="mb-3" />
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="calm-account-btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void save()}
                  disabled={saving}
                  aria-busy={saving}
                  className="calm-account-btn"
                >
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
