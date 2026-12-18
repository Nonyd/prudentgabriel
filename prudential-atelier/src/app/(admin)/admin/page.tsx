import Link from "next/link";
import { BespokeStage, ConsultationStatus, EmploymentType, PaymentStatus } from "@prisma/client";
import {
  CalendarDays,
  ChevronRight,
  Coins,
  Download,
  CreditCard,
  FilePlus2,
  Landmark,
  PackagePlus,
  Receipt,
  Scissors,
  ShoppingBag,
  TrendingUp,
  UserPlus,
} from "lucide-react";
import { auth } from "@/auth";
import { resolveSessionAccess } from "@/lib/admin-auth";
import { deniedAdminRedirect } from "@/lib/admin-route-access";
import { prisma } from "@/lib/prisma";
import { ExecutiveKPICard } from "@/components/admin/ExecutiveKPICard";
import { ExecutiveRevenueChart, type RevenueChartPoint } from "@/components/admin/ExecutiveRevenueChart";
import { avatarTone, formatNGN, getInitials } from "@/lib/utils";
import { getPointRateNGN, outstandingPointsTotal, pointsToNaira } from "@/lib/points";
import { ledgerLines, takingsIn } from "@/lib/finance/takings";

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

function startOfWeek(d: Date): Date {
  const x = new Date(d);
  const day = x.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  x.setDate(x.getDate() + diff);
  x.setHours(0, 0, 0, 0);
  return x;
}

