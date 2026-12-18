/**
 * The attendance grid: people by day, for a week or a month. Pure, so scripts can
 * test it; the rows come from lib/attendance-grid-data.
 *
 * Days are Lagos days (UTC+1 all year). A clock-in names its own Lagos day; only a
 * row without one falls back to the stored date column. "Late" uses the same cut-off
 * as /api/attendance/today: hr_resumption_time on the server's own clock.
 *
 * There is no leave record, so the grid never says "leave".
 */

const DAY_MS = 86_400_000;
const LAGOS_MS = 3_600_000;

export type GridView = "week" | "month";
export type DayStatus = "on_time" | "late" | "absent" | "none";
export type BlankReason = "future" | "not_yet" | "before_start" | "freelancer" | "not_active" | "day_off";

export type GridPerson = {
  id: string;
  name: string;
  department: string;
  freelancer: boolean;
  active: boolean;
  createdAt: Date;
};
export type GridLog = {
  staffId: string;
  date: Date;
  clockIn: Date | null;
  clockOut: Date | null;
  totalHours: number | null;
};

export type GridCell = {
  day: string;
  status: DayStatus;
  reason: BlankReason | null;
  clockIn: string | null;
  clockOut: string | null;
  hours: number | null;
};
export type GridDay = { key: string; weekday: string; number: number; label: string; today: boolean };
export type GridRow = {
  id: string;
  name: string;
  department: string;
  freelancer: boolean;
  active: boolean;
  cells: GridCell[];
  onTime: number;
  late: number;
  absent: number;
  hours: number;
  /** Past days with a clock-in and no clock-out: their hours are unknown, so not in the total. */
  openDays: number;
};
export type AttendanceGridData = {
  view: GridView;
  from: string;
  to: string;
  title: string;
  /** First day of the period before and after; next is null when it has not started. */
  prev: string;
  next: string | null;
  isCurrent: boolean;
  days: GridDay[];
  rows: GridRow[];
  totals: { onTime: number; late: number; absent: number };
};

// ── Days ──

export function lagosDayKey(d: Date): string {
  return new Date(d.getTime() + LAGOS_MS).toISOString().slice(0, 10);
}
const utc = (key: string) => new Date(`${key}T00:00:00Z`);
export function addDays(key: string, n: number): string {
  return new Date(utc(key).getTime() + n * DAY_MS).toISOString().slice(0, 10);
}
function isSunday(key: string): boolean {
  return utc(key).getUTCDay() === 0;
}
function fmt(key: string, o: Intl.DateTimeFormatOptions): string {
  return utc(key).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
}

