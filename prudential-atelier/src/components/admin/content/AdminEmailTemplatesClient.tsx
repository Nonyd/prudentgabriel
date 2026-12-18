"use client";

import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import type { EmailTemplateKey } from "@/lib/admin-email-catalog";
import type { StoredEmailTemplate } from "@/lib/admin-email-template-store";

type Props = {
  templates: Record<EmailTemplateKey, StoredEmailTemplate>;
  adminEmail: string;
};

const GROUPS = [
  { id: "client", label: "CLIENT EMAILS" },
  { id: "admin", label: "ADMIN EMAILS" },
  { id: "staff", label: "STAFF EMAILS" },
] as const;

const CLIENT_LANES = [
  { id: "rtw", label: "READY TO WEAR" },
  { id: "mto", label: "MADE TO ORDER" },
  { id: "consult", label: "CONSULTATION" },
  { id: "account", label: "ACCOUNT & LOYALTY" },
  { id: "marketing", label: "MARKETING" },
] as const;

export function AdminEmailTemplatesClient({ templates, adminEmail }: Props) {
  const keys = useMemo(
    () => Object.values(templates).sort((a, b) => a.label.localeCompare(b.label)),
    [templates],
  );

  const [selectedKey, setSelectedKey] = useState<EmailTemplateKey | null>(keys[0]?.key ?? null);
  const selected = selectedKey ? templates[selectedKey] : null;

  const [subject, setSubject] = useState(keys[0]?.subject ?? "");
  const [heading, setHeading] = useState(keys[0]?.heading ?? "");
  const [body1, setBody1] = useState(keys[0]?.body_1 ?? "");
  const [body2, setBody2] = useState(keys[0]?.body_2 ?? "");
  const [ctaLabel, setCtaLabel] = useState(keys[0]?.cta_label ?? "");
  const [ctaLink, setCtaLink] = useState(keys[0]?.cta_link ?? "");
  const [footerNote, setFooterNote] = useState(keys[0]?.footer_note ?? "");
  const [testTo, setTestTo] = useState(adminEmail);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  function loadTemplate(key: EmailTemplateKey) {
    const t = templates[key];
    if (!t) return;
    setSelectedKey(key);
    setSubject(t.subject);
    setHeading(t.heading);
    setBody1(t.body_1);
    setBody2(t.body_2);
    setCtaLabel(t.cta_label);
    setCtaLink(t.cta_link);
    setFooterNote(t.footer_note);
  }

  useEffect(() => {
    if (keys[0] && !selectedKey) loadTemplate(keys[0].key);
  }, [keys, selectedKey]);

  async function save() {
    if (!selectedKey) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/email-templates/${selectedKey}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject,
          heading,
          body_1: body1,
          body_2: body2,
          cta_label: ctaLabel,
          cta_link: ctaLink,
          footer_note: footerNote,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error((j as { error?: string }).error ?? "Save failed");
      toast.success("Template saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function sendTest() {
    if (!selectedKey || !testTo) return;
    setTesting(true);
    try {
      const res = await fetch(`/api/admin/email-templates/${selectedKey}/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: testTo }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error((j as { error?: string }).error ?? "Send failed");
      toast.success("Test email sent");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Send failed");
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <aside className="card-surface max-h-none space-y-6 rounded-2xl p-4 lg:sticky lg:top-24 lg:max-h-[calc(100vh-8rem)] lg:w-[280px] lg:shrink-0 lg:overflow-y-auto" aria-label="Templates">
        {GROUPS.map((group) => {
          const items = keys.filter((k) => k.group === group.id);
          if (!items.length) return null;
          if (group.id === "client") {
            return (
              <div key={group.id} className="space-y-5">
                {CLIENT_LANES.map((lane) => {
                  const laneItems = items.filter((k) => k.lane === lane.id);
                  if (!laneItems.length) return null;
                  return (
                    <div key={lane.id}>
                      <p className="px-3 font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">{lane.label}</p>
                      <ul className="mt-2 space-y-0.5">
                        {laneItems.map((item) => (
                          <li key={item.key}>
                            <button
                              type="button"
                              title={
                                item.lastEdited
                                  ? `Last edited ${new Date(item.lastEdited).toLocaleDateString("en-GB")}`
                                  : undefined
                              }
                              onClick={() => loadTemplate(item.key)}
                              aria-current={selectedKey === item.key ? "true" : undefined}
                              className={`flex min-h-[36px] w-full items-center rounded-full px-3 py-1.5 text-left font-sans text-sm transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold ${
                                selectedKey === item.key
                                  ? "bg-choc text-ivory"
                                  : "text-text-mid hover:bg-sand/30 hover:text-ink"
                              }`}
                            >
                              {item.label}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            );
          }
          return (
            <div key={group.id}>
              <p className="px-3 font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">{group.label}</p>
              <ul className="mt-2 space-y-0.5">
                {items.map((item) => (
                  <li key={item.key}>
                    <button
                      type="button"
                      title={
                        item.lastEdited
                          ? `Last edited ${new Date(item.lastEdited).toLocaleDateString("en-GB")}`
                          : undefined
                      }
                      onClick={() => loadTemplate(item.key)}
                      aria-current={selectedKey === item.key ? "true" : undefined}
                              className={`flex min-h-[36px] w-full items-center rounded-full px-3 py-1.5 text-left font-sans text-sm transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold ${
                        selectedKey === item.key
                          ? "bg-choc text-ivory"
                          : "text-text-mid hover:bg-sand/30 hover:text-ink"
                      }`}
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </aside>

      <div className="card-surface min-w-0 flex-1 rounded-2xl px-5 pt-5 sm:px-6">
        {selected ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sand/50 pb-4">
              <div>
                <h2 className="font-display text-2xl font-semibold leading-tight text-choc">{selected.label}</h2>
                <p className="mt-1 font-sans text-13px text-text-mid">
                  Copy saved here is what customers actually receive. Structured details (order lines, tracking,
                  bank details) stay in the layout.
                </p>
              </div>
              {selected.lastEdited ? (
                <p className="calm-chip" data-tone="neutral">
                  Last edited {new Date(selected.lastEdited).toLocaleDateString("en-GB")}
                </p>
              ) : null}
            </div>

            <div className="mt-6 space-y-4">
              <Field label="Subject line" value={subject} onChange={setSubject} />
              <p className="text-xs text-text-mid">
                Variables: {"{{firstName}} {{lastName}} {{email}} {{orderRef}} {{outfitName}} {{amount}} {{date}} {{link}} {{stageName}} {{collectionCode}} {{pickupName}} {{pickupAddress}} {{pickupHours}} {{size}} {{notes}}"}
              </p>
              <Field label="Heading" value={heading} onChange={setHeading} />
              <TextArea label="Body paragraph 1" value={body1} onChange={setBody1} />
              <TextArea label="Body paragraph 2 (optional)" value={body2} onChange={setBody2} />
              <Field label="CTA button label" value={ctaLabel} onChange={setCtaLabel} />
              <Field label="CTA button link" value={ctaLink} onChange={setCtaLink} />
              <TextArea label="Footer note (optional)" value={footerNote} onChange={setFooterNote} rows={2} />
            </div>

            <div className="mt-8 border-t border-sand/50 pt-6">
              <p className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">Send a test</p>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="block flex-1 font-sans text-sm text-text-mid">
                  To
                  <input
                    type="email"
                    value={testTo}
                    onChange={(e) => setTestTo(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-sand/70 bg-bg-card px-3 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
                  />
                </label>
                <button
                  type="button"
                  disabled={testing}
                  onClick={() => void sendTest()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-sand bg-bg-card px-5 font-sans text-sm text-ink transition-colors hover:border-lightbr disabled:opacity-50"
                >
                  {testing ? "Sending…" : "Send test"}
                </button>
              </div>
            </div>

            <div className="sticky bottom-0 z-[2] -mx-5 mt-6 flex items-center justify-end gap-3 rounded-b-2xl border-t border-sand/50 bg-bg-card px-5 py-3 sm:-mx-6 sm:px-6">
              <button
                type="button"
                disabled={saving}
                onClick={() => void save()}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-full bg-choc px-5 font-sans text-sm font-medium text-ivory transition-colors hover:bg-nut disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save template"}
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="block font-sans text-sm text-text-mid">
      {label}
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
      />
    </label>
  );
}

function TextArea({
  label,
  value,
  onChange,
  rows = 4,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
}) {
  return (
    <label className="block font-sans text-sm text-text-mid">
      {label}
      <textarea
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
      />
    </label>
  );
}
