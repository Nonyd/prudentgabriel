/**
 * Direction A building blocks for the House, Site, System and Settings pages.
 * Plain presentational pieces with no hooks, so server pages can use them too.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, Search } from "lucide-react";
import { cn } from "@/lib/utils";

/** Page title block: optional back link, Cormorant title, one quiet line, actions on the right. */
export function CalmPageHeader({
  title,
  subtitle,
  back,
  actions,
  status,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
  status?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("space-y-3", className)}>
      {back ? (
        <Link
          href={back.href}
          className="inline-flex min-h-[32px] items-center gap-1 rounded-full font-sans text-13px text-text-mid transition-colors hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-choc">{title}</h1>
            {status}
          </div>
          {subtitle ? <div className="mt-1 max-w-3xl font-sans text-15px text-text-mid">{subtitle}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

const pillBase =
  "inline-flex min-h-[40px] items-center justify-center gap-2 rounded-full px-[18px] font-sans text-sm font-medium transition-[background-color,color,border-color,transform,box-shadow] duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:cursor-not-allowed disabled:opacity-50";

/** Class names for a pill button or a link styled as one. */
export function calmPill(variant: "primary" | "ghost" | "danger" = "primary", extra?: string) {
  return cn(
    pillBase,
    variant === "primary" && "bg-choc text-ivory hover:bg-nut",
    variant === "ghost" && "border border-sand bg-bg-card text-ink hover:border-lightbr hover:bg-bg",
    variant === "danger" && "border border-wine/30 bg-bg-card text-wine hover:bg-wine hover:text-ivory",
    extra,
  );
}

/** Filter chip (pill). Dark when chosen. */
export function CalmChip({
  active,
  onClick,
  children,
  count,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full border px-4 font-sans text-sm transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
        active
          ? "border-choc bg-choc text-ivory"
          : "border-sand/70 bg-bg-card text-choc hover:border-lightbr",
      )}
    >
      {children}
      {typeof count === "number" ? (
        <span className={cn("text-xs tabular-nums", active ? "text-ivory/75" : "text-text-light")}>{count}</span>
      ) : null}
    </button>
  );
}

/** Row of chips that scrolls sideways on a phone. */
export function CalmChipRow({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div role="group" aria-label={label} className="calm-tabs -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {children}
    </div>
  );
}

/** Search box with the magnifier inside a pill. */
export function CalmSearch({
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  label: string;
  className?: string;
}) {
  return (
    <label className={cn("relative flex min-w-0 items-center", className)}>
      <span className="sr-only">{label}</span>
      <Search className="pointer-events-none absolute left-4 h-4 w-4 text-text-light" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-11 w-full rounded-full border border-sand/70 bg-bg-card pl-11 pr-4 font-sans text-sm text-ink placeholder:text-text-light focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
      />
    </label>
  );
}

/** Small figure tile for the top of a page. */
export function CalmStat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="card-surface rounded-2xl px-5 py-4">
      <p className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">{label}</p>
      <p className="mt-1 font-display text-32px leading-none text-choc tabular-nums">{value}</p>
      {hint ? <p className="mt-1 font-sans text-xs text-text-mid">{hint}</p> : null}
    </div>
  );
}

/** White card with a Cormorant heading; the main block of forms and detail pages. */
export function CalmSection({
  title,
  description,
  actions,
  children,
  className,
  id,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={cn("card-surface rounded-2xl px-5 py-5 sm:px-6", className)}>
      {title || actions ? (
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title ? <h2 className="font-display text-2xl font-semibold leading-tight text-choc">{title}</h2> : null}
            {description ? <p className="mt-1 font-sans text-13px leading-relaxed text-text-mid">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** One setting: what it is on the left, the control on the right. Stacks on a phone. */
export function CalmFieldRow({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="flex flex-col gap-3 border-t border-sand/50 py-4 first:border-t-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0 flex-1">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="font-sans text-15px text-ink">
            {label}
          </label>
        ) : (
          <p className="font-sans text-15px text-ink">{label}</p>
        )}
        {hint ? <p className="mt-1 font-sans text-13px leading-relaxed text-text-mid">{hint}</p> : null}
      </div>
      <div className="w-full shrink-0 sm:w-auto sm:max-w-[320px]">{children}</div>
    </div>
  );
}

/** Quiet line shown when a list is empty. */
export function CalmEmpty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-sand px-6 py-10 text-center font-sans text-sm text-text-mid">
      {children}
    </p>
  );
}

/** Section label used above groups of fields. */
export function CalmLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light", className)}>
      {children}
    </p>
  );
}
