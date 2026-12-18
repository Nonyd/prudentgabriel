import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { attendanceExport, lagosDayKey, parseDayKey, type GridView } from "@/lib/attendance-grid";
import { loadAttendanceGrid, loadResumptionTime } from "@/lib/attendance-grid-data";
import { toCsv } from "@/lib/finance/spreadsheet";
import { logError } from "@/lib/logger";

/** GET ?view=week|month&date=YYYY-MM-DD. With format=csv, the month as a spreadsheet. */
export async function GET(req: NextRequest) {
  const gate = await requireAdminApi("attendance");
  if (!gate.ok) return gate.response;

  const q = req.nextUrl.searchParams;
  const csv = q.get("format") === "csv";
  const view: GridView = csv || q.get("view") === "month" ? "month" : "week";
  const now = new Date();
  const today = lagosDayKey(now);
  const rawDate = q.get("date");
  const asked = parseDayKey(rawDate);
  if (rawDate && !asked) return NextResponse.json({ error: "Choose a real date" }, { status: 400 });
  const day = asked && asked <= today ? asked : today;

  try {
    const resumptionTime = await loadResumptionTime();
    if (csv) {
      const grid = await loadAttendanceGrid({ view, day, now, resumptionTime });
      const { headers, rows } = attendanceExport(grid);
      return new NextResponse(toCsv(headers, rows), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="attendance-${grid.from.slice(0, 7)}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const [grid, month] = await Promise.all([
      loadAttendanceGrid({ view, day, now, resumptionTime }),
      loadAttendanceGrid({ view: "month", day: today, now, resumptionTime }),
    ]);
    return NextResponse.json({ grid, thisMonth: month.totals });
  } catch (e) {
    await logError({
      severity: "WARNING",
      errorType: "ATTENDANCE_GRID",
      message: e instanceof Error ? e.message : "Failed to build the attendance grid",
    });
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