function greetingForHour(h: number): string {
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function greetingDisplayName(name: string | null | undefined, email: string | null | undefined): string {
  const trimmed = name?.trim();
  if (trimmed) return trimmed.replace(/\.$/, "");
  if (email) return email.split("@")[0] ?? "Admin";
  return "Admin";
}

const DAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

export default async function AdminDashboardPage() {
  const session = await auth();
  const now = new Date();
  const dayStart = startOfDay(now);
  const dayEnd = endOfDay(now);
  const weekStart = startOfWeek(now);
  const lastWeekStart = new Date(weekStart);
  lastWeekStart.setDate(lastWeekStart.getDate() - 7);
  const lastWeekEnd = new Date(weekStart.getTime() - 1);
  const inSevenDays = new Date(now);
  inSevenDays.setDate(inSevenDays.getDate() + 7);

  let revenueThisWeek = 0;
  let revenueLastWeek = 0;
  let activeCommissions = 0;
  let nearingDelivery = 0;
  let consultationsThisWeek = 0;
  let consultationsLastWeek = 0;
  let outstandingBalance = 0;
  let outstandingOrders = 0;
  let pointsOutstanding = 0;
  let pointsLiabilityNGN = 0;
  let ordersAdvancedToday = 0;
  let deliveriesToday = 0;
  let paymentsToday = 0;
  let confirmationsPending = 0;
  let bankProofsWaiting = 0;
  let revenueChart: RevenueChartPoint[] = [];
  let attendanceOnClock = 0;
  let attendanceLateOrAbsent = 0;
  const staffRows: {
    name: string;
    initials: string;
    status: "in" | "out";
    time?: string;
    badge: string;
  }[] = [];

  try {
    const chartDays = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(dayStart);
      d.setDate(d.getDate() - (6 - i));
      return d;
    });

    const [
      ledger,
      activeCount,
      nearCount,
      consultBookedWeek,
      consultBookedLastWeek,
      balanceAgg,
      balanceOrders,
      stageLogsToday,
      deliveryTodayCount,
      pendingConfirm,
      staffList,
      bankProofCount,
    ] = await Promise.all([
      // Revenue is payments confirmed, from the ledger (Slice AA) — one read for last week to today.
      ledgerLines(lastWeekStart, new Date(dayEnd.getTime() + 1)),
      prisma.bespokeOrder.count({ where: { currentStage: { not: BespokeStage.DELIVERY } } }),
      prisma.bespokeOrder.count({
        where: {
          currentStage: { not: BespokeStage.DELIVERY },
          deliveryDate: { gte: now, lte: inSevenDays },
        },
      }),
      prisma.consultationBooking.count({ where: { createdAt: { gte: weekStart, lte: dayEnd } } }),
      prisma.consultationBooking.count({ where: { createdAt: { gte: lastWeekStart, lte: lastWeekEnd } } }),
      prisma.bespokeOrder.aggregate({
        where: { currentStage: { not: BespokeStage.DELIVERY }, balance: { gt: 0 } },
        _sum: { balance: true },
      }),
      prisma.bespokeOrder.count({
        where: { currentStage: { not: BespokeStage.DELIVERY }, balance: { gt: 0 } },
      }),
      prisma.activityLog.count({
        where: {
          createdAt: { gte: dayStart, lte: dayEnd },
          description: { contains: "Completed stage", mode: "insensitive" },
        },
      }),
      prisma.bespokeOrder.count({
        where: { deliveryDate: { gte: dayStart, lte: dayEnd } },
      }),
      prisma.consultationBooking.count({
        where: {
          status: ConsultationStatus.PENDING_CONFIRMATION,
          paymentStatus: PaymentStatus.PAID,
        },
      }),
      prisma.staffProfile.findMany({
        where: { isActive: true },
        take: 12,
        include: {
          user: { select: { name: true, email: true } },
          attendanceLogs: {
            where: { date: dayStart },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      }),
      prisma.order.count({ where: { paymentGateway: "BANK_TRANSFER", paymentStatus: PaymentStatus.PENDING } }),
    ]);

    const endOfToday = new Date(dayEnd.getTime() + 1);
    revenueThisWeek = takingsIn(ledger, weekStart, endOfToday).totalNGN;
    revenueLastWeek = takingsIn(ledger, lastWeekStart, weekStart).totalNGN;
    activeCommissions = activeCount;
    nearingDelivery = nearCount;
    consultationsThisWeek = consultBookedWeek;
    consultationsLastWeek = consultBookedLastWeek;
    outstandingBalance = balanceAgg._sum.balance ?? 0;
    outstandingOrders = balanceOrders;
    pointsOutstanding = await outstandingPointsTotal();
    pointsLiabilityNGN = pointsToNaira(pointsOutstanding, await getPointRateNGN());
    ordersAdvancedToday = stageLogsToday;
    deliveriesToday = deliveryTodayCount;
    paymentsToday = takingsIn(ledger, dayStart, endOfToday).totalNGN;
    confirmationsPending = pendingConfirm;
    bankProofsWaiting = bankProofCount;
    revenueChart = chartDays.map((d) => {
      const t = takingsIn(ledger, startOfDay(d), new Date(endOfDay(d).getTime() + 1));
      return { label: DAY_LABELS[d.getDay()], bespoke: t.commissionNGN, rtw: t.rtwNGN, consultations: t.consultationNGN };
    });

    const resumptionSetting = await prisma.siteSetting.findUnique({ where: { key: "hr_resumption_time" } });
    const resumptionTime = resumptionSetting?.value ?? "09:00";
    const [resHour, resMin] = resumptionTime.split(":").map((n) => Number.parseInt(n, 10));
    const resumptionDate = new Date(dayStart);
    resumptionDate.setHours(resHour ?? 9, resMin ?? 0, 0, 0);

    for (const member of staffList) {
      if (member.employmentType === EmploymentType.FREELANCER) continue;
      const log = member.attendanceLogs[0];
      const name = member.user.name ?? member.user.email;
      const isIn = Boolean(log?.clockIn && !log?.clockOut);
      if (isIn) {
        attendanceOnClock += 1;
        const late = log!.clockIn! > resumptionDate && now >= resumptionDate;
        staffRows.push({
          name,
          initials: getInitials(name),
          status: "in",
          time: log!.clockIn!.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
          badge: late ? "Late · " + log!.clockIn!.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : `In · ${log!.clockIn!.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`,
        });
      } else {
        attendanceLateOrAbsent += 1;
        staffRows.push({
          name,
          initials: getInitials(name),
          status: "out",
          badge: "Not in",
        });
      }
    }
  } catch {
    /* DB unavailable */
  }

  const revenueTrendPct =
    revenueLastWeek === 0
      ? revenueThisWeek > 0
        ? 100
        : 0
      : Math.round(((revenueThisWeek - revenueLastWeek) / revenueLastWeek) * 100);
  const consultDelta = consultationsThisWeek - consultationsLastWeek;
  const chartTotal = revenueChart.reduce((a, d) => a + d.bespoke + d.rtw + d.consultations, 0);
  const greeting = greetingForHour(now.getHours());
  const access = session?.user ? await resolveSessionAccess(session) : null;
  // While the Super Admin views as someone, greet that person.
  const viewer = access?.user ?? null;
  const displayName = greetingDisplayName(viewer?.name ?? session?.user?.name, viewer?.email ?? session?.user?.email);
  // The things done most often, as one-tap shortcuts on a phone. Only what this account may open.
  const quickActions = [
    { href: "/admin/clients/new", label: "New client", Icon: UserPlus },
    { href: "/admin/bespoke", label: "Pipeline", Icon: Scissors },
    { href: "/admin/quotations/new", label: "Quotation", Icon: FilePlus2 },
    { href: "/admin/invoices/new", label: "Invoice", Icon: Receipt },
    { href: "/admin/orders", label: "Orders", Icon: ShoppingBag },
    { href: "/admin/payments#transfers", label: "Transfers", Icon: Landmark },
    { href: "/admin/consultations", label: "Bookings", Icon: CalendarDays },
    { href: "/admin/products/new", label: "Add product", Icon: PackagePlus },
  ].filter(
    (a) =>
      access && !deniedAdminRedirect(access.role, a.href.split("#")[0]!, access.actor.email ?? null, access.actor),
  );
  const dateLabel = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  // A calm list of what needs a person today; only lines with something in them, each opening the page that fixes it.
  const needs = [
    {
      n: bankProofsWaiting,
      text: `${bankProofsWaiting} bank transfer${bankProofsWaiting === 1 ? "" : "s"} to check`,
      href: "/admin/payments#transfers",
      tone: "wine" as const,
    },
    {
      n: confirmationsPending,
      text: `${confirmationsPending} paid consultation${confirmationsPending === 1 ? "" : "s"} to confirm`,
      href: "/admin/consultations",
      tone: "needs" as const,
    },
    {
      n: deliveriesToday,
      text: `${deliveriesToday} deliver${deliveriesToday === 1 ? "y" : "ies"} due today`,
      href: "/admin/bespoke",
      tone: "needs" as const,
    },
    {
      n: nearingDelivery,
      text: `${nearingDelivery} commission${nearingDelivery === 1 ? "" : "s"} due within a week`,
      href: "/admin/bespoke",
      tone: "neutral" as const,
    },
    {
      n: outstandingOrders,
      text: `${outstandingOrders} balance${outstandingOrders === 1 ? "" : "s"} still owed · ${formatNGN(outstandingBalance)}`,
      href: "/admin/payments",
      tone: "neutral" as const,
    },
  ].filter((x) => x.n > 0 && (!access || !deniedAdminRedirect(access.role, x.href.split("#")[0]!, access.actor.email ?? null, access.actor)));

  return (
    <div className="space-y-6 lg:space-y-8">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <p className="calm-ops-label">{dateLabel}</p>
          <h1 className="mt-1 font-display text-ink">
            {greeting}, {displayName}.
          </h1>
          <p className="calm-ops-sub">
            {ordersAdvancedToday} orders advanced · {deliveriesToday} delivery scheduled today · {"\u20A6"}
            {Math.round(paymentsToday).toLocaleString("en-NG")} received · {confirmationsPending} confirmations pending
          </p>
        </div>
        <Link href="/admin/reports" className="calm-ops-btn shrink-0 self-start md:self-auto" data-variant="ghost">
          <Download className="h-4 w-4" aria-hidden />
          Download report
        </Link>
      </header>

      {quickActions.length > 0 ? (
        <nav aria-label="Quick actions" className="lg:hidden">
          <p className="calm-ops-label mb-3">Quick actions</p>
          <ul className="grid grid-cols-4 gap-2 sm:gap-3">
            {quickActions.map((a, i) => (
              <li key={a.href}>
                <Link
                  href={a.href}
                  className="calm-ops-kpi h-full !items-center !gap-2 !px-1 !py-3 text-center active:scale-[0.97]"
                >
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-[12px] ${
                      i === 0 ? "bg-wine text-[#f7f2ec]" : "bg-sand/45 text-choc"
                    }`}
                  >
                    <a.Icon className="h-5 w-5" strokeWidth={1.6} aria-hidden />
                  </span>
                  <span className="font-sans text-11px font-medium leading-tight text-choc">{a.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      <div className="admin-kpis grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
        <ExecutiveKPICard
          label="Revenue · This week"
          value={formatNGN(revenueThisWeek)}
          trend={`${Math.abs(revenueTrendPct)}% vs last week`}
          trendUp={revenueTrendPct >= 0 ? true : revenueTrendPct < 0 ? false : null}
          icon={TrendingUp}
          iconBg="bg-sand/40"
        />
        <ExecutiveKPICard
          label="Active commissions"
          value={String(activeCommissions)}
          trend={`${nearingDelivery} nearing delivery`}
          trendUp={null}
          icon={Scissors}
          iconBg="bg-lightbr/30"
        />
        <ExecutiveKPICard
          label="Consultations booked"
          value={String(consultationsThisWeek)}
          trend={consultDelta >= 0 ? `+${consultDelta} this week` : `${consultDelta} this week`}
          trendUp={consultDelta >= 0}
          icon={CalendarDays}
          iconBg="bg-nut/15"
        />
        <ExecutiveKPICard
          label="Outstanding balance"
          value={formatNGN(outstandingBalance)}
          trend={`across ${outstandingOrders} orders`}
          trendUp={null}
          icon={CreditCard}
          iconBg="bg-wine/10"
        />
        <ExecutiveKPICard
          label="Prudent Points liability"
          value={formatNGN(pointsLiabilityNGN)}
          trend={`${pointsOutstanding.toLocaleString()} points outstanding`}
          trendUp={null}
          icon={Coins}
          iconBg="bg-gold/20"
          className="col-span-2 sm:col-span-1"
        />
      </div>

      <section className="calm-ops-card calm-now" aria-labelledby="needs-today">
        <h2 id="needs-today" className="calm-ops-h2">
          Needs you today
        </h2>
        {needs.length === 0 ? (
          <p className="mt-3 font-display text-22px text-success">Nothing waiting. The day is clear.</p>
        ) : (
          <ul className="calm-ops-list mt-4">
            {needs.map((x) => (
              <li key={x.text} className="calm-ops-row" data-clickable="">
                <span className="calm-chip" data-tone={x.tone}>
                  {x.n}
                </span>
                <Link href={x.href} className="calm-ops-stretch min-w-0 flex-1 font-sans text-15px text-ink">
                  {x.text}
                </Link>
                <span className="pill-chevron" aria-hidden>
                  <ChevronRight className="h-4 w-4" />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ExecutiveRevenueChart data={revenueChart} total={chartTotal} />
        </div>

        <div className="calm-ops-card">
          <h2 className="calm-ops-h2">Attendance today</h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-success/10 px-4 py-3">
              <p className="font-display text-28px font-semibold text-ink">{attendanceOnClock}</p>
              <p className="mt-1 font-sans text-13px text-text-mid">On the clock</p>
            </div>
            <div className="rounded-2xl bg-warning/10 px-4 py-3">
              <p className="font-display text-28px font-semibold text-ink">{attendanceLateOrAbsent}</p>
              <p className="mt-1 font-sans text-13px text-text-mid">Late / not in</p>
            </div>
          </div>
          <ul className="mt-5 max-h-64 space-y-3 overflow-y-auto">
            {staffRows.length === 0 ? (
              <li className="font-sans text-sm text-text-mid">No staff records for today.</li>
            ) : (
              staffRows.slice(0, 8).map((row) => (
                <li key={row.name} className="flex items-center gap-3">
                  <span className="calm-avatar" data-tone={avatarTone(row.name)} aria-hidden>
                    {row.initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-sans text-14px text-ink">{row.name}</p>
                  </div>
                  <span className="calm-chip" data-tone={row.status === "in" ? (row.badge.startsWith("Late") ? "needs" : "done") : "wine"}>
                    {row.badge}
                  </span>
                </li>
              ))
            )}
          </ul>
          <Link
            href="/admin/attendance"
            className="calm-ops-btn mt-4"
            data-variant="ghost"
            data-size="sm"
          >
            View all attendance
          </Link>
        </div>
      </div>
    </div>
  );
}
