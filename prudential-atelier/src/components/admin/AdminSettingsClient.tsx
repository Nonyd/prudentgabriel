"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import * as Accordion from "@radix-ui/react-accordion";
import toast from "react-hot-toast";
import type { SettingGroup, SettingType } from "@prisma/client";
import { AppearanceSettingsCard } from "@/components/admin/settings/AppearanceSettingsCard";
import { MediaLibraryTab } from "@/components/admin/settings/MediaLibraryTab";
import { LoyaltySettingsClient } from "@/components/admin/settings/LoyaltySettingsClient";

type Row = {
  key: string;
  value: string;
  label: string;
  type: SettingType;
  isPublic: boolean;
  sortOrder: number;
};

const PASSWORD_MASK = "••••••••";

/** Direction A field: rounded, hairline, gold focus ring. */
export const CALM_INPUT =
  "h-10 w-full rounded-xl border border-sand/70 bg-bg-card px-3 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40";

const TABS: { id: string; label: string; groups: SettingGroup[] }[] = [
  { id: "store", label: "Store", groups: ["STORE"] },
  { id: "payments", label: "Payments", groups: ["PAYMENTS"] },
  { id: "email", label: "Email & SMS", groups: ["EMAIL", "SMS"] },
  { id: "appearance", label: "Appearance", groups: ["APPEARANCE"] },
  { id: "social", label: "Social", groups: ["SOCIAL"] },
  { id: "loyalty", label: "Prudent Points", groups: ["LOYALTY"] },
  { id: "notifications", label: "Notifications", groups: ["NOTIFICATIONS"] },
  { id: "seo", label: "SEO", groups: ["SEO"] },
  { id: "media", label: "Media", groups: [] },
];