/** A real day written YYYY-MM-DD, or null. */
export function parseDayKey(raw: string | null | undefined): string | null {
  if (!raw || !/^20\d{2}-\d{2}-\d{2}$/.test(raw)) return null;
  const t = Date.parse(`${raw}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === raw ? raw : null;
}

function nextMonth(first: string): string {
  return `${addDays(first, 32).slice(0, 7)}-01`;
}

/** Monday to Sunday, or the 1st to the last day, around one day. */
export function gridRange(view: GridView, day: string): { from: string; to: string } {
  if (view === "week") {
    const from = addDays(day, -((utc(day).getUTCDay() + 6) % 7));
    return { from, to: addDays(from, 6) };
  }
  const from = `${day.slice(0, 7)}-01`;
  return { from, to: addDays(nextMonth(from), -1) };
}

// ── The rule for one day ──

/** Same cut-off as the Today list: "HH:MM" on that day, on the server's clock. */
export function resumptionAt(day: string, resumptionTime: string): Date {
  const [h, m] = resumptionTime.split(":").map((n) => Number.parseInt(n, 10));
  const [y, mo, d] = day.split("-").map(Number);
  return new Date(y!, mo! - 1, d!, Number.isFinite(h) ? h! : 9, Number.isFinite(m) ? m! : 0, 0, 0);
}

export function dayStatus(input: {
  day: string;
  now: Date;
  resumptionTime: string;
  clockIn: Date | null;
  person: Pick<GridPerson, "freelancer" | "active" | "createdAt">;
}): { status: DayStatus; reason: BlankReason | null } {
  const { day, now, clockIn, person } = input;
  const starts = resumptionAt(day, input.resumptionTime);
  if (clockIn) return { status: clockIn > starts ? "late" : "on_time", reason: null };

  const blank = (reason: BlankReason) => ({ status: "none" as const, reason });
  const today = lagosDayKey(now);
  if (day > today) return blank("future");
  if (person.freelancer) return blank("freelancer");
  if (!person.active) return blank("not_active");
  if (isSunday(day)) return blank("day_off");
  // Added after work started that day: nobody could have clocked in on time.
  if (day < lagosDayKey(person.createdAt) || person.createdAt > starts) return blank("before_start");
  if (day === today && now < starts) return blank("not_yet");
  return { status: "absent", reason: null };
}

// ── The grid ──

const round = (n: number) => Math.round(n * 10) / 10;

export function buildAttendanceGrid(input: {
  view: GridView;
  day: string;
  now: Date;
  resumptionTime: string;
  people: GridPerson[];
  logs: GridLog[];
}): AttendanceGridData {
  const { view, now, resumptionTime } = input;
  const { from, to } = gridRange(view, input.day);
  const today = lagosDayKey(now);

  type Merged = { clockIn: Date | null; clockOut: Date | null; hours: number | null };
  const byPerson = new Map<string, Map<string, Merged>>();
  const worked = new Set<string>();
  for (const log of input.logs) {
    const day = log.clockIn ? lagosDayKey(log.clockIn) : log.date.toISOString().slice(0, 10);
    if (day < from || day > to) continue;
    if (log.clockIn) worked.add(day);
    const days = byPerson.get(log.staffId) ?? new Map<string, Merged>();
    byPerson.set(log.staffId, days);
    const had = days.get(day);
    days.set(day, {
      clockIn: had?.clockIn && (!log.clockIn || had.clockIn < log.clockIn) ? had.clockIn : log.clockIn,
      clockOut: had?.clockOut && (!log.clockOut || had.clockOut > log.clockOut) ? had.clockOut : log.clockOut,
      hours: had?.hours != null || log.totalHours != null ? (had?.hours ?? 0) + (log.totalHours ?? 0) : null,
    });
  }

  // Monday to Saturday, and a Sunday only when someone worked it, so no hours go missing.
  const keys: string[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) if (!isSunday(k) || worked.has(k)) keys.push(k);

  const rows = input.people
    .map((person): GridRow => {
      const days = byPerson.get(person.id);
      let hours = 0;
      let openDays = 0;
      const count = { on_time: 0, late: 0, absent: 0, none: 0 };
      const cells = keys.map((day): GridCell => {
        const log = days?.get(day);
        const { status, reason } = dayStatus({ day, now, resumptionTime, clockIn: log?.clockIn ?? null, person });
        count[status] += 1;
        hours += log?.hours ?? 0;
        if (log?.clockIn && log.hours == null && day < today) openDays += 1;
        return {
          day,
          status,
          reason,
          clockIn: log?.clockIn?.toISOString() ?? null,
          clockOut: log?.clockOut?.toISOString() ?? null,
          hours: log?.hours ?? null,
        };
      });
      return {
        id: person.id,
        name: person.name,
        department: person.department,
        freelancer: person.freelancer,
        active: person.active,
        cells,
        onTime: count.on_time,
        late: count.late,
        absent: count.absent,
        hours: round(hours),
        openDays,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const next = view === "week" ? addDays(from, 7) : nextMonth(from);
  const sum = (k: "onTime" | "late" | "absent") => rows.reduce((s, r) => s + r[k], 0);
  return {
    view,
    from,
    to,
    title:
      view === "month"
        ? fmt(from, { month: "long", year: "numeric" })
        : `Week of ${fmt(from, { day: "numeric", month: "long" })}`,
    prev: view === "week" ? addDays(from, -7) : `${addDays(from, -1).slice(0, 7)}-01`,
    next: next > today ? null : next,
    isCurrent: today >= from && today <= to,
    days: keys.map((key) => ({
      key,
      weekday: fmt(key, { weekday: "short" }),
      number: utc(key).getUTCDate(),
      label: fmt(key, { weekday: "long", day: "numeric", month: "long" }),
      today: key === today,
    })),
    rows,
    totals: { onTime: sum("onTime"), late: sum("late"), absent: sum("absent") },
  };
}

// ── Words ──

/** Clock time in Lagos, from an ISO string. */
export function lagosTime(iso: string): string {
  return new Date(new Date(iso).getTime() + LAGOS_MS).toISOString().slice(11, 16);
}

const BLANK_TEXT: Record<BlankReason, string> = {
  future: "Not yet",
  not_yet: "Work has not started yet",
  before_start: "Before they were added",
  freelancer: "Freelancer, does not clock in",
  not_active: "No clock-in, no longer active",
  day_off: "Sunday",
};

/** What one cell says in full, for the tooltip, screen readers and the export. */
export function cellText(cell: GridCell): string {
  if (cell.status === "absent") return "Absent";
  if (cell.status === "none" || !cell.clockIn) return cell.reason ? BLANK_TEXT[cell.reason] : "";
  const out = cell.clockOut ? `, out ${lagosTime(cell.clockOut)}` : ", no clock-out";
  const hours = cell.hours != null ? `, ${round(cell.hours)} h` : "";
  return `${cell.status === "late" ? "Late" : "On time"}, in ${lagosTime(cell.clockIn)}${out}${hours}`;
}

/** Text that a spreadsheet would run as a formula gets a leading apostrophe. */
export function spreadsheetSafe(v: string): string {
  return /^\s*[=+\-@]|^[\t\r\n]/.test(v) ? `'${v}` : v;
}

export function attendanceExport(grid: AttendanceGridData): { headers: string[]; rows: (string | number)[][] } {
  return {
    headers: [
      "Person",
      "Department",
      "Type",
      ...grid.days.map((d) => `${d.weekday} ${d.key}`),
      "On time",
      "Late",
      "Absent",
      "Hours",
      "Days without a clock-out",
    ],
    rows: grid.rows.map((r) => [
      spreadsheetSafe(r.name),
      spreadsheetSafe(r.department),
      `${r.freelancer ? "Freelancer" : "Employee"}${r.active ? "" : ", no longer active"}`,
      // Blank days stay blank: only what happened is written down.
      ...r.cells.map((c) => (c.status === "none" ? "" : cellText(c))),
      r.onTime,
      r.late,
      r.absent,
      r.hours,
      r.openDays,
    ]),
  };
}
