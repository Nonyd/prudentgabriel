"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Search } from "lucide-react";
import { avatarTone } from "@/lib/utils";

type Row = {
  id: string;
  email: string;
  itemsLabel: string;
  valueLabel: string;
  furthestStep: number;
  lastActiveAt: string;
  remindersSent: number;
  recovered: boolean;
  whatsappUrl: string | null;
  recentWarning: boolean;
};

export function AbandonedCheckoutsClient({ rows }: { rows: Row[] }) {
  const [busy, setBusy] = useState<string | null>(null);

  async function remind(id: string) {
    setBusy(id);
    try {
      const res = await fetch(`/api/admin/checkouts/${id}/remind`, { method: "POST" });
      const json = (await res.json()) as { error?: string; warning?: string | null; created?: boolean };
      if (!res.ok) {
        toast.error(
          json.error === "automatic_cap"
            ? "Two automatic reminders already went out. That is the ceiling."
            : json.error === "unsubscribed"
              ? "This address is unsubscribed or bounced."
              : json.error === "recovered"
                  ? "This checkout was already recovered."
                  : "Could not send reminder",
        );
        return;
      }
      if (json.warning) toast(json.warning, { icon: "!" });
      toast.success(json.created ? "Reminder queued" : "Already queued (same reminder)");
    } catch {
      toast.error("Could not send reminder");
    } finally {
      setBusy(null);
    }
  }

  const [q, setQ] = useState("");
  const [view, setView] = useState<"all" | "waiting" | "recovered">("all");

  if (rows.length === 0) {
    return <p className="calm-ops-empty">No captured checkouts yet.</p>;
  }

  const needle = q.trim().toLowerCase();
  const shown = rows.filter(
    (r) =>
      (view === "all" || (view === "recovered" ? r.recovered : !r.recovered)) &&
      (!needle || r.email.toLowerCase().includes(needle) || r.itemsLabel.toLowerCase().includes(needle)),
  );
  const views = [
    { key: "all", label: "All", n: rows.length },
    { key: "waiting", label: "Still waiting", n: rows.filter((r) => !r.recovered).length },
    { key: "recovered", label: "Recovered", n: rows.filter((r) => r.recovered).length },
  ] as const;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="calm-ops-search w-full sm:w-72">
          <Search className="h-4 w-4 shrink-0" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Email or item" aria-label="Search checkouts" />
        </label>
        <div className="calm-ops-chips">
          {views.map((v) => (
            <button
              key={v.key}
              type="button"
              className="calm-ops-chip"
              aria-pressed={view === v.key}
              onClick={() => setView(v.key)}
            >
              {v.label}
              <span className="calm-ops-chip-count">{v.n}</span>
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="calm-ops-empty">Nothing here with this filter.</p>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <table className="pill-rows w-full min-w-[900px] text-left font-sans text-sm text-ink">
            <thead className="text-13px text-text-light">
              <tr>
                <th className="px-3 pb-1 font-normal">Shopper</th>
                <th className="px-3 pb-1 font-normal">Cart</th>
                <th className="px-3 pb-1 text-right font-normal">Value</th>
                <th className="px-3 pb-1 font-normal">Left</th>
                <th className="px-3 pb-1 font-normal">Status</th>
                <th className="px-3 pb-1 font-normal">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td className="rounded-l-full px-3 py-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="calm-avatar" data-tone={avatarTone(r.email)} aria-hidden>
                        {r.email.slice(0, 2).toUpperCase()}
                      </span>
                      <span className="max-w-[220px] truncate text-base font-medium">{r.email}</span>
                    </div>
                  </td>
                  <td className="max-w-[260px] px-3 py-2 text-text-mid">
                    <span className="line-clamp-2">{r.itemsLabel}</span>
                  </td>
                  <td className="px-3 py-2 text-right font-medium tabular-nums">{r.valueLabel}</td>
                  <td className="px-3 py-2 text-text-mid">
                    <div>{r.lastActiveAt}</div>
                    <div className="text-xs text-text-light">Reached step {r.furthestStep}</div>
                  </td>
                  <td className="px-3 py-2">
                    {r.recovered ? (
                      <span className="calm-chip" data-tone="done">
                        Recovered
                      </span>
                    ) : (
                      <span className="calm-chip" data-tone={r.remindersSent >= 2 ? "neutral" : "needs"}>
                        {r.remindersSent === 0
                          ? "No reminder yet"
                          : `${r.remindersSent} reminder${r.remindersSent === 1 ? "" : "s"} sent`}
                      </span>
                    )}
                    {r.recentWarning && r.remindersSent < 2 && !r.recovered ? (
                      <p className="mt-1 text-xs text-text-light">Automatic reminder was recent.</p>
                    ) : null}
                  </td>
                  <td className="rounded-r-full px-3 py-2">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {r.whatsappUrl ? (
                        <a
                          href={r.whatsappUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="calm-ops-btn"
                          data-variant="ghost"
                          data-size="sm"
                        >
                          WhatsApp
                        </a>
                      ) : null}
                      <button
                        type="button"
                        disabled={busy === r.id || r.recovered || r.remindersSent >= 2}
                        onClick={() => void remind(r.id)}
                        className="calm-ops-btn"
                        data-size="sm"
                      >
                        {r.remindersSent >= 2 ? "Cap reached" : busy === r.id ? "Sending…" : "Send reminder"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