export async function patchGroup(group: SettingGroup, updates: { key: string; value: string }[]) {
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

export function FieldInput({
  row,
  onChange,
  id,
}: {
  row: Row;
  onChange: (v: string) => void;
  id?: string;
}) {
  const [show, setShow] = useState(false);
  const isPassword = row.type === "PASSWORD";
  const isBool = row.type === "BOOLEAN";
  const isNum = row.type === "NUMBER";
  const isArea = row.type === "TEXTAREA" || row.type === "JSON";
  const isImage = row.type === "IMAGE";

  if (isBool) {
    return (
      <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 font-sans text-sm text-ink">
        <input
          id={id}
          type="checkbox"
          checked={row.value === "true"}
          onChange={(e) => onChange(e.target.checked ? "true" : "false")}
          className="h-4 w-4 accent-[#442913]"
        />
        Enable
      </label>
    );
  }

  if (isPassword) {
    return (
      <div className="flex gap-2">
        <input
          id={id}
          type={show ? "text" : "password"}
          className={`min-w-0 flex-1 ${CALM_INPUT}`}
          value={row.value === PASSWORD_MASK ? "" : row.value}
          placeholder={row.value === PASSWORD_MASK ? "•••••••• (unchanged)" : ""}
          onChange={(e) => onChange(e.target.value)}
        />
        <button type="button" className="min-h-[40px] rounded-full px-3 font-sans text-xs text-text-mid underline-offset-2 hover:text-ink hover:underline" onClick={() => setShow((s) => !s)}>
          {show ? "Hide" : "Show"}
        </button>
      </div>
    );
  }

  if (isArea) {
    return (
      <textarea
        id={id}
        className="min-h-[88px] w-full rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
        value={row.value}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  if (row.key === "store_currency_default" || row.key === "sms_provider" || row.key === "email_provider" || row.key === "monnify_environment") {
    const opts =
      row.key === "store_currency_default"
        ? ["NGN", "USD", "GBP"]
        : row.key === "monnify_environment"
          ? ["sandbox", "production"]
          : row.key === "email_provider"
            ? ["resend", "brevo", "smtp"]
            : ["termii", "twilio", "africastalking"];
    return (
      <select
        id={id}
        className={CALM_INPUT}
        value={row.value}
        onChange={(e) => onChange(e.target.value)}
      >
        {opts.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    );
  }

  if (isNum) {
    return (
      <input
        id={id}
        type="number"
        className={CALM_INPUT}
        value={row.value}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  return (
    <input
      id={id}
      type="text"
      className={CALM_INPUT}
      value={row.value}
      placeholder={isImage ? "Image URL (Cloudinary or CDN)" : undefined}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function SettingsGroupCard({
  title,
  group,
  rows,
  onSaved,
}: {
  title: string;
  group: SettingGroup;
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
      const res = await patchGroup(group, updates);
      toast.success(`${title} saved ✓`);
      if (res.paymentKeysChanged) toast("Payment keys updated — restart if you rely on env vars.", { icon: "ℹ️" });
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const dirty = useMemo(
    () => local.some((r, i) => r.value !== rows[i]?.value || r.key !== rows[i]?.key),
    [local, rows],
  );

  return (
    <section className="card-surface rounded-2xl px-5 pt-5 sm:px-6">
      <h2 className="font-display text-2xl font-semibold leading-tight text-choc">{title}</h2>
      <div className="mt-2">
        {local.map((row) => {
          const id = `setting-${group}-${row.key}`;
          const wide = row.type === "TEXTAREA" || row.type === "JSON";
          return (
            <div
              key={row.key}
              className={`flex flex-col gap-2 border-t border-sand/50 py-4 first:border-t-0 ${
                wide ? "" : "sm:flex-row sm:items-center sm:justify-between sm:gap-6"
              }`}
            >
              <label htmlFor={id} className="min-w-0 flex-1 font-sans text-15px text-ink">
                {row.label}
              </label>
              <div className={wide ? "w-full" : "w-full sm:w-[320px] sm:shrink-0"}>
                <FieldInput id={id} row={row} onChange={(v) => updateVal(row.key, v)} />
              </div>
            </div>
          );
        })}
      </div>
      <div
        className={`sticky bottom-0 z-[2] -mx-5 mt-2 flex items-center justify-between gap-3 rounded-b-2xl border-t px-5 py-3 transition-colors duration-200 sm:-mx-6 sm:px-6 ${
          dirty ? "border-gold/40 bg-[#fffaf0] dark:bg-bg-card" : "border-sand/50 bg-bg-card"
        }`}
      >
        <p className="font-sans text-13px text-text-mid" aria-live="polite">
          {dirty ? "You have changes that are not saved yet" : "All saved"}
        </p>
        <button
          type="button"
          disabled={saving}
          onClick={() => void save()}
          className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-choc px-5 font-sans text-sm font-medium text-ivory transition-colors hover:bg-nut focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:opacity-50"
        >
          {saving ? "Saving…" : `Save ${title.toLowerCase()}`}
        </button>
      </div>
    </section>
  );
}

export function AdminSettingsClient() {
  const [tab, setTab] = useState("store");
  const [settings, setSettings] = useState<Partial<Record<SettingGroup, Row[]>> | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/settings");
    if (!res.ok) return;
    const j = (await res.json()) as { settings: Partial<Record<SettingGroup, Row[]>> };
    setSettings(j.settings);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const rowsFor = useCallback(
    (g: SettingGroup) => settings?.[g] ?? [],
    [settings],
  );

  const paymentsTest = async (gateway: "paystack" | "flutterwave" | "stripe" | "monnify" | "rollapay") => {
    const res = await fetch("/api/admin/settings/test-payment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gateway }),
    });
    const j = await res.json().catch(() => ({}));
    if ((j as { ok?: boolean }).ok) toast.success((j as { message?: string }).message ?? "OK");
    else toast.error((j as { message?: string }).message ?? "Failed");
  };

  const tabContent = useMemo(() => {
    if (!settings) return <p className="p-6 text-sm text-text-mid">Loading…</p>;

    if (tab === "media") return <MediaLibraryTab />;

    if (tab === "loyalty") {
      return <LoyaltySettingsClient />;
    }

    if (tab === "appearance") {
      return <AppearanceSettingsCard rows={rowsFor("APPEARANCE")} onSaved={load} />;
    }

    if (tab === "email") {
      const emailConfig = rowsFor("EMAIL").filter((r) => !r.key.startsWith("email_tpl_"));
      return (
        <div className="space-y-6">
          <SettingsGroupCard title="Email" group="EMAIL" rows={emailConfig} onSaved={load} />
          <SettingsGroupCard title="SMS" group="SMS" rows={rowsFor("SMS")} onSaved={load} />
          <div className="card-surface rounded-2xl p-5 sm:p-6">
            <p className="font-sans text-11px font-medium uppercase tracking-[0.14em] text-text-mid">
              Email templates
            </p>
            <p className="mt-2 text-sm text-ink">
              Customer RTW, made-to-order, consultation, and account mail is edited in Content → Email templates.
              Changes there are what actually goes out.
            </p>
            <Link
              href="/admin/content/email-templates"
              className="mt-3 inline-block text-sm text-choc underline underline-offset-2"
            >
              Open email templates
            </Link>
          </div>
          <div className="card-surface rounded-2xl p-5 sm:p-6">
            <button
              type="button"
              className="text-sm text-choc underline underline-offset-2"
              onClick={async () => {
                const res = await fetch("/api/admin/emails/test", { method: "POST" });
                const j = await res.json().catch(() => ({}));
                if (res.ok) toast.success((j as { message?: string }).message ?? "Sent");
                else toast.error((j as { error?: string }).error ?? "Failed");
              }}
            >
              Send test email
            </button>
          </div>
        </div>
      );
    }

    if (tab === "payments") {
      return (
        <div className="space-y-4">
          <div className="rounded-sm border border-warning/40 bg-warning-soft px-4 py-3 font-sans text-xs text-warning">
            Payment keys are encrypted in the database and never sent in full to the browser. Changes apply to API routes that
            read from settings.
          </div>
          <Accordion.Root type="multiple" className="space-y-2">
            {(["paystack", "flutterwave", "stripe", "monnify", "rollapay"] as const).map((gw) => (
              <Accordion.Item key={gw} value={gw} className="rounded-sm border border-sand bg-canvas">
                <Accordion.Header>
                  <Accordion.Trigger className="flex w-full items-center justify-between px-4 py-3 font-sans text-sm font-medium capitalize">
                    {gw}
                  </Accordion.Trigger>
                </Accordion.Header>
                <Accordion.Content className="border-t border-sand px-4 pb-4 pt-2">
                  <button
                    type="button"
                    className="mb-3 text-xs text-choc underline underline-offset-2"
                    onClick={() => void paymentsTest(gw)}
                  >
                    Test connection
                  </button>
                </Accordion.Content>
              </Accordion.Item>
            ))}
          </Accordion.Root>
          <SettingsGroupCard title="Payment keys" group="PAYMENTS" rows={rowsFor("PAYMENTS")} onSaved={load} />
        </div>
      );
    }

    const def = TABS.find((t) => t.id === tab);
    if (!def || !def.groups.length) return null;

    return (
      <div className="space-y-6">
        {def.groups.map((g) => (
          <SettingsGroupCard key={g} title={g} group={g} rows={rowsFor(g)} onSaved={load} />
        ))}
      </div>
    );
  }, [tab, settings, rowsFor, load]);

  return (
    <div className="flex flex-col gap-6 lg:flex-row">
      <Tabs.Root value={tab} onValueChange={setTab} className="flex w-full flex-col gap-6 lg:flex-row">
        <Tabs.List className="flex shrink-0 flex-row flex-wrap gap-1 border-b border-sand pb-2 lg:w-48 lg:flex-col lg:border-b-0 lg:border-r lg:pr-4 lg:pb-0">
          {TABS.map((t) => (
            <Tabs.Trigger
              key={t.id}
              value={t.id}
              className="px-3 py-2 text-left font-sans text-11px font-medium uppercase tracking-[0.1em] text-text-mid data-[state=active]:bg-bg-page data-[state=active]:text-ink lg:w-full"
            >
              {t.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <div className="min-w-0 flex-1">{tabContent}</div>
      </Tabs.Root>
    </div>
  );
}
