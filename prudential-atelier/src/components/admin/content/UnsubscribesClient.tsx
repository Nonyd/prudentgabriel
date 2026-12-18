"use client";

import { useEffect, useState } from "react";
import { avatarTone } from "@/lib/utils";

type Row = {
  email: string;
  unsubscribedAt: string | null;
  bounceAt: string | null;
  wasNewsletter: boolean;
};

export function UnsubscribesClient() {
  const [items, setItems] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetch("/api/admin/unsubscribes")
      .then((r) => r.json())
      .then((j: { items?: Row[] }) => setItems(j.items ?? []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <p className="font-sans text-sm text-text-mid">Loading…</p>;
  }

  if (items.length === 0) {
    return <p className="rounded-2xl border border-dashed border-sand px-6 py-10 text-center font-sans text-sm text-text-mid">No unsubscribes yet.</p>;
  }

  return (
    <div className="card-surface overflow-x-auto rounded-2xl px-2">
    <table className="pill-rows w-full min-w-[560px] text-left text-sm">
      <thead className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">
        <tr>
          <th className="p-3">Email</th>
          <th className="p-3">Unsubscribed</th>
          <th className="p-3">Newsletter</th>
        </tr>
      </thead>
      <tbody>
        {items.map((row) => (
          <tr key={row.email} className="border-b border-sand/60">
            <td className="p-3 font-sans text-ink">
              <span className="flex items-center gap-3">
                <span className="calm-avatar" data-tone={avatarTone(row.email)} aria-hidden>
                  {row.email.slice(0, 1).toUpperCase()}
                </span>
                {row.email}
              </span>
            </td>
            <td className="p-3 font-sans text-text-mid">
              {row.unsubscribedAt
                ? new Date(row.unsubscribedAt).toLocaleString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "—"}
            </td>
            <td className="p-3 font-sans text-text-mid">
              {row.wasNewsletter ? (
                <span className="calm-chip" data-tone="neutral">
                  Newsletter
                </span>
              ) : (
                "—"
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}
