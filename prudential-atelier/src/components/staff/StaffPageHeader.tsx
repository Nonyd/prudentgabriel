import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/** Direction A page head for the staff portal: a plain Cormorant title, one quiet line, pill actions. */
export function StaffPageHeader({
  title,
  subtitle,
  actions,
  children,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  /** Chips under the line (stage, role …). */
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end gap-4">
      <div className="min-w-0 flex-1">
        <h1 className="break-words font-display text-36px font-medium leading-[1.08] tracking-[-0.01em] text-choc md:text-40px">
          {title}
        </h1>
        {subtitle ? <p className="mt-1.5 font-sans text-15px text-text-mid">{subtitle}</p> : null}
        {children ? <div className="mt-3 flex flex-wrap items-center gap-2">{children}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** "← Somewhere" above a title. */
export function StaffBackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full pr-3 font-sans text-14px text-text-mid transition-colors hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9a84c]"
    >
      <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden />
      {children}
    </Link>
  );
}

/** A section title inside a white card. */
export function StaffCardTitle({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <h2 className={`font-display text-24px font-semibold leading-tight text-choc ${className}`}>{children}</h2>;
}

/** Small uppercase label above a list. */
export function StaffSectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">{children}</h2>
  );
}

/** One figure in a row of figures (Cormorant number, quiet label). */
export function StaffFigure({
  label,
  value,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  tone?: "done";
}) {
  const ink = tone === "done" ? "text-success" : "text-choc";
  return (
    <div className="staff-card px-5 py-4">
      <p className="font-sans text-13px text-text-mid">{label}</p>
      <p className={`mt-0.5 font-display text-32px font-semibold leading-tight ${ink}`}>{value}</p>
    </div>
  );
}
