"use client";

/**
 * Direction A building blocks for the Atelier, People, Catalogue and Commerce
 * setup pages: the page header, figure cards, filter pills, search pill, status
 * chips and the empty note. Styling is Tailwind and the shared atelier-calm
 * classes; calm-catalogue.css only adds hover, press and motion polish.
 */

import Link from "next/link";
import { ArrowLeft, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export type CalmTone = "done" | "needs" | "wine" | "neutral";

const btnBase =
  "calm-catalogue-btn inline-flex min-h-[40px] items-center justify-center gap-2 rounded-full px-5 font-sans text-sm font-medium transition-[background-color,color,border-color,opacity] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lightbr focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

/** Chocolate pill: the one thing to do on the page. */
export const calmBtnPrimary = cn(btnBase, "bg-choc text-cream hover:opacity-90");
/** Outlined pill: everything else. */
export const calmBtnSecondary = cn(btnBase, "border border-sand bg-bg-card text-ink hover:border-nut");
/** Small outlined pill for actions inside a row. */
export const calmBtnSmall =
  "calm-catalogue-btn relative z-[1] inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-full border border-sand bg-bg-card px-3 font-sans text-xs text-ink transition-colors hover:border-nut focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lightbr disabled:cursor-not-allowed disabled:opacity-50";
/** Section label: small uppercase, quiet. */
export const calmLabel = "font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light";
/** A white card. */
export const calmCard = "card-surface rounded-2xl";
/** Inputs inside calm forms: soft pill-ish fields. */
export const calmInput =
  "w-full rounded-xl border border-sand bg-bg-card px-3.5 py-2.5 font-sans text-sm text-ink outline-none transition-colors placeholder:text-text-light focus:border-nut focus-visible:ring-2 focus-visible:ring-lightbr/40";

export function CalmPageHeader({
  back,
  title,
  sub,
  tags,
  actions,
  children,
}: {
  back?: { href: string; label: string };
  title: React.ReactNode;
  sub?: React.ReactNode;
  tags?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {back ? (
          <Link
            href={back.href}
            className="mb-2 inline-flex items-center gap-1.5 rounded-full font-sans text-13px text-text-mid transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lightbr"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            {back.label}
          </Link>
        ) : null}
        <h1 className="font-display text-ink">{title}</h1>
        {sub ? <p className="mt-1.5 font-sans text-sm text-text-mid">{sub}</p> : null}
        {tags ? <div className="mt-2.5 flex flex-wrap items-center gap-2">{tags}</div> : null}
        {children}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

const toneText: Record<CalmTone, string> = {
  done: "text-success",
  needs: "text-warning",
  wine: "text-wine",
  neutral: "text-ink",
};

export type CalmKpi = { label: string; value: React.ReactNode; tone?: CalmTone; hint?: React.ReactNode };

export function CalmKpis({ items, className }: { items: CalmKpi[]; className?: string }) {
  const cols =
    items.length >= 4 ? "lg:grid-cols-4" : items.length === 3 ? "lg:grid-cols-3" : items.length === 2 ? "sm:grid-cols-2" : "";
  return (
    <div className={cn("grid gap-3 sm:grid-cols-2", cols, className)}>
      {items.map((k) => (
        <div key={k.label} className={cn(calmCard, "calm-catalogue-kpi px-5 py-4")}>
          <p className="font-sans text-13px text-text-mid">{k.label}</p>
          <p
            className={cn(
              "mt-1 font-display text-[30px] font-medium leading-none tabular-nums",
              toneText[k.tone ?? "neutral"],
            )}
          >
            {k.value}
          </p>
          {k.hint ? <p className="mt-1.5 font-sans text-xs text-text-light">{k.hint}</p> : null}
        </div>
      ))}
    </div>
  );
}

/** Pill filters; the chosen one is chocolate. */
export function CalmFilters<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { id: T; label: string; count?: number }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.id)}
            className={cn(
              "calm-catalogue-filter inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-4 font-sans text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lightbr",
              on ? "border-choc bg-choc text-cream" : "border-sand bg-bg-card text-ink hover:border-nut",
            )}
          >
            {o.label}
            {o.count !== undefined ? (
              <span className={cn("tabular-nums", on ? "text-cream/70" : "text-text-light")}>{o.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function CalmSearch({
  value,
  onChange,
  placeholder,
  onEnter,
  label,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  onEnter?: () => void;
  label?: string;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "calm-catalogue-search flex min-h-[42px] min-w-[220px] flex-1 items-center gap-2 rounded-full border border-sand bg-bg-card px-4 transition-colors focus-within:border-nut sm:max-w-[320px]",
        className,
      )}
    >
      <Search className="h-4 w-4 shrink-0 text-text-light" aria-hidden />
      <span className="sr-only">{label ?? placeholder}</span>
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onEnter ? (e) => e.key === "Enter" && onEnter() : undefined}
        className="w-full bg-transparent font-sans text-sm text-ink outline-none placeholder:text-text-light"
      />
    </label>
  );
}

export function CalmChip({ tone, children, className }: { tone: CalmTone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("calm-chip whitespace-nowrap", className)} data-tone={tone}>
      {children}
    </span>
  );
}

export function CalmEmpty({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className={cn(calmCard, "flex flex-col items-center gap-3 px-6 py-12 text-center")}>
      <p className="font-display text-[22px] text-ink">{children}</p>
      {action}
    </div>
  );
}

/** Card section with a quiet uppercase label and optional action on the right. */
export function CalmSection({
  title,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn(calmCard, "p-5 sm:p-6", className)}>
      {title || action ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title ? <h2 className={calmLabel}>{title}</h2> : <span />}
          {action}
        </div>
      ) : null}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
