"use client";

import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { calmBtnPrimary, calmBtnSecondary, calmInput, CalmPageHeader } from "@/components/admin/calm/CalmKit";
import type { EmailTemplateFields } from "@/lib/admin-email-catalog";
import type { StoredEmailTemplate } from "@/lib/admin-email-template-store";
import { cn, formatDate } from "@/lib/utils";

const FIELD_KEYS = ["subject", "heading", "body_1", "body_2", "cta_label", "cta_link", "footer_note"] as const;

/** Every variable a sender may fill in; a template only gets the ones its email knows. */
const VARIABLES = [
  "firstName", "lastName", "email", "orderRef", "outfitName", "amount", "date", "link", "stageName",
  "collectionCode", "pickupName", "pickupAddress", "pickupHours", "size", "notes",
];

function fieldsOf(t: EmailTemplateFields): EmailTemplateFields {
  return Object.fromEntries(FIELD_KEYS.map((k) => [k, t[k] ?? ""])) as EmailTemplateFields;
}

const same = (a: EmailTemplateFields, b: EmailTemplateFields) => FIELD_KEYS.every((k) => a[k] === b[k]);

export function EmailTemplateEditorClient({
  template,
  when,
  adminEmail,
}: {
  template: StoredEmailTemplate;
  /** null: no automatic email uses it. */
  when: string | null;
  adminEmail: string;
}) {
  const [saved, setSaved] = useState<EmailTemplateFields>(() => fieldsOf(template));
  const [fields, setFields] = useState<EmailTemplateFields>(saved);
  const [lastEdited, setLastEdited] = useState(template.lastEdited);
  const [testTo, setTestTo] = useState(adminEmail);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null);
  const [previewError, setPreviewError] = useState(false);
  const dirty = !same(fields, saved);

  const set = (key: keyof EmailTemplateFields) => (value: string) => setFields((f) => ({ ...f, [key]: value }));

  // The preview is drawn by the same code as the test email, a moment after she stops typing.
  const firstDraw = useRef(true);
  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(
      () => {
        firstDraw.current = false;
        fetch(`/api/admin/email-templates/${template.key}/preview`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(fields),
          signal: ctrl.signal,
        })
          .then(async (res) => {
            if (!res.ok) throw new Error("preview");
            setPreview((await res.json()) as { subject: string; html: string });
            setPreviewError(false);
          })
          .catch(() => {
            if (!ctrl.signal.aborted) setPreviewError(true);
          });
      },
      firstDraw.current ? 0 : 450,
    );
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [fields, template.key]);

  // Leaving with words not saved asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save() {
    const sent = fields;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/email-templates/${template.key}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sent),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string; template?: StoredEmailTemplate };
      if (!res.ok) throw new Error(j.error ?? "Save failed");
      setSaved(sent);
      if (j.template) setLastEdited(j.template.lastEdited);
      toast.success("Template saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function sendTest() {
    if (!testTo) {
      toast.error("Add an address for the test first");
      return;
    }
    setTesting(true);
    try {
      const res = await fetch(`/api/admin/email-templates/${template.key}/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: testTo }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error ?? "Send failed");
      toast.success(`Test email sent to ${testTo}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Send failed");
    } finally {
      setTesting(false);
    }
  }

  return (
    <div
      className="space-y-6"
      onClickCapture={(e) => {
        const link = (e.target as HTMLElement).closest("a");
        if (link && dirty && !window.confirm("Leave without saving your changes?")) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <CalmPageHeader
        back={{ href: "/admin/content/email-templates", label: "Email templates" }}
        title={template.label}
        sub="Words in {{double curly brackets}} fill in for each person."
        tags={
          <>
            <span className="calm-chip" data-tone={when ? "done" : "neutral"}>
              {when ? `Sent when: ${when}` : "Nothing sends this by itself"}
            </span>
            {lastEdited ? (
              <span className="calm-chip" data-tone="neutral" suppressHydrationWarning>
                Last edited {formatDate(lastEdited, "d MMM yyyy")}
              </span>
            ) : null}
            {dirty ? (
              <span className="calm-chip" data-tone="needs" role="status">
                Not saved yet
              </span>
            ) : null}
          </>
        }
        actions={
          <>
            <button type="button" disabled={testing} onClick={() => void sendTest()} className={cn(calmBtnSecondary, "min-h-[44px]")}>
              {testing ? "Sending…" : "Send me a test"}
            </button>
            <button type="button" disabled={saving} onClick={() => void save()} className={cn(calmBtnPrimary, "min-h-[44px]")}>
              {saving ? "Saving…" : "Save"}
            </button>
          </>
        }
      />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
        <div className="min-w-0 space-y-5">
          <section className="card-surface rounded-2xl p-5 sm:p-6">
            <h2 className="font-display text-2xl font-semibold leading-tight text-ink">Email</h2>
            <p className="mt-1 font-sans text-13px text-text-mid">
              These words are what people receive. Order lines, tracking and bank details are added by the layout.
            </p>
            <div className="mt-5 space-y-4">
              <Field label="Subject line" value={fields.subject} onChange={set("subject")} />
              <Field label="Heading" value={fields.heading} onChange={set("heading")} />
              <Field label="First part of the message" value={fields.body_1} onChange={set("body_1")} rows={7} />
              <Field label="Second part (optional)" value={fields.body_2} onChange={set("body_2")} rows={4} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Button words" value={fields.cta_label} onChange={set("cta_label")} />
                <Field label="Button link" value={fields.cta_link} onChange={set("cta_link")} />
              </div>
              <Field label="Small note at the end (optional)" value={fields.footer_note} onChange={set("footer_note")} rows={2} />
            </div>
          </section>

          <section className="card-surface rounded-2xl p-5 sm:p-6">
            <h2 className="font-display text-2xl font-semibold leading-tight text-ink">Words that fill in</h2>
            <p className="mt-1 font-sans text-13px text-text-mid">
              Copy one into the email. Each email only knows some of them, so send a test first.
            </p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {VARIABLES.map((v) => (
                <li key={v} className="calm-mail-var font-mono text-xs text-ink">{`{{${v}}}`}</li>
              ))}
            </ul>
          </section>

          <section className="card-surface rounded-2xl p-5 sm:p-6">
            <h2 className="font-display text-2xl font-semibold leading-tight text-ink">Send a test</h2>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <label className="block min-w-[220px] flex-1 font-sans text-sm text-text-mid">
                To
                <input type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} className={cn(calmInput, "mt-1 min-h-[44px]")} />
              </label>
              <button type="button" disabled={testing} onClick={() => void sendTest()} className={cn(calmBtnSecondary, "min-h-[44px]")}>
                {testing ? "Sending…" : "Send test"}
              </button>
            </div>
            <p className="mt-2 font-sans text-13px text-text-mid">
              {dirty ? "You have changes not saved yet. The test uses the last saved words." : "The test uses example details, not a real client."}
            </p>
          </section>
        </div>

        <section className="card-surface min-w-0 rounded-2xl p-5 sm:p-6 xl:sticky xl:top-4" aria-label="Preview">
          <h2 className="font-display text-2xl font-semibold leading-tight text-ink">Preview</h2>
          <p className="mt-1 font-sans text-13px text-text-mid">As it looks now, with example details.</p>
          {preview ? (
            <>
              <p className="mt-4 break-words font-sans text-sm text-ink">
                <span className="text-text-mid">Subject: </span>
                {preview.subject}
              </p>
              <iframe title="Email preview" sandbox="" srcDoc={preview.html} className="calm-mail-frame mt-3" />
            </>
          ) : previewError ? null : (
            <p className="mt-4 font-sans text-sm text-text-mid">Drawing the preview…</p>
          )}
          {previewError ? (
            <p role="alert" className="mt-3 font-sans text-sm text-error">
              The preview could not be drawn. Your words are still here.
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, rows }: { label: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <label className="block font-sans text-sm text-text-mid">
      {label}
      {rows ? (
        <textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} className={cn(calmInput, "mt-1 leading-relaxed")} />
      ) : (
        <input value={value} onChange={(e) => onChange(e.target.value)} className={cn(calmInput, "mt-1 min-h-[44px]")} />
      )}
    </label>
  );
}
