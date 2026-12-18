import { EmploymentType } from "@prisma/client";
import {
  addDays,
  buildAttendanceGrid,
  gridRange,
  type AttendanceGridData,
  type GridView,
} from "@/lib/attendance-grid";
import { prisma } from "@/lib/prisma";
import { departmentLabel } from "@/lib/staff-departments";

/** Same source as the Today list: the setting, then the env default, then 09:00. */
export async function loadResumptionTime(): Promise<string> {
  const setting = await prisma.siteSetting.findUnique({ where: { key: "hr_resumption_time" } });
  return setting?.value ?? process.env.RESUMPTION_TIME ?? "09:00";
}

/** The grid around one day. With staffId, only that person's row. */
export async function loadAttendanceGrid(params: {
  view: GridView;
  day: string;
  now: Date;
  resumptionTime: string;
  staffId?: string;
}): Promise<AttendanceGridData> {
  const { from, to } = gridRange(params.view, params.day);
  // One day wider each side: the stored date can sit a day off the Lagos day of the
  // clock-in, depending on the server's clock. The grid keeps only what belongs.
  const date = { gte: new Date(`${addDays(from, -1)}T00:00:00Z`), lte: new Date(`${addDays(to, 1)}T00:00:00Z`) };

  const people = await prisma.staffProfile.findMany({
    where: params.staffId
      ? { id: params.staffId }
      : { OR: [{ isActive: true }, { attendanceLogs: { some: { date, clockIn: { not: null } } } }] },
    select: {
      id: true,
      department: true,
      employmentType: true,
      isActive: true,
      createdAt: true,
      user: { select: { name: true, email: true } },
      attendanceLogs: {
        where: { date },
        select: { staffId: true, date: true, clockIn: true, clockOut: true, totalHours: true },
      },
    },
  });

  const grid = buildAttendanceGrid({
    view: params.view,
    day: params.day,
    now: params.now,
    resumptionTime: params.resumptionTime,
    people: people.map((p) => ({
      id: p.id,
      name: p.user.name ?? p.user.email,
      department: departmentLabel(p.department),
      freelancer: p.employmentType === EmploymentType.FREELANCER,
      active: p.isActive,
      createdAt: p.createdAt,
    })),
    logs: people.flatMap((p) => p.attendanceLogs),
  });
  // Someone who has left shows only for a period they worked in (the query looks a day wider).
  return params.staffId ? grid : { ...grid, rows: grid.rows.filter((r) => r.active || r.onTime + r.late > 0) };
}
