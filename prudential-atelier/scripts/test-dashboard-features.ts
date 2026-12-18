/**
 * Dashboard features: bulk shipping rules and address labels, the store's issued
 * chart and running-low rule, and the attendance grid. No database.
 *
 *   npx tsx --tsconfig tsconfig.scripts.json --import ./scripts/test-db-guard.ts scripts/test-dashboard-features.ts
 */
import "./preload-test-env";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  addDays,
  attendanceExport,
  buildAttendanceGrid,
  cellText,
  dayStatus,
  gridRange,
  parseDayKey,
  resumptionAt,
  spreadsheetSafe,
  type GridLog,
  type GridPerson,
} from "../src/lib/attendance-grid";
import { buildOrderLabel, parseLabelIds, type LabelOrder } from "../src/lib/order-label";
import { bulkShipBlock, checkShipOrder } from "../src/lib/order-ship-rules";
import { buildIssuedChart, buildRunningLow, normaliseUnit, type IssueRow } from "../src/lib/store/morning-stats";

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(`FAIL: ${message}`);
}
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = (rel: string) => readFileSync(join(root, rel), "utf8");

function shipping() {
  const ready = {
    status: "PROCESSING" as const,
    paymentStatus: "PAID" as const,
    shippingMethodKind: "CARRIER_GIG",
    fulfilmentKind: "STOCK",
    total: 100,
    amountPaid: 100,
    balance: 0,
    trackingNumber: null,
  };
  assert(bulkShipBlock(ready) === null, "a paid order at Processing can ship");
  assert(checkShipOrder(ready, "GIG-1").ok, "with tracking it passes");
  const noTracking = checkShipOrder(ready, null);
  assert(!noTracking.ok && noTracking.code === "TRACKING", "a delivery needs a tracking number");
  assert(checkShipOrder({ ...ready, trackingNumber: "GIG-0" }).ok, "saved tracking counts");

  assert(bulkShipBlock({ ...ready, status: "SHIPPED" })?.alreadyShipped, "shipped orders are left out, as already shipped");
  assert(bulkShipBlock({ ...ready, status: "DELIVERED" })?.alreadyShipped, "so are delivered ones");
  for (const status of ["CANCELLED", "REFUNDED", "ABANDONED"] as const) {
    assert(bulkShipBlock({ ...ready, status }), `${status} is left out`);
  }
  assert(bulkShipBlock({ ...ready, shippingMethodKind: "PICKUP" })?.reason.includes("collection"), "collection orders are left out");
  assert(bulkShipBlock({ ...ready, paymentStatus: "PENDING" })?.reason === "Not paid yet", "unpaid orders are left out");
  assert(bulkShipBlock({ ...ready, paymentStatus: "REFUNDED" }), "refunded money is left to the order page");
  assert(bulkShipBlock({ ...ready, balance: 20 })?.reason.includes("balance"), "a balance blocks shipping");
  assert(bulkShipBlock({ ...ready, status: "CONFIRMED" })?.reason.includes("Processing"), "Confirmed goes through Processing first");
  const mto = { ...ready, fulfilmentKind: "MADE_TO_ORDER" };
  assert(bulkShipBlock({ ...mto, status: "MAKING" }) === null, "made to order ships from Making");
  assert(bulkShipBlock({ ...mto, status: "CUTTING" })?.reason.includes("Making"), "and not from Cutting");

  // One set of rules, one email.
  const single = src("src/app/api/admin/orders/[id]/route.ts");
  const bulk = src("src/app/api/admin/orders/bulk-ship/route.ts");
  const lib = src("src/lib/order-ship.ts");
  assert(single.includes("markOrderShipped(") && bulk.includes("markOrderShipped("), "both routes ship through one function");
  assert(!single.includes("sendOrderShippedEmail") && !bulk.includes("sendOrderShippedEmail"), "only that function emails");
  assert(bulk.includes('requireAdminApi("shop.orders")'), "bulk shipping needs the orders permission");
  const claim = lib.indexOf("claimed.count === 0");
  assert(lib.includes("status: order.status") && claim > 0 && claim < lib.indexOf("void sendOrderShippedEmail("), "the email waits for the one winning write");
}

