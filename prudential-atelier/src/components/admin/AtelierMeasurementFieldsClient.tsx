"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { ArrowDown, ArrowUp } from "lucide-react";
import {
  CalmPageHeader,
  calmBtnPrimary,
  calmBtnSecondary,
  calmCard,
  calmInput,
  calmLabel,
} from "@/components/admin/calm/CalmKit";
import {
  isStandardMeasurementColumn,
  STANDARD_MEASUREMENT_LABELS,
  type AtelierMeasurementField,
} from "@/lib/atelier/measurement-fields-shared";

type Row = { key?: string; label: string; help: string; text: boolean; retired: boolean };

function toRows(fields: AtelierMeasurementField[]): Row[] {
  return fields.map((f) => ({
    key: f.key,
    label: f.label,
    help: f.help ?? "",
    text: f.type === "text",
    retired: f.retired === true,
  }));
}

/**
 * Atelier → Measurement fields: the house measurement sheet, in the order it is
 * taken. Some entries are standard measurements every set has (bust, waist …)
 * under the house's name for them; the rest the house adds. It appears on every
 * commission's and client's measurement form. A field in use is retired, never
 * deleted, so values already taken keep their name.
 */
export function AtelierMeasurementFieldsClient() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void fetch("/api/atelier/measurement-fields")
      .then((r) => r.json())
      .then((j: { fields?: AtelierMeasurementField[] }) => setRows(toRows(j.fields ?? [])))
      .catch(() => setRows([]));
  }, []);

  function update(i: number, patch: Partial<Row>) {
    setRows((rs) => (rs ? rs.map((r, n) => (n === i ? { ...r, ...patch } : r)) : rs));
  }

  function move(i: number, by: -1 | 1) {
    setRows((rs) => {
      if (!rs) return rs;
      const j = i + by;
      if (j < 0 || j >= rs.length) return rs;
      const next = [...rs];
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });
  }

  async function save() {
    if (!rows) return;
    if (rows.some((r) => !r.label.trim())) {
      toast.error("Every field needs a name");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/atelier/measurement-fields", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fields: rows.map((r) => ({
            key: r.key,
            label: r.label.trim(),
            help: r.help.trim() || undefined,
            type: r.text && !(r.key && isStandardMeasurementColumn(r.key)) ? "text" : undefined,
            retired: r.retired || undefined,
          })),
        }),
      });
      const j = (await res.json().catch(() => ({}))) as { fields?: AtelierMeasurementField[]; error?: string };
      if (!res.ok) {
        toast.error(j.error ?? "Could not save");
        return;
      }
      setRows(toRows(j.fields ?? []));
      toast.success("Measurement fields saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/bespoke", label: "Pipeline" }}
        title="Measurement fields"
        sub="Which measurements the team takes, and in what order."
        actions={
          <>
            <button
              type="button"
              className={calmBtnSecondary}
              disabled={!rows}
              onClick={() => setRows((rs) => [...(rs ?? []), { label: "", help: "", text: false, retired: false }])}
            >
              Add field
            </button>
            <button
              type="button"
              className={calmBtnPrimary}
              disabled={!rows || saving}
              aria-busy={saving || undefined}
              onClick={() => void save()}
            >
              {saving ? "Saving…" : "Save fields"}
            </button>
          </>
        }
      >
        <p className="mt-2 max-w-2xl font-sans text-13px text-text-light">
          The sheet appears on every commission&apos;s measurement form and on the client&apos;s saved measurements, in
          the same unit as the rest of the set. Fields marked <em>standard</em> are measurements every client set
          already has, so figures taken before keep showing under the name you give them here.
        </p>
      </CalmPageHeader>

      <section className={`${calmCard} space-y-4 p-5 sm:p-6`}>
        <div className="flex items-center justify-between gap-3">
          <h2 className={calmLabel}>The sheet, in the order it is taken</h2>
          {rows ? (
            <span className="font-sans text-xs text-text-light">
              {rows.filter((r) => !r.retired).length} in use
            </span>
          ) : null}
        </div>

        {!rows ? (
          <p className="font-sans text-sm text-text-mid">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="font-sans text-sm text-text-mid">None yet. Add one, such as Bicep, Wrist or Back length.</p>
        ) : (
          <ul className="space-y-3">
            {rows.map((r, i) => (
              <li
                key={r.key ?? `new-${i}`}
                className={`calm-catalogue-row rounded-2xl border border-sand/70 p-3 sm:p-4 ${r.retired ? "opacity-60" : ""}`}
              >
                <div className="grid gap-2 sm:grid-cols-[auto_1fr_1.4fr_auto]">
                  <span
                    className="calm-catalogue-step-no mt-6 hidden h-8 w-8 items-center justify-center rounded-full bg-sand/40 font-sans text-xs font-medium tabular-nums text-ink sm:inline-flex"
                    aria-hidden
                  >
                    {i + 1}
                  </span>
                  <label className="block">
                    <span className="mb-1 block font-sans text-xs text-text-mid">Name</span>
                    <input
                      value={r.label}
                      maxLength={60}
                      onChange={(e) => update(i, { label: e.target.value })}
                      placeholder="e.g. Bicep"
                      className={calmInput}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-sans text-xs text-text-mid">How to take it (optional)</span>
                    <input
                      value={r.help}
                      maxLength={200}
                      onChange={(e) => update(i, { help: e.target.value })}
                      placeholder="e.g. Around the fullest part of the upper arm"
                      className={calmInput}
                    />
                  </label>
                  <div className="flex items-end gap-1">
                    <button
                      type="button"
                      aria-label={`Move ${r.label || "field"} up`}
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-sand text-text-mid transition-colors hover:border-nut hover:text-ink disabled:opacity-30"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${r.label || "field"} down`}
                      disabled={i === rows.length - 1}
                      onClick={() => move(i, 1)}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-sand text-text-mid transition-colors hover:border-nut hover:text-ink disabled:opacity-30"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  {r.key && isStandardMeasurementColumn(r.key) ? (
                    <span className="calm-tag">
                      Standard · {STANDARD_MEASUREMENT_LABELS[r.key]}
                    </span>
                  ) : (
                    <label className="flex items-center gap-2 font-sans text-xs text-text-mid">
                      <input type="checkbox" checked={r.text} onChange={(e) => update(i, { text: e.target.checked })} />
                      A size or word, not a length (e.g. cup size 34C)
                    </label>
                  )}
                  {r.key ? (
                    <label className="flex items-center gap-2 font-sans text-xs text-text-mid">
                      <input type="checkbox" checked={r.retired} onChange={(e) => update(i, { retired: e.target.checked })} />
                      Retired: no longer asked for (values already taken still show)
                    </label>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRows((rs) => (rs ? rs.filter((_, n) => n !== i) : rs))}
                      className="rounded-full font-sans text-xs text-wine hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="flex justify-end border-t border-sand pt-4">
          <button
            type="button"
            className={calmBtnPrimary}
            disabled={!rows || saving}
            aria-busy={saving || undefined}
            onClick={() => void save()}
          >
            {saving ? "Saving…" : "Save fields"}
          </button>
        </div>
      </section>
    </div>
  );
}
