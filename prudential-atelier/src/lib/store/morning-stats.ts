/**
 * The store morning page's two worked-out panels: what was issued each day, and
 * what is running low. Plain arithmetic on ISSUE rows, so scripts can test it.
 */

const DAY_MS = 86_400_000;
/** The house is in Lagos: UTC+1 all year. */
const LAGOS_MS = 3_600_000;

export const CHART_DAYS = 12;
export const LOW_WINDOW_DAYS = 30;
export const LOW_COVER_DAYS = 14;

/** One ISSUE row. qty is how much left the store, as a positive number. */
export type IssueRow = { itemId: string; qty: number; at: Date; unit: string; categoryName: string };

export type IssuedChart = {
  /** The one unit counted here, e.g. "yard". Units are never added together. */
  unit: string;
  unitLabel: string;
  /** True when the house has a fabric category, or the unit is yards, so "Fabric issued" is honest. */
  isFabric: boolean;
  days: { key: string; label: string; weekday: string; qty: number }[];
  total: number;
  /** Issues in the same days that are in another unit and so not in the bars. */
  otherUnitIssues: number;
};

export type LowItem = {
  id: string;
  name: string;
  unit: string;
  onHand: number;
  issued: number;
  /** Days the shelf lasts at the rate of the last 30 days. 0 when nothing is left. */
  daysLeft: number;
};

const round = (n: number) => Math.round(n * 100) / 100;

function lagosDayKey(d: Date): string {
  return new Date(d.getTime() + LAGOS_MS).toISOString().slice(0, 10);
}

/** Units are typed by hand: "Yards", "yd" and "yard" are one unit. */
export function normaliseUnit(raw: string): string {
  const u = raw.trim().toLowerCase();
  if (/^(yards?|yds?)\.?$/.test(u)) return "yard";
  if (/^(metres?|meters?|mtrs?|m)\.?$/.test(u)) return "metre";
  return u.length > 3 && u.endsWith("s") ? u.slice(0, -1) : u;
}

export function unitLabel(unit: string): string {
  return unit.endsWith("s") || unit === "" ? unit : `${unit}s`;
}

/** Yards when any were issued; otherwise the unit used on most rows. */
function chartUnit(rows: IssueRow[]): string {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const u = normaliseUnit(r.unit);
    counts.set(u, (counts.get(u) ?? 0) + 1);
  }
  if (counts.size === 0 || counts.has("yard")) return "yard";
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0];
}

export function buildIssuedChart(issues: IssueRow[], categoryNames: string[], now: Date): IssuedChart {
  const todayMs = Date.parse(`${lagosDayKey(now)}T00:00:00Z`);
  const keys = Array.from({ length: CHART_DAYS }, (_, i) =>
    new Date(todayMs - (CHART_DAYS - 1 - i) * DAY_MS).toISOString().slice(0, 10),
  );
  const inDays = new Set(keys);
  const recent = issues.filter((r) => inDays.has(lagosDayKey(r.at)));

  // Categories are named by the house. With a fabric one, only that counts as fabric.
  const isFabricName = (n: string) => /fabric/i.test(n);
  const hasFabricCategory = categoryNames.some(isFabricName);
  const pool = hasFabricCategory ? recent.filter((r) => isFabricName(r.categoryName)) : recent;

  const unit = chartUnit(pool);
  const byDay = new Map(keys.map((k) => [k, 0]));
  let otherUnitIssues = 0;
  for (const r of pool) {
    if (normaliseUnit(r.unit) !== unit) {
      otherUnitIssues += 1;
      continue;
    }
    const key = lagosDayKey(r.at);
    byDay.set(key, byDay.get(key)! + r.qty);
  }

  const days = keys.map((key) => {
    const d = new Date(`${key}T00:00:00Z`);
    return {
      key,
      label: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
      weekday: d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }),
      qty: round(byDay.get(key)!),
    };
  });
  return {
    unit,
    unitLabel: unitLabel(unit),
    isFabric: hasFabricCategory || unit === "yard",
    days,
    total: round(days.reduce((s, d) => s + d.qty, 0)),
    otherUnitIssues,
  };
}

/**
 * Running low: issued in the last 30 days, and the shelf covers less than 14
 * days at that rate (or holds nothing). An item nobody has used is never low.
 */
export function buildRunningLow(
  items: { id: string; name: string; unit: string; onHand: number }[],
  issues: { itemId: string; qty: number; at: Date }[],
  now: Date,
): LowItem[] {
  const since = now.getTime() - LOW_WINDOW_DAYS * DAY_MS;
  const issued = new Map<string, number>();
  for (const r of issues) {
    const t = r.at.getTime();
    if (t < since || t > now.getTime() || r.qty <= 0) continue;
    issued.set(r.itemId, (issued.get(r.itemId) ?? 0) + r.qty);
  }
  return items
    .flatMap((item) => {
      const used = issued.get(item.id) ?? 0;
      if (used <= 0) return [];
      const daysLeft = item.onHand <= 0 ? 0 : (item.onHand * LOW_WINDOW_DAYS) / used;
      if (daysLeft >= LOW_COVER_DAYS) return [];
      return [{ id: item.id, name: item.name, unit: item.unit, onHand: round(item.onHand), issued: round(used), daysLeft }];
    })
    .sort((a, b) => a.daysLeft - b.daysLeft || a.name.localeCompare(b.name));
}