function labels() {
  const order: LabelOrder = {
    id: "ckorder0001",
    orderNumber: "PA-1",
    shippingMethodKind: "CARRIER_GIG",
    guestName: "Guest Name",
    guestPhone: "0800",
    addressSnapshot: {
      firstName: "Ada",
      lastName: "Obi",
      phone: "0803",
      line1: "4 Broad Street",
      line2: "Flat 2",
      city: "Lagos",
      state: "Lagos",
      postalCode: "100001",
      country: "NG",
    },
    address: null,
    user: null,
  };
  const label = buildOrderLabel(order);
  assert(label.ok && label.recipient === "Ada Obi" && label.phone === "0803", "name and phone come from the saved address");
  assert(label.lines.join("|") === "4 Broad Street|Flat 2|Lagos|100001|Nigeria", `full address (got ${label.lines.join("|")})`);
  assert(!buildOrderLabel({ ...order, shippingMethodKind: "PICKUP" }).ok, "collection orders have no label");
  assert(!buildOrderLabel({ ...order, shippingMethodKind: null, addressSnapshot: { pickup: true, city: "Lagos" } }).ok, "nor older ones marked pickup");
  assert(!buildOrderLabel({ ...order, addressSnapshot: null }).ok, "no address, no label");
  const office = buildOrderLabel({ ...order, addressSnapshot: { firstName: "Ada", dispatchPickup: true, dispatchOffice: "GIG Wuse", city: "Abuja" } });
  assert(office.ok && office.lines[0] === "Collects at dispatch office: GIG Wuse", "a dispatch office is named");
  assert(parseLabelIds("ckorder0001,ckorder0001, ../x ,ckorder0002").join() === "ckorder0001,ckorder0002", "ids are checked and not repeated");
  assert(src("src/app/(admin)/admin/orders/labels/page.tsx").includes('requireAdminApi("shop.orders")'), "labels need the orders permission");
}

function store() {
  const now = new Date("2026-12-18T09:00:00Z");
  const row = (o: Partial<IssueRow>): IssueRow => ({ itemId: "a", qty: 1, at: now, unit: "yard", categoryName: "General", ...o });

  const chart = buildIssuedChart(
    [
      row({ qty: 2.5 }),
      row({ qty: 4, unit: "Yards", at: new Date("2026-12-18T07:00:00Z") }),
      row({ qty: 3, at: new Date("2026-12-07T10:00:00Z") }),
      row({ qty: 50, at: new Date("2026-12-06T10:00:00Z") }),
      // 23:30 UTC on the 16th is already the 17th in Lagos.
      row({ qty: 7, at: new Date("2026-12-16T23:30:00Z") }),
      row({ qty: 9, unit: "piece" }),
    ],
    ["General"],
    now,
  );
  assert(chart.days.length === 12 && chart.days[0]!.key === "2026-12-07" && chart.days[11]!.key === "2026-12-18", "twelve days, today last");
  assert(chart.days[11]!.qty === 6.5, "a day adds its yards, however they were typed");
  assert(chart.days[10]!.qty === 7 && chart.days[9]!.qty === 0, "days are Lagos days");
  assert(chart.total === 16.5 && chart.unit === "yard", "older rows and other units are not added");
  assert(chart.otherUnitIssues === 1, "and the other unit is owned up to");

  const pieces = buildIssuedChart([row({ unit: "cone" }), row({ unit: "piece" }), row({ unit: "piece" })], ["General"], now);
  assert(pieces.unit === "piece" && !pieces.isFabric, "no yards: the most common unit, and not called fabric");
  const named = buildIssuedChart([row({ qty: 5, unit: "metre", categoryName: "Fabrics" }), row({ qty: 8 })], ["Fabrics", "General"], now);
  assert(named.unit === "metre" && named.total === 5 && named.isFabric, "a fabric category is the only fabric when there is one");
  assert(buildIssuedChart([], [], now).total === 0, "nothing issued is an empty chart, not an error");
  assert(normaliseUnit(" YDS ") === "yard" && normaliseUnit("Rolls") === "roll", "units are tidied");

  const item = (id: string, onHand: number) => ({ id, name: id, unit: "yard", onHand });
  const used = (itemId: string, qty: number, at = new Date("2026-12-10T09:00:00Z")) => ({ itemId, qty, at });
  const low = buildRunningLow(
    [item("just", 14), item("under", 13.9), item("gone", 0), item("minus", -2), item("idle", 0), item("old", 1)],
    [used("just", 30), used("under", 30), used("gone", 3), used("minus", 3), used("old", 90, new Date("2026-11-01T09:00:00Z"))],
    now,
  );
  assert(low.map((l) => l.id).join() === "gone,minus,under", `low is under 14 days at 30-day use, emptiest first (got ${low.map((l) => l.id).join()})`);
  assert(low[0]!.daysLeft === 0 && low[1]!.daysLeft === 0, "nothing on the shelf is 0 days");

  const page = src("src/components/admin/store/StoreMorningClient.tsx");
  assert(!page.includes("Low-stock alerts are the wrong signal"), "the intro no longer argues with the panel");
  for (const kept of ["Needed and not in the store", "Yesterday", "On hand"]) assert(page.includes(kept), `${kept} is still there`);
}

