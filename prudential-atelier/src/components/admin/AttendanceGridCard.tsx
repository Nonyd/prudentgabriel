"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import toast from "react-hot-toast";
import { CalmFilters, calmBtnPrimary, calmCard } from "@/components/admin/calm/CalmKit";
import { AttendanceGrid, AttendanceLegend } from "@/components/common/AttendanceGrid";
import type { AttendanceGridData, GridView } from "@/lib/attendance-grid";

export type MonthTotals = { onTime: number; late: number; absent: number };

/** Week and month grids, with the month export. refreshKey reloads it along with the page. */
export function AttendanceGridCard({
  refreshKey,
  onThisMonth,
}: {
  refreshKey: number;
  onThisMonth: (t: MonthTotals) => void;
}) {
  const [view, setView] = useState<GridView>("week");
  /** null is the current period. */
  const [date, setDate] = useState<string | null>(null);
  const [grid, setGrid] = useState<AttendanceGridData | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    const q = new URLSearchParams({ view });
    if (date) q.set("date", date);
    void fetch(`/api/attendance/grid?${q.toString()}`, { signal: ctrl.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("grid");
        const data = (await res.json()) as { grid: AttendanceGridData; thisMonth: MonthTotals };
        setGrid(data.grid);
        onThisMonth(data.thisMonth);
        setFailed(false);
        setLoading(false);
      })
      .catch(() => {
        if (ctrl.signal.aborted) return;
        setFailed(true);
        setLoading(false);
      });
    return () => ctrl.abort();
  }, [view, date, refreshKey, onThisMonth]);

  const changeView = (v: GridView) => {
    // Stay on the same stretch of time, unless it is the current one.
    setDate(grid && !grid.isCurrent ? grid.from : null);
    setView(v);
  };

  const exportMonth = async () => {
    setExporting(true);
    try {
      const day = grid && !grid.isCurrent ? grid.from : null;
      const res = await fetch(`/api/attendance/grid?format=csv${day ? `&date=${day}` : ""}`);
      if (!res.ok) throw new Error("export");
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "attendance.csv";
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Month downloaded");
    } catch {
      toast.error("Could not export the month");
    } finally {
      setExporting(false);
    }
  };

  const title = grid ? (grid.isCurrent && grid.view === "week" ? "This week" : grid.title) : "This week";

  return (
    <section className={`${calmCard} min-w-0 p-5 sm:p-6`} aria-labelledby="attendance-grid-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="calm-grid-nav"
            aria-label={`Previous ${view}`}
            disabled={loading || !grid}
            onClick={() => grid && setDate(grid.prev)}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <button
            type="button"
            className="calm-grid-nav"
            aria-label={`Next ${view}`}
            disabled={loading || !grid?.next}
            onClick={() => grid?.next && setDate(grid.next)}
          >
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
          <h2 id="attendance-grid-title" className="font-display text-24px font-semibold text-ink" aria-live="polite">
            {title}
          </h2>
        </div>
        <div className="calm-grid-tools flex flex-wrap items-center gap-2">
          <CalmFilters<GridView>
            label="Show"
            value={view}
            onChange={changeView}
            options={[
              { id: "week", label: "Week" },
              { id: "month", label: "Month" },
            ]}
          />
          <button
            type="button"
            className={calmBtnPrimary}
            disabled={exporting || !grid}
            aria-busy={exporting || undefined}
            onClick={() => void exportMonth()}
          >
            {exporting ? "Exporting…" : "Export month"}
          </button>
        </div>
      </div>

      {failed ? (
        <p className="mt-4 font-sans text-sm text-danger" role="alert">
          The grid could not be loaded. Press Refresh to try again.
        </p>
      ) : !grid ? (
        <p className="mt-4 font-sans text-sm text-text-mid">Loading the grid…</p>
      ) : grid.rows.length === 0 ? (
        <p className="mt-4 font-sans text-sm text-text-mid">No staff to show.</p>
      ) : (
        <div className="mt-4" aria-busy={loading || undefined}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-sans text-13px text-text-mid">
              {grid.totals.onTime} on time, {grid.totals.late} late, {grid.totals.absent} absent
            </p>
            <AttendanceLegend />
          </div>
          <AttendanceGrid grid={grid} caption={`Attendance, ${grid.title}`} />
        </div>
      )}
    </section>
  );
}
