"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import type { SettingGroup, SettingType } from "@prisma/client";
import { AdminImageUrlField } from "@/components/admin/AdminImageUrlField";

type Row = {
  key: string;
  value: string;
  label: string;
  type: SettingType;
  isPublic: boolean;
  sortOrder: number;
};

async function patchGroup(group: SettingGroup, updates: { key: string; value: string }[]) {
  const res = await fetch(`/api/admin/settings/${group}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ updates }),
  });
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw new Error((j as { error?: string }).error ?? "Save failed");
  }
  return res.json() as Promise<{ paymentKeysChanged?: boolean }>;
}

export function AppearanceSettingsCard({
  rows,
  onSaved,
}: {
  rows: Row[];
  onSaved: () => void;
}) {
  const [local, setLocal] = useState<Row[]>(rows);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLocal(rows);
  }, [rows]);

  const updateVal = (key: string, value: string) => {
    setLocal((prev) => prev.map((r) => (r.key === key ? { ...r, value } : r)));
  };

  const save = async () => {
    setSaving(true);
    try {
      const updates = local.map((r) => ({ key: r.key, value: r.value }));
      await patchGroup("APPEARANCE", updates);
      toast.success("Appearance saved ✓");
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card-surface rounded-2xl p-5 sm:p-6">
      <h2 className="font-display text-2xl font-semibold leading-tight text-choc">Site images</h2>
      <p className="mt-2 font-sans text-xs text-text-mid">
        Replace static images across the site. Upload fills the URL automatically; you can still paste a CDN URL manually.
      </p>
      <div className="mt-6 space-y-6">
        {local.map((row) =>
          row.type === "IMAGE" ? (
            <AdminImageUrlField
              key={row.key}
              label={row.label}
              value={row.value}
              onChange={(v) => updateVal(row.key, v)}
              folder="prudent-gabriel/appearance"
            />
          ) : (
            <div key={row.key}>
              <label className="font-sans text-xs text-ink">{row.label}</label>
              <input
                type="text"
                className="mt-1.5 w-full rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-sans text-sm"
                value={row.value}
                onChange={(e) => updateVal(row.key, e.target.value)}
              />
            </div>
          ),
        )}
      </div>
      <button
        type="button"
        disabled={saving}
        onClick={() => void save()}
        className="mt-6 flex min-h-[40px] w-full items-center justify-center rounded-full bg-choc px-5 font-sans text-sm font-medium text-ivory transition-colors hover:bg-nut disabled:opacity-50 sm:ml-auto sm:w-auto"
      >
        {saving ? "Saving…" : "Save appearance"}
      </button>
    </div>
  );
}
