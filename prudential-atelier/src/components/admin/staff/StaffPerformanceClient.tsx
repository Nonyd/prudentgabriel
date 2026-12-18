"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { avatarTone, getInitials } from "@/lib/utils";
import { CalmEmpty, CalmKpis, CalmPageHeader, calmCard, calmLabel } from "@/components/admin/calm/CalmKit";

function avg(xs: (number | null)[]): number | null {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

type Row = {
  staffId: string;
  name: string;
  department: string;
  jobTitle: string | null;
  ordersCompleted: number;
  avgStageHours: number | null;
  attendanceScore: number | null;
  punctualityScore: number | null;
};

export function StaffPerformanceClient() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/staff/performance");
      if (res.ok) {
        const data = (await res.json()) as { items: Row[] };
        setRows(data.items);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const finished = rows.reduce((n, r) => n + r.ordersCompleted, 0);
  const attendance = avg(rows.map((r) => r.attendanceScore));
  const punctuality = avg(rows.map((r) => r.punctualityScore));
  const byFinished = [...rows].sort((a, b) => b.ordersCompleted - a.ordersCompleted).slice(0, 8);
  const maxFinished = Math.max(1, ...byFinished.map((r) => r.ordersCompleted));
  const byPunctuality = [...rows]
    .filter((r) => r.punctualityScore != null)
    .sort((a, b) => (b.punctualityScore ?? 0) - (a.punctualityScore ?? 0))
    .slice(0, 6);

  return (
    <div className="space-y-6">
      <CalmPageHeader title="Performance" sub="Pieces finished, time per stage, and who comes in on time" />

      {loading ? (
        <Loader2 className="h-6 w-6 animate-spin text-choc" aria-label="Loading" />
      ) : rows.length === 0 ? (
        <CalmEmpty>No staff figures yet.</CalmEmpty>
      ) : (
        <>
          <CalmKpis
            items={[
              { label: "Pieces finished", value: finished.toLocaleString() },
              { label: "Attendance", value: attendance != null ? `${Math.round(attendance)}%` : "—", tone: "done" },
              { label: "On time", value: punctuality != null ? `${Math.round(punctuality)}%` : "—", tone: "done" },
              { label: "Team", value: String(rows.length) },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <section className={`${calmCard} min-w-0 p-5 sm:p-6`}>
              <h2 className="font-display text-[24px] font-semibold text-ink">Pieces finished</h2>
              <ul className="mt-5 space-y-3">
                {byFinished.map((r) => (
                  <li key={r.staffId} className="grid grid-cols-[120px_minmax(0,1fr)_40px] items-center gap-3 font-sans text-sm">
                    <span className="truncate text-ink">{r.name}</span>
                    <span className="h-3 overflow-hidden rounded-full bg-sand/40" aria-hidden>
                      <span
                        className="calm-progress block h-full rounded-full bg-nut"
                        style={{ width: `${(r.ordersCompleted / maxFinished) * 100}%` }}
                      />
                    </span>
                    <span className="text-right tabular-nums text-ink">{r.ordersCompleted}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className={`${calmCard} p-5 sm:p-6`}>
              <h2 className="font-display text-[24px] font-semibold text-ink">On time</h2>
              {byPunctuality.length === 0 ? (
                <p className="mt-3 font-sans text-sm text-text-mid">No clock-ins yet.</p>
              ) : (
                <ul className="mt-5 space-y-3.5">
                  {byPunctuality.map((r) => (
                    <li key={r.staffId} className="font-sans text-sm">
                      <div className="flex justify-between gap-3">
                        <span className="truncate text-ink">{r.name}</span>
                        <span className="tabular-nums text-text-mid">{Math.round(r.punctualityScore ?? 0)}%</span>
                      </div>
                      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-sand/40" aria-hidden>
                        <span
                          className="calm-progress block h-full rounded-full bg-[#2f5e3d]"
                          style={{ width: `${Math.min(100, r.punctualityScore ?? 0)}%` }}
                        />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="space-y-2">
            <h2 className={calmLabel}>Everyone</h2>
            <div className="overflow-x-auto">
              <table className="pill-rows w-full min-w-[720px] text-left font-sans text-sm">
                <thead>
                  <tr className="text-10px font-semibold uppercase tracking-[0.12em] text-text-light">
                    <th className="px-4 py-2">Staff</th>
                    <th className="px-4 py-2">Role</th>
                    <th className="px-4 py-2 text-right">Pieces</th>
                    <th className="px-4 py-2 text-right">Hours per stage</th>
                    <th className="px-4 py-2 text-right">Attendance</th>
                    <th className="px-4 py-2 text-right">On time</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.staffId}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="calm-avatar !h-9 !w-9" data-tone={avatarTone(r.name)} aria-hidden>
                            {getInitials(r.name)}
                          </span>
                          <div>
                            <p className="text-ink">{r.name}</p>
                            <p className="text-xs text-text-light">{r.department}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-text-mid">{r.jobTitle ?? "—"}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.ordersCompleted}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.avgStageHours?.toFixed(1) ?? "—"}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {r.attendanceScore != null ? `${Math.round(r.attendanceScore)}%` : "—"}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {r.punctualityScore != null ? `${Math.round(r.punctualityScore)}%` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
