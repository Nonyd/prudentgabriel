import Link from "next/link";
import Image from "next/image";
import { getOfferingTypeLabel } from "@/lib/consultation-types";
import type { BespokeStage, LoyaltyTier, StageUpdate } from "@prisma/client";
import { Calendar, Check, ChevronRight, Package, Ruler } from "lucide-react";
import type { ClientStep } from "@/lib/atelier/pipeline";
import { ProductCard } from "@/components/common/ProductCard";
import { ShareYourStoryCard } from "@/components/account/ShareYourStoryCard";
import { CommissionStageBar } from "@/components/account/CommissionStageBar";
import { TIER_LABELS } from "@/lib/loyalty";
import { formatDate } from "@/lib/utils";
import { formatBespokeBook } from "@/lib/atelier-fx";
import { cn } from "@/lib/utils";
import { rtwTrackerStatusLabel } from "@/lib/rtw-tracker";
import type { ProductListItem } from "@/types/product";

export type DashboardState =
  | "new_client"
  | "has_consultation"
  | "has_active_order"
  | "returning_client";

type RtwOrder = {
  id: string;
  createdAt: Date;
  total: number;
  status: string;
  items: Array<{
    size: string | null;
    product: {
      name: string;
      images: Array<{ url: string }>;
    };
  }>;
};

type BespokeOrder = {
  id: string;
  orderRef: string;
  outfitDescription: string | null;
  deliveryDate: Date | null;
  currentStage: BespokeStage;
  /** Her order's real steps (clientSteps). */
  steps?: ClientStep[];
  trackingToken: string;
  balance: number;
  currency?: string | null;
  fxRateLocked?: number | null;
  fxGbpRateLocked?: number | null;
  fxRateSource?: string | null;
  fxRateFetchedAt?: Date | null;
  fxRateStale?: boolean | null;
  stageHistory: StageUpdate[];
  consultationId?: string | null;
  occasionDetails?: string | null;
  occasionType?: string | null;
  outfitBrief?: string | null;
  sessionNotes?: string | null;
  moodboardImages?: string[];
  consultation?: { bookingNumber: string } | null;
};

type Consultation = {
  id: string;
  status: string;
  createdAt: Date;
  confirmedDate: Date | null;
  confirmedTime: string | null;
  preferredDate1: Date | null;
  description: string;
  consultant: { name: string | null } | null;
  offering: { sessionType: string | null; deliveryMode: string | null } | null;
};

type ConsultationMoodboard = {
  id: string;
  confirmedDate: Date | null;
  offeringType: string | null;
  moodboardImages: string[];
  moodboardNotes: string | null;
};

type Measurements = {
  bust: number | null;
  waist: number | null;
  hips: number | null;
  dressLength: number | null;
  updatedAt: Date;
} | null;

type EventDate = {
  id: string;
  label: string;
  date: Date;
};

export type AccountDashboardProps = {
  firstName: string;
  today: string;
  tier: LoyaltyTier;
  points: number;
  /** Naira still to spend this year to reach the next tier. */
  toNext: number;
  nextTier: LoyaltyTier | null;
  progressPct: number;
  perks: string[];
  rtwActiveCount: number;
  bespokeActiveCount: number;
  balanceDue: number;
  balanceDueLabel: string | null;
  memberSince: Date;
  dashboardState: DashboardState;
  styleProfileComplete: boolean;
  stylePreferences: {
    silhouettes: string[];
    colors: string[];
    occasions: string[];
  };
  rtwOrders: RtwOrder[];
  activeBespoke: BespokeOrder | undefined;
  upcomingConsultation: Consultation | null;
  consultations: Consultation[];
  consultationMoodboards: ConsultationMoodboard[];
  measurements: Measurements;
  eventDates: EventDate[];
  personalizedPicks: ProductListItem[];
  testimonialCard?: "write" | "pending" | null;
};

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatMemberSince(createdAt: Date): {
  duration: string;
  dateLabel: string;
  isNew: boolean;
} {
  const now = new Date();
  const months =
    (now.getFullYear() - createdAt.getFullYear()) * 12 + (now.getMonth() - createdAt.getMonth());

  const dateLabel = createdAt.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  if (months < 1) {
    return { duration: "New member", dateLabel, isNew: true };
  }
  if (months < 12) {
    return {
      duration: `${months} month${months === 1 ? "" : "s"}`,
      dateLabel,
      isNew: false,
    };
  }
  const years = Math.floor(months / 12);
  return {
    duration: `${years} year${years === 1 ? "" : "s"}`,
    dateLabel,
    isNew: false,
  };
}

