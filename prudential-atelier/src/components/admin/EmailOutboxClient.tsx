"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import toast from "react-hot-toast";

type EmailRow = {
  id: string;
  to: string;
  subject: string;
  template: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  provider: string | null;
  sentAt: string | null;
  createdAt: string;
  nextAttemptAt: string | null;
};

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusTone(status: string): "done" | "needs" | "wine" | "neutral" {
  if (status === "SENT") return "done";
  if (status === "DEAD") return "wine";
  if (status === "FAILED" || status === "SENDING" || status === "QUEUED") return "needs";
  return "neutral";
}

/** Resend's webhook writes these prefixes when a sent message later fails to arrive. */
function statusLabel(row: EmailRow): string {
  if (row.status !== "DEAD" || !row.lastError) return row.status;
  if (row.lastError.startsWith("Bounced")) return "BOUNCED";
  if (row.lastError.startsWith("Suppressed")) return "SUPPRESSED";
  return row.status;
}

export function EmailOutboxClient() {
  const searchParams = useSearchParams();
  const relatedId = searchParams.get("relatedId")?.trim() ?? "";
  const [items, setItems] = useState<EmailRow[]>([]);
  const [deadCount, setDeadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const [template, setTemplate] = useState("");
  const [to, setTo] = useState("");
  const [preview, setPreview] = useState<{ html: string; subject: string } | null>(null);
  const [resendFor, setResendFor] = useState<EmailRow | null>(null);
  const [resendTo, setResendTo] = useState("");
  const [resending, setResending] = useState(false);

  const load = useCallback(async () => {
    const q = new URLSearchParams();
    if (status) q.set("status", status);
    if (template) q.set("template", template);
    if (to) q.set("to", to);
    if (relatedId) q.set("relatedId", relatedId);
    const res = await fetch(`/api/admin/system/emails?${q.toString()}`);
    if (!res.ok) {
      toast.error("Could not load emails");
      setLoading(false);
      return;
    }
    const j = (await res.json()) as { items: EmailRow[]; deadCount: number };
    setItems(j.items);
    setDeadCount(j.deadCount);
    setLoading(false);
  }, [status, template, to, relatedId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openPreview(id: string) {
    const res = await fetch(`/api/admin/system/emails/${id}`);
    if (!res.ok) {
      toast.error("Could not load preview");
      return;
    }
    const j = (await res.json()) as { item: { html: string; subject: string } };
    setPreview({ html: j.item.html, subject: j.item.subject });
  }

  function openResend(row: EmailRow) {
    setResendFor(row);
    setResendTo(row.to);
  }

  async function resend() {
    if (!resendFor) return;
    const to = resendTo.trim();
    setResending(true);
    try {
      const res = await fetch(`/api/admin/system/emails/${resendFor.id}/resend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(to && to !== resendFor.to ? { to } : {}),
      });
      const j = (await res.json()) as { error?: string; to?: string };
      if (!res.ok) {
        toast.error(j.error ?? "Resend failed");
        return;
      }
      toast.success(`Queued a new message to ${j.to ?? to}`);
      setResendFor(null);
      await load();
    } finally {
      setResending(false);
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <p className="flex min-h-[40px] items-center gap-2 font-sans text-sm text-ink">
          Need a person
          <span className="calm-chip" data-tone={deadCount ? "wine" : "done"}>
            {deadCount}
          </span>
        </p>
        <label className="flex flex-col gap-1 font-sans text-xs text-text-mid">
          Status
          <select
            className="h-10 rounded-full border border-sand/70 bg-bg-card px-4 text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All</option>
            {["QUEUED", "SENDING", "SENT", "FAILED", "DEAD"].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 font-sans text-xs text-text-mid">
          Template
          <input
            className="h-10 rounded-full border border-sand/70 bg-bg-card px-4 text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 font-sans text-xs text-text-mid">
          Recipient
          <input
            className="h-10 rounded-full border border-sand/70 bg-bg-card px-4 text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
      </div>

      {loading ? (
        <p className="font-sans text-13px text-text-mid">Loading…</p>
      ) : (
        <div className="card-surface overflow-x-auto rounded-2xl px-2">
          <table className="pill-rows w-full min-w-[820px] text-left font-sans text-13px">
            <thead>
              <tr className="text-11px uppercase tracking-[0.14em] text-text-light">
                <th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 pr-3 font-medium">To</th>
                <th className="py-2 pr-3 font-medium">Template</th>
                <th className="py-2 pr-3 font-medium">Attempts</th>
                <th className="py-2 pr-3 font-medium">Provider</th>
                <th className="py-2 pr-3 font-medium">Created</th>
                <th className="py-2 font-medium"> </th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id} >
                  <td className="py-2 pr-3">
                    <span className="calm-chip" data-tone={statusTone(row.status)}>
                      {statusLabel(row)}
                    </span>
                  </td>
                  <td className="py-2 pr-3">{row.to}</td>
                  <td className="py-2 pr-3">{row.template}</td>
                  <td className="py-2 pr-3">
                    {row.attempts}/{row.maxAttempts}
                  </td>
                  <td className="py-2 pr-3">{row.provider ?? "—"}</td>
                  <td className="py-2 pr-3">{formatWhen(row.createdAt)}</td>
                  <td className="py-2">
                    <button className="mr-1 inline-flex min-h-[32px] items-center rounded-full px-3 text-choc hover:bg-sand/30" type="button" onClick={() => void openPreview(row.id)}>
                      Preview
                    </button>
                    <button className="inline-flex min-h-[32px] items-center rounded-full border border-sand/70 px-3 text-choc hover:border-lightbr" type="button" onClick={() => openResend(row)}>
                      Resend
                    </button>
                    {row.lastError ? (
                      <p className="mt-1 max-w-xs text-11px text-error">{row.lastError}</p>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {resendFor ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !resending && setResendFor(null)}
        >
          <form
            className="w-full max-w-md rounded-2xl bg-bg-card p-6 font-sans text-13px shadow-xl"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              void resend();
            }}
          >
            <p className="font-display text-2xl font-semibold text-choc">Resend email</p>
            <p className="mt-1 text-text-mid">{resendFor.subject}</p>
            {resendFor.lastError ? (
              <p className="mt-3 border-l-2 border-error pl-2 text-12px text-error">{resendFor.lastError}</p>
            ) : null}
            <label className="mt-4 block text-12px text-text-mid">
              Recipient
              <input
                className="mt-1 block h-10 w-full rounded-xl border border-sand/70 bg-bg-card px-3 text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
                value={resendTo}
                onChange={(e) => setResendTo(e.target.value)}
                autoFocus
              />
            </label>
            <p className="mt-1 text-11px text-text-mid">
              Fix a typo here before sending. Separate several addresses with commas. A bounced address
              will usually bounce again unless it is corrected.
            </p>
            <div className="mt-4 flex justify-end gap-3">
              <button
                className="inline-flex min-h-[40px] items-center rounded-full px-4 text-sm text-text-mid hover:bg-sand/30 disabled:opacity-50"
                type="button"
                disabled={resending}
                onClick={() => setResendFor(null)}
              >
                Cancel
              </button>
              <button
                className="inline-flex min-h-[40px] items-center rounded-full bg-choc px-5 text-sm font-medium text-ivory hover:bg-nut disabled:opacity-50"
                type="submit"
                disabled={resending || !resendTo.trim()}
              >
                {resending ? "Sending…" : resendTo.trim() !== resendFor.to ? "Send to new address" : "Send again"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {preview ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setPreview(null)}>
          <div className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-2xl bg-bg-card p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <p className="mb-3 font-display text-2xl font-semibold text-choc">{preview.subject}</p>
            <iframe
              title="Email preview"
              // Stored mail can carry text from public forms: render it with no script and no same-origin access.
              sandbox=""
              className="h-[70vh] w-full rounded-xl border border-sand/60 bg-white"
              srcDoc={preview.html}
            />
            <button className="mt-3 inline-flex min-h-[40px] items-center rounded-full border border-sand px-4 text-sm text-ink hover:border-lightbr" type="button" onClick={() => setPreview(null)}>
              Close
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
