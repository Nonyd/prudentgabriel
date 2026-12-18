import { auth } from "@/auth";
import { NextRequest, NextResponse } from "next/server";
import { subDays } from "date-fns";
import { lagosDayKey, parseDayKey } from "@/lib/attendance-grid";
import { loadAttendanceGrid, loadResumptionTime } from "@/lib/attendance-grid-data";
import { prisma } from "@/lib/prisma";
import { resolveStaffPortalUser } from "@/lib/staff-view-as";

/** Their own clock-ins: the last 30 days, and one month as a grid (?month=YYYY-MM, this month by default). */
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const viewer = (await resolveStaffPortalUser(session))!;

  const staff = await prisma.staffProfile.findUnique({ where: { userId: viewer.id } });
  if (!staff) return NextResponse.json({ error: "Staff profile not found" }, { status: 404 });

  const now = new Date();
  const today = lagosDayKey(now);
  const asked = parseDayKey(`${req.nextUrl.searchParams.get("month") ?? ""}-01`);
  const day = asked && asked <= today ? asked : today;

  const since = subDays(new Date(), 30);
  since.setHours(0, 0, 0, 0);

  const [logs, month] = await Promise.all([
    prisma.attendanceLog.findMany({
      where: { staffId: staff.id, date: { gte: since } },
      orderBy: { date: "desc" },
      take: 30,
    }),
    loadResumptionTime().then((resumptionTime) =>
      loadAttendanceGrid({ view: "month", day, now, resumptionTime, staffId: staff.id }),
    ),
  ]);

  return NextResponse.json({
    month,
    items: logs.map((l) => ({
      date: l.date.toISOString(),
      clockIn: l.clockIn?.toISOString() ?? null,
      clockOut: l.clockOut?.toISOString() ?? null,
      totalHours: l.totalHours,
      taskNote: l.taskNote,
    })),
  });
}