function attendance() {
  const rt = "09:00";
  // Friday 18 December 2026, two hours after work starts. Built from the rule itself, so the
  // test gives the same answer whatever time zone this machine is in.
  const today = "2026-12-18";
  const at = (day: string, minutes: number) => new Date(resumptionAt(day, rt).getTime() + minutes * 60_000);
  const now = at(today, 120);
  const staff = { freelancer: false, active: true, createdAt: new Date("2026-01-05T09:00:00Z") };
  const check = (day: string, clockIn: Date | null, person = staff, when = now) =>
    dayStatus({ day, now: when, resumptionTime: rt, clockIn, person });

  assert(check(today, at(today, 0)).status === "on_time", "in on the dot is on time");
  assert(check(today, at(today, 1)).status === "late", "a minute after is late");
  assert(check("2026-12-17", null).status === "absent", "a past working day with no clock-in is absent");
  assert(check(today, null).status === "absent", "today is absent once work has started");
  assert(check(today, null, staff, at(today, -30)).reason === "not_yet", "but not before");
  assert(check("2026-12-19", null).reason === "future", "tomorrow is blank");
  assert(check("2026-12-13", null).reason === "day_off", "Sunday is blank");
  assert(check("2026-12-17", null, { ...staff, freelancer: true }).reason === "freelancer", "a freelancer is never absent");
  assert(check("2026-12-17", null, { ...staff, active: false }).reason === "not_active", "nor someone who has left");
  const added = { ...staff, createdAt: at("2026-12-16", 180) };
  assert(check("2026-12-15", null, added).reason === "before_start", "days before they were added are blank");
  assert(check("2026-12-16", null, added).reason === "before_start", "and the day itself, if added after work started");
  assert(check("2026-12-17", null, added).status === "absent", "the next day counts");

  assert(gridRange("week", today).from === "2026-12-14" && gridRange("week", "2026-12-20").from === "2026-12-14", "weeks start on Monday");
  assert(gridRange("month", "2028-02-10").to === "2028-02-29", "months end on the right day");
  assert(addDays("2026-12-31", 1) === "2027-01-01", "days roll over the year");
  assert(parseDayKey("2026-02-30") === null && parseDayKey("x") === null && parseDayKey(today) === today, "only real dates");

  const person = (id: string, name: string, over: Partial<GridPerson> = {}): GridPerson => ({ id, name, department: "Tailoring", ...staff, ...over });
  const log = (staffId: string, day: string, minutes: number, hours: number | null): GridLog => {
    const clockIn = at(day, minutes);
    return { staffId, date: new Date(`${day}T00:00:00Z`), clockIn, clockOut: hours == null ? null : new Date(clockIn.getTime() + hours * 3_600_000), totalHours: hours };
  };
  const input = {
    view: "week" as const,
    day: today,
    now,
    resumptionTime: rt,
    people: [person("b", "Bola"), person("a", "=Ada"), person("f", "Femi", { freelancer: true })],
    logs: [log("a", "2026-12-14", -5, 8.25), log("a", "2026-12-15", 20, null), log("a", "2026-12-16", 0, 8)],
  };
  const grid = buildAttendanceGrid(input);
  assert(grid.days.map((d) => d.weekday).join() === "Mon,Tue,Wed,Thu,Fri,Sat", "Monday to Saturday");
  assert(grid.next === null && grid.prev === "2026-12-07" && grid.isCurrent, "no going past this week");
  const ada = grid.rows.find((r) => r.id === "a")!;
  assert(ada.onTime === 2 && ada.late === 1 && ada.absent === 2, `counts (got ${ada.onTime}/${ada.late}/${ada.absent})`);
  assert(ada.hours === 16.3 && ada.openDays === 1, "a day with no clock-out is counted apart from the hours");
  const femi = grid.rows.find((r) => r.id === "f")!;
  assert(femi.absent === 0 && femi.cells.every((c) => c.status === "none"), "the freelancer's row stays blank");
  assert(grid.rows.every((r) => r.cells.every((c) => cellText(c).length > 0)), "every cell says something in words");

  const sunday = buildAttendanceGrid({ ...input, logs: [...input.logs, log("a", "2026-12-20", 0, 4)], now: at("2026-12-20", 600) });
  assert(sunday.days.length === 7, "a worked Sunday gets its column");
  const month = buildAttendanceGrid({ ...input, view: "month", day: "2026-11-30" });
  assert(month.title === "November 2026" && month.next === "2026-12-01" && month.prev === "2026-10-01", "months step one at a time");

  assert(spreadsheetSafe("=1+1") === "'=1+1" && spreadsheetSafe("@x") === "'@x" && spreadsheetSafe("Ada") === "Ada", "formulas are made plain text");
  const out = attendanceExport(grid);
  assert(out.rows.some((r) => r[0] === "'=Ada"), "names are guarded in the export");
  assert(out.rows.every((r) => r.length === out.headers.length), "every row fills every column");

  assert(src("src/app/api/attendance/grid/route.ts").includes('requireAdminApi("attendance")'), "the grid needs the attendance permission");
  const own = src("src/app/api/staff/attendance-history/route.ts");
  assert(own.includes("resolveStaffPortalUser") && own.includes("staffId: staff.id }"), "staff see only their own days");
}

shipping();
labels();
store();
attendance();
console.log("OK test-dashboard-features");
