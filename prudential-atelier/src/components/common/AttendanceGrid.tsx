"use client";

import { useEffect, useRef } from "react";
import { cellText, lagosTime, type AttendanceGridData, type GridCell } from "@/lib/attendance-grid";

const LEGEND = [
  { status: "on_time", mark: "✓", label: "On time" },
  { status: "late", mark: "L", label: "Late" },
  { status: "absent", mark: "A", label: "Absent" },
] as const;

export function AttendanceLegend() {
  return (
    <ul className="calm-grid-legend" aria-label="What the colours mean">
      {LEGEND.map((l) => (
        <li key={l.status}>
          <span className="calm-grid-swatch" data-status={l.status} aria-hidden="true">
            {l.mark}
          </span>
          {l.label}
        </li>
      ))}
    </ul>
  );
}

/** The words inside a cell: the time in the roomy week view, one letter in the month. */
function shortText(cell: GridCell, month: boolean): string {
  if (cell.status === "none") return "";
  if (month) return LEGEND.find((l) => l.status === cell.status)!.mark;
  if (cell.status === "absent") return "Absent";
  const at = cell.clockIn ? lagosTime(cell.clockIn) : "";
  return cell.status === "late" ? `Late ${at}` : at;
}

/** People by day. Scrolls sideways inside its card, with the names held in place. */
export function AttendanceGrid({ grid, caption }: { grid: AttendanceGridData; caption: string }) {
  const month = grid.view === "month";
  const open = grid.rows.some((r) => r.openDays > 0);
  const scroller = useRef<HTMLDivElement>(null);

  // Where the days do not fit, open on today rather than on the 1st.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const today = box.querySelector<HTMLElement>("th[data-today]");
    box.scrollLeft = today ? Math.max(0, today.offsetLeft + today.offsetWidth - box.clientWidth + 8) : 0;
  }, [grid.from, grid.view]);

  return (
    <>
      <div ref={scroller} className="calm-grid-scroll" tabIndex={0} role="region" aria-label={caption}>
        <table className="calm-grid-table" data-view={grid.view}>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              <th scope="col" className="calm-grid-name">
                Person
              </th>
              {grid.days.map((d) => (
                <th key={d.key} scope="col" data-today={d.today ? "" : undefined} title={d.label}>
                  <span aria-hidden="true">
                    {month ? d.weekday.slice(0, 1) : d.weekday} {d.number}
                  </span>
                  <span className="sr-only">
                    {d.label}
                    {d.today ? ", today" : ""}
                  </span>
                </th>
              ))}
              <th scope="col" className="calm-grid-total">
                Hours
              </th>
            </tr>
          </thead>
          <tbody>
            {grid.rows.map((r) => (
              <tr key={r.id}>
                <th scope="row" className="calm-grid-name">
                  <span className="calm-grid-person">{r.name}</span>
                  {r.freelancer || !r.active ? (
                    <span className="calm-grid-note">{r.active ? "Freelancer" : "No longer active"}</span>
                  ) : null}
                </th>
                {r.cells.map((c, i) => {
                  const text = cellText(c);
                  return (
                    <td key={c.day} title={`${r.name}, ${grid.days[i]!.label}: ${text}`}>
                      <span className="calm-grid-cell" data-status={c.status}>
                        <span aria-hidden="true">{shortText(c, month)}</span>
                        <span className="sr-only">{text}</span>
                      </span>
                    </td>
                  );
                })}
                <td className="calm-grid-total">
                  {r.freelancer && r.hours === 0 ? "—" : `${r.hours.toFixed(1)} h`}
                  {r.openDays > 0 ? <span aria-hidden="true">*</span> : null}
                  {r.openDays > 0 ? (
                    <span className="sr-only">
                      , {r.openDays} {r.openDays === 1 ? "day" : "days"} without a clock-out not counted
                    </span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open ? (
        <p className="calm-grid-foot" aria-hidden="true">
          * Days without a clock-out are not in the hours.
        </p>
      ) : null}
    </>
  );
}