function formatConsultationWhen(c: Consultation): string {
  const date = c.confirmedDate ?? c.preferredDate1 ?? c.createdAt;
  const dayLabel = formatDate(date);
  if (c.confirmedTime) return `${dayLabel} · ${c.confirmedTime}`;
  return dayLabel;
}

function sessionLabel(c: Consultation): string {
  const mode = c.offering?.deliveryMode?.replace(/_/g, " ") ?? "Consultation";
  const type = c.offering?.sessionType?.replace(/_/g, " ") ?? "";
  if (c.consultant?.name) {
    return `${mode} with ${c.consultant.name}`;
  }
  return type || mode;
}

function coverFor(o: BespokeOrder): string | null {
  if (o.moodboardImages?.[0]) return o.moodboardImages[0];
  for (let i = o.stageHistory.length - 1; i >= 0; i--) {
    const img = o.stageHistory[i].images?.[0];
    if (img) return img;
  }
  return null;
}

function Section({
  title,
  action,
  children,
  className,
  delay,
}: {
  title: string;
  action?: { href: string; label: string };
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <section
      className={cn("calm-account-card calm-account-rise flex flex-col gap-3 p-5 md:px-6", className)}
      style={delay != null ? ({ "--d": `${delay}s` } as React.CSSProperties) : undefined}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="calm-account-h2">{title}</h2>
        {action ? (
          <Link
            href={action.href}
            className="shrink-0 font-sans text-[14px] text-nut underline-offset-4 hover:text-choc hover:underline dark:text-sand"
          >
            {action.label}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function EmptyNote({
  icon: Icon,
  title,
  message,
  actionHref,
  actionLabel,
}: {
  icon: typeof Package;
  title: string;
  message: string;
  actionHref: string;
  actionLabel: string;
}) {
  return (
    <div className="flex flex-col items-start gap-2 py-2">
      <Icon className="h-7 w-7 text-sand" strokeWidth={1.25} aria-hidden />
      <p className="font-display text-[20px] leading-snug text-choc dark:text-cream">{title}</p>
      <p className="max-w-sm font-sans text-[14px] text-text-mid">{message}</p>
      <Link href={actionHref} className="calm-account-btn-ghost mt-1 min-h-[40px] px-4 text-[14px]">
        {actionLabel}
      </Link>
    </div>
  );
}

/** Prudent Points: the chocolate card. */
function PointsCard({
  tier,
  points,
  toNext,
  nextTier,
  progressPct,
  perks,
  member,
}: {
  tier: LoyaltyTier;
  points: number;
  toNext: number;
  nextTier: LoyaltyTier | null;
  progressPct: number;
  perks: string[];
  member: ReturnType<typeof formatMemberSince>;
}) {
  return (
    <section
      className="calm-account-dark calm-account-rise flex flex-col px-6 py-5"
      style={{ "--d": "0.14s" } as React.CSSProperties}
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-sans text-[14px] text-cream">Prudent Points</p>
        <p className="font-sans text-[12px] text-sand">{TIER_LABELS[tier]} member</p>
      </div>
      <p className="mt-1 font-display text-[40px] font-semibold leading-none">{points.toLocaleString()}</p>
      {nextTier ? (
        <>
          <div
            className="mt-4 h-2 overflow-hidden rounded-full bg-[rgba(247,242,236,0.2)]"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progressPct)}
            aria-label={`Progress to ${TIER_LABELS[nextTier]}`}
          >
            <span className="calm-progress block h-full rounded-full bg-gold" style={{ width: `${progressPct}%` }} />
          </div>
          <p className="mt-2 font-sans text-[13px] text-cream">
            ₦{Math.round(toNext).toLocaleString("en-NG")} more this year to reach {TIER_LABELS[nextTier]}
          </p>
        </>
      ) : (
        <p className="mt-3 font-sans text-[13px] text-cream">You are at our highest tier.</p>
      )}
      {perks.length > 0 ? (
        <ul className="mt-4 space-y-1.5 border-t border-[rgba(247,242,236,0.16)] pt-3">
          {perks.slice(0, 3).map((perk) => (
            <li key={perk} className="flex items-center gap-2 font-sans text-[13px] text-cream">
              <Check className="h-3.5 w-3.5 shrink-0 text-gold" strokeWidth={2} aria-hidden />
              {perk}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
        <span className="font-sans text-[12px] text-sand">
          {member.isNew ? "New member" : `Member for ${member.duration}`} · since {member.dateLabel}
        </span>
        <Link
          href="/account/loyalty"
          className="inline-flex min-h-[36px] items-center rounded-full border border-[rgba(247,242,236,0.35)] px-4 font-sans text-[13px] text-cream transition-colors hover:border-gold hover:text-gold"
        >
          Points and wallet
        </Link>
      </div>
    </section>
  );
}

/** What she owes, or that she owes nothing. */
function BalanceCard({
  balanceDue,
  balanceDueLabel,
  payHref,
  activeTitle,
}: {
  balanceDue: number;
  balanceDueLabel: string | null;
  payHref: string;
  activeTitle: string | null;
}) {
  return (
    <section
      className="calm-account-card calm-account-rise flex flex-col px-6 py-5"
      style={{ "--d": "0.1s" } as React.CSSProperties}
    >
      {balanceDue > 0 ? (
        <>
          <p className="font-sans text-[14px] text-text-mid">
            {activeTitle && balanceDueLabel && !balanceDueLabel.includes("commissions")
              ? `Balance on your ${activeTitle.toLowerCase()}`
              : "Balance to pay"}
          </p>
          <p className="mt-1 font-display text-[38px] font-semibold leading-none text-choc dark:text-cream">
            {balanceDueLabel ?? "Due"}
          </p>
          <p className="mt-1.5 font-sans text-[14px] text-text-mid">Due before your piece is delivered</p>
          <div className="mt-auto pt-4">
            <Link href={payHref} className="calm-account-btn">
              Pay balance
            </Link>
          </div>
        </>
      ) : (
        <div className="flex items-center gap-4 py-2">
          <span className="calm-account-pop flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-success text-white">
            <Check className="h-6 w-6" strokeWidth={2.5} aria-hidden />
          </span>
          <div>
            <p className="font-display text-[26px] font-semibold leading-tight text-success">Nothing to pay</p>
            <p className="mt-0.5 font-sans text-[14px] text-text-mid">You have no balance outstanding.</p>
          </div>
        </div>
      )}
    </section>
  );
}

/** Her commission, picture first, with its stage bar. */
function CommissionHero({ order }: { order: BespokeOrder }) {
  const cover = coverFor(order);
  const lastStage = order.stageHistory[order.stageHistory.length - 1];
  const title = order.outfitDescription?.trim().slice(0, 80) || "Your commission";
  return (
    <section
      className="calm-account-card calm-account-lift calm-account-rise relative flex flex-col gap-5 p-5 sm:flex-row sm:p-6"
      style={{ "--d": "0.05s" } as React.CSSProperties}
    >
      <div className="relative h-[200px] w-full shrink-0 overflow-hidden rounded-[14px] sm:w-[180px]">
        {cover ? (
          <Image src={cover} alt="" fill className="object-cover" sizes="(max-width:640px) 100vw, 180px" unoptimized />
        ) : (
          <div className="calm-account-swatch h-full w-full" aria-hidden />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <Link
            href={`/account/orders/bespoke/${order.id}`}
            className="min-w-0 font-display text-[30px] font-semibold leading-tight text-choc outline-none after:absolute after:inset-0 after:content-[''] dark:text-cream"
          >
            {title}
          </Link>
          {order.deliveryDate ? (
            <span className="font-sans text-[14px] text-text-mid">Ready by {formatDate(order.deliveryDate)}</span>
          ) : null}
        </div>
        <p className="calm-account-label -mt-2">{order.orderRef}</p>
        <CommissionStageBar
          steps={order.steps}
          currentStage={order.currentStage}
          doneStages={order.stageHistory.map((h) => h.stage)}
        />
        {lastStage?.notes ? (
          <p className="calm-account-inset px-4 py-3 font-sans text-[14px] text-ink dark:text-cream">
            <span className="text-text-mid">Latest from the workroom · </span>
            {lastStage.notes}
          </p>
        ) : null}
        <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
          {order.balance > 0 ? (
            <span className="font-sans text-[14px] text-wine dark:text-cream">
              {formatBespokeBook(order.balance, order)} to pay
            </span>
          ) : null}
          {order.consultationId ? (
            <Link
              href={`/account/orders/bespoke/${order.id}`}
              className="relative z-[1] font-sans text-[14px] text-nut underline-offset-4 hover:underline dark:text-sand"
            >
              Your brief and mood board
            </Link>
          ) : null}
          <Link
            href={`/track/${order.trackingToken}`}
            target="_blank"
            className="relative z-[1] font-sans text-[14px] text-nut underline-offset-4 hover:underline dark:text-sand"
          >
            Share tracking
          </Link>
          <Link
            href="/account/orders?tab=bespoke"
            className="relative z-[1] font-sans text-[14px] text-nut underline-offset-4 hover:underline dark:text-sand"
          >
            All commissions
          </Link>
          <span className="pill-chevron ml-auto" aria-hidden>
            <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
          </span>
        </div>
      </div>
    </section>
  );
}

function MeasurementsCard({ measurements }: { measurements: Measurements }) {
  return (
    <Section title="Measurements" action={{ href: "/account/measurements", label: "View all" }}>
      {!measurements ? (
        <EmptyNote
          icon={Ruler}
          title="Your measurements, kept safe"
          message="Add them once and we will have them ready for every piece."
          actionHref="/account/measurements"
          actionLabel="Add measurements"
        />
      ) : (
        <>
          <dl className="grid grid-cols-4 gap-2">
            {(
              [
                ["Bust", measurements.bust],
                ["Waist", measurements.waist],
                ["Hips", measurements.hips],
                ["Length", measurements.dressLength],
              ] as const
            ).map(([label, val]) => (
              <div key={label}>
                <dt className="font-sans text-[13px] text-text-mid">{label}</dt>
                <dd className="mt-0.5 font-display text-[26px] leading-none text-choc dark:text-cream">
                  {val != null ? `${val}"` : "—"}
                </dd>
              </div>
            ))}
          </dl>
          <p className="font-sans text-[13px] text-text-light">Updated {formatDate(measurements.updatedAt)}</p>
        </>
      )}
    </Section>
  );
}

function EventsCard({ eventDates }: { eventDates: EventDate[] }) {
  return (
    <Section title="Your dates" action={{ href: "/account/settings", label: "Add a date" }}>
      {eventDates.length === 0 ? (
        <EmptyNote
          icon={Calendar}
          title="Save your important dates"
          message="We will remind you 60, 30 and 14 days before, so you are dressed for the moment."
          actionHref="/account/settings"
          actionLabel="Add a date"
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {eventDates.map((ev) => {
            const days = Math.ceil((ev.date.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
            return (
              <li key={ev.id} className="calm-account-inset flex items-center gap-3 px-3 py-2.5">
                <div className="flex h-12 w-11 shrink-0 flex-col items-center justify-center rounded-[10px] border border-sand bg-bg-card">
                  <span className="font-display text-[20px] leading-none text-choc dark:text-cream">
                    {ev.date.getDate()}
                  </span>
                  <span className="mt-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-text-light">
                    {ev.date.toLocaleString("en", { month: "short" })}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-sans text-[15px] text-ink dark:text-cream">{ev.label}</p>
                  <p className="font-sans text-[13px] text-text-mid">{days} days away</p>
                </div>
                {days <= 60 ? (
                  <Link
                    href="/consultation"
                    className="shrink-0 font-sans text-[13px] text-nut underline-offset-4 hover:underline dark:text-sand"
                  >
                    Book a consultation
                  </Link>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

function StyleCard({
  complete,
  preferences,
}: {
  complete: boolean;
  preferences: AccountDashboardProps["stylePreferences"];
}) {
  const chips = [...preferences.silhouettes, ...preferences.colors, ...preferences.occasions].slice(0, 6);
  return (
    <Section title="Style profile" action={{ href: "/account/style-profile", label: complete ? "Edit" : "Complete" }}>
      {!complete || chips.length === 0 ? (
        <p className="font-sans text-[14px] text-text-mid">
          Tell us what you love and we will choose pieces for you.{" "}
          <Link href="/account/style-profile" className="text-nut underline underline-offset-4 dark:text-sand">
            Complete your style profile
          </Link>
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {chips.map((chip) => (
            <span key={chip} className="calm-chip" data-tone="neutral">
              {chip}
            </span>
          ))}
        </div>
      )}
    </Section>
  );
}

function RecentOrdersCard({ rtwOrders }: { rtwOrders: RtwOrder[] }) {
  return (
    <Section title="Recent orders" action={{ href: "/account/orders?tab=rtw", label: "All orders" }}>
      <ul className="flex flex-col gap-2">
        {rtwOrders.slice(0, 3).map((o) => {
          const item = o.items[0];
          const img = item?.product.images[0]?.url;
          return (
            <li key={o.id} className="calm-account-row min-h-[60px] py-2 pl-2.5">
              <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full bg-sand/30">
                {img ? (
                  <Image src={img} alt="" fill className="object-cover object-top" sizes="44px" unoptimized />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-text-light">
                    <Package className="h-4 w-4" strokeWidth={1.5} aria-hidden />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <Link
                  href={`/account/orders/${o.id}`}
                  className="block truncate font-sans text-[15px] text-ink outline-none after:absolute after:inset-0 after:rounded-[40px] after:content-[''] dark:text-cream"
                >
                  {item?.product.name ?? "Order"}
                </Link>
                <p className="font-sans text-[13px] text-text-mid">{formatDate(o.createdAt)}</p>
              </div>
              <span className="calm-chip shrink-0" data-tone={o.status === "DELIVERED" ? "done" : "neutral"}>
                {rtwTrackerStatusLabel(o.status)}
              </span>
              <span className="pill-chevron shrink-0" aria-hidden>
                <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
              </span>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

export function AccountDashboard({
  firstName,
  today,
  tier,
  points,
  toNext,
  nextTier,
  progressPct,
  perks,
  bespokeActiveCount,
  balanceDue,
  balanceDueLabel,
  memberSince,
  dashboardState,
  styleProfileComplete,
  stylePreferences,
  rtwOrders,
  activeBespoke,
  upcomingConsultation,
  consultationMoodboards = [],
  measurements,
  eventDates,
  personalizedPicks,
  testimonialCard = null,
}: AccountDashboardProps) {
  const greeting = getGreeting();
  const member = formatMemberSince(memberSince);
  const showPicks =
    dashboardState !== "new_client" || styleProfileComplete || personalizedPicks.length > 0;
  const activeTitle = activeBespoke?.outfitDescription?.trim().slice(0, 60) || null;
  const nowLabel = activeBespoke?.steps
    ?.filter((s) => s.status === "ACTIVE")
    .map((s) => s.label)
    .join(" · ");
  const payHref =
    activeBespoke && activeBespoke.balance > 0 && balanceDueLabel && !balanceDueLabel.includes("commissions")
      ? `/account/orders/bespoke/${activeBespoke.id}/pay`
      : "/account/orders?tab=bespoke";

  const lede = activeBespoke
    ? nowLabel
      ? `Your ${(activeTitle ?? "commission").toLowerCase()} is with us: ${nowLabel.toLowerCase()} now.`
      : `Your ${(activeTitle ?? "commission").toLowerCase()} is with the atelier.`
    : upcomingConsultation
      ? `Your consultation is on ${formatConsultationWhen(upcomingConsultation)}.`
      : today;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <header className="calm-account-rise flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <h1 className="calm-account-title text-[clamp(34px,4.4vw,46px)]">
            {dashboardState === "returning_client" ? "Welcome back" : greeting}, <em>{firstName}</em>.
          </h1>
          <p className="calm-account-lede">{lede}</p>
          {bespokeActiveCount > 1 ? (
            <p className="mt-1 font-sans text-[14px] text-text-mid">
              {bespokeActiveCount} commissions are being made.{" "}
              <Link href="/account/orders?tab=bespoke" className="text-nut underline underline-offset-4 dark:text-sand">
                See them all
              </Link>
            </p>
          ) : null}
        </div>
        <Link href="/consultation" className="calm-account-btn-ghost shrink-0 self-start sm:self-auto">
          Book a consultation
        </Link>
      </header>

      {activeBespoke ? <CommissionHero order={activeBespoke} /> : null}

      {dashboardState === "new_client" ? (
        <section
          className="calm-account-card calm-account-rise px-6 py-8 md:px-8"
          style={{ "--d": "0.05s" } as React.CSSProperties}
        >
          <h2 className="font-display text-[30px] font-semibold leading-tight text-choc dark:text-cream">
            Welcome to the atelier, {firstName}.
          </h2>
          <p className="mt-3 max-w-2xl font-display text-[22px] italic leading-relaxed text-text-mid">
            Every great piece begins with a conversation. We design entirely around you.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <Link href="/consultation" className="calm-account-btn">
              Begin your commission
            </Link>
            <Link href="/rtw" className="calm-account-btn-ghost">
              Browse the collection
            </Link>
          </div>
        </section>
      ) : null}

      {dashboardState === "returning_client" ? (
        <section
          className="calm-account-card calm-account-rise flex flex-col gap-4 px-6 py-6 sm:flex-row sm:items-center md:px-8"
          style={{ "--d": "0.05s" } as React.CSSProperties}
        >
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[26px] font-semibold leading-tight text-choc dark:text-cream">
              Ready for something new?
            </h2>
            <p className="mt-1 font-sans text-[15px] text-text-mid">
              It has been a while since your last commission.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Link href="/consultation" className="calm-account-btn">
              Begin a new commission
            </Link>
            <Link href="/rtw" className="calm-account-btn-ghost">
              Browse the collection
            </Link>
          </div>
        </section>
      ) : null}

      {upcomingConsultation ? (
        <section
          className="calm-account-card calm-account-lift calm-account-rise relative flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center"
          style={{ "--d": "0.08s" } as React.CSSProperties}
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#efe5da] text-choc dark:bg-sand/20 dark:text-cream">
            <Calendar className="h-5 w-5" strokeWidth={1.75} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-sans text-[14px] text-text-mid">Your next consultation</p>
            <Link
              href={`/account/consultations/${upcomingConsultation.id}`}
              className="block font-display text-[24px] font-semibold leading-tight text-choc outline-none after:absolute after:inset-0 after:content-[''] dark:text-cream"
            >
              {formatConsultationWhen(upcomingConsultation)}
            </Link>
            <p className="mt-0.5 font-sans text-[14px] capitalize text-text-mid">
              {sessionLabel(upcomingConsultation).toLowerCase()}
            </p>
            {upcomingConsultation.description ? (
              <p className="mt-1 line-clamp-2 font-sans text-[14px] italic text-text-mid">
                &ldquo;{upcomingConsultation.description.slice(0, 120)}
                {upcomingConsultation.description.length > 120 ? "…" : ""}&rdquo;
              </p>
            ) : null}
          </div>
          <span className="pill-chevron hidden shrink-0 sm:inline-flex" aria-hidden>
            <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
          </span>
        </section>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <BalanceCard
          balanceDue={balanceDue}
          balanceDueLabel={balanceDueLabel}
          payHref={payHref}
          activeTitle={activeTitle}
        />
        <PointsCard
          tier={tier}
          points={points}
          toNext={toNext}
          nextTier={nextTier}
          progressPct={progressPct}
          perks={perks}
          member={member}
        />
      </div>

      {testimonialCard ? <ShareYourStoryCard status={testimonialCard} /> : null}

      {consultationMoodboards.length > 0 ? (
        <Section title="Your mood board" action={{ href: "/account/moodboards", label: "All mood boards" }}>
          {consultationMoodboards.map((board) => (
            <div key={board.id} className="border-t border-sand/60 pt-4 first:border-t-0 first:pt-0">
              <p className="font-sans text-[14px] text-text-mid">
                Consultation {board.confirmedDate ? formatDate(board.confirmedDate) : "(recent)"} ·{" "}
                {getOfferingTypeLabel(board.offeringType)}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {board.moodboardImages.map((url) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="relative aspect-[4/5] overflow-hidden rounded-[10px] border border-sand"
                  >
                    <Image src={url} alt="" fill className="object-cover" sizes="(max-width:640px) 50vw, 200px" unoptimized />
                  </a>
                ))}
              </div>
              {board.moodboardNotes ? (
                <p className="mt-3 font-sans text-[14px] italic text-text-mid">&ldquo;{board.moodboardNotes}&rdquo;</p>
              ) : null}
            </div>
          ))}
        </Section>
      ) : null}

      <div className="grid gap-5 md:grid-cols-2">
        {rtwOrders.length > 0 ? <RecentOrdersCard rtwOrders={rtwOrders} /> : null}
        <MeasurementsCard measurements={measurements} />
        <StyleCard complete={styleProfileComplete} preferences={stylePreferences} />
        {dashboardState === "has_active_order" ? <EventsCard eventDates={eventDates} /> : null}
      </div>

      {showPicks && personalizedPicks.length > 0 ? (
        <section className="mt-4">
          <h2 className="calm-account-h2 text-[28px]">Picked for you</h2>
          <p className="mt-1 max-w-xl font-sans text-[15px] text-text-mid">
            Chosen from your style profile and what you have ordered before.
          </p>
          {!styleProfileComplete ? (
            <Link
              href="/account/style-profile"
              className="mt-1 inline-flex font-sans text-[14px] text-nut underline-offset-4 hover:underline dark:text-sand"
            >
              Complete your style profile for better picks
            </Link>
          ) : null}
          <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-4">
            {personalizedPicks.map((product) => (
              <ProductCard key={product.id} product={product} compact />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
