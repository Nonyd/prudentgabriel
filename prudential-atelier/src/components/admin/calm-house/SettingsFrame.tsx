/**
 * Settings room (Direction A): a left list of setting groups and a calm column on the right.
 * On a phone the list becomes a row of pills that scrolls sideways.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";

export type SettingsNavKey =
  | "general"
  | "store"
  | "payments"
  | "email"
  | "notifications"
  | "alerts"
  | "invoice"
  | "loyalty"
  | "appearance"
  | "seo"
  | "social"
  | "bank-accounts"
  | "users"
  | "roles"
  | "developer";

const NAV: { key: SettingsNavKey; label: string; href: string; group: string }[] = [
  { key: "general", label: "General", href: "/admin/settings", group: "House" },
  { key: "store", label: "Store", href: "/admin/settings/store", group: "House" },
  { key: "payments", label: "Payments", href: "/admin/settings/payments", group: "House" },
  { key: "bank-accounts", label: "Bank accounts", href: "/admin/settings/bank-accounts", group: "House" },
  { key: "invoice", label: "Invoice", href: "/admin/settings/invoice", group: "House" },
  { key: "loyalty", label: "Loyalty", href: "/admin/settings/loyalty", group: "House" },
  { key: "email", label: "Email & SMS", href: "/admin/settings/email", group: "Messages" },
  { key: "notifications", label: "Notifications", href: "/admin/settings/notifications", group: "Messages" },
  { key: "alerts", label: "Who is told", href: "/admin/settings/alert-recipients", group: "Messages" },
  { key: "appearance", label: "Appearance", href: "/admin/settings/appearance", group: "Website" },
  { key: "seo", label: "SEO", href: "/admin/settings/seo", group: "Website" },
  { key: "social", label: "Social", href: "/admin/settings/social", group: "Website" },
  { key: "users", label: "Users", href: "/admin/settings/users", group: "People" },
  { key: "roles", label: "Job roles", href: "/admin/settings/roles", group: "People" },
  { key: "developer", label: "Developer", href: "/admin/settings/developer", group: "People" },
];

const GROUPS = ["House", "Messages", "Website", "People"];

function navClass(on: boolean) {
  return cn(
    "flex min-h-[40px] items-center rounded-full px-4 font-sans text-sm transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
    on ? "bg-choc text-ivory" : "text-text-mid hover:bg-sand/30 hover:text-ink",
  );
}

export function SettingsNav({ active }: { active: SettingsNavKey }) {
  return (
    <nav aria-label="Settings" className="lg:sticky lg:top-24 lg:self-start">
      {/* Phone and tablet: one sideways row */}
      <ul className="calm-tabs -mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:hidden" role="list">
        {NAV.map((n) => (
          <li key={n.key} className="shrink-0">
            <Link
              href={n.href}
              aria-current={n.key === active ? "page" : undefined}
              className={cn(navClass(n.key === active), "whitespace-nowrap border", n.key === active ? "border-choc" : "border-sand/60 bg-bg-card")}
            >
              {n.label}
            </Link>
          </li>
        ))}
      </ul>
      {/* Desktop: grouped list */}
      <div className="hidden w-[208px] space-y-4 lg:block">
        {GROUPS.map((g) => (
          <div key={g}>
            <p className="mb-1 px-4 font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">{g}</p>
            <ul className="space-y-0.5" role="list">
              {NAV.filter((n) => n.group === g).map((n) => (
                <li key={n.key}>
                  <Link
                    href={n.href}
                    aria-current={n.key === active ? "page" : undefined}
                    className={navClass(n.key === active)}
                  >
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}

export function SettingsFrame({
  active,
  title,
  subtitle,
  actions,
  children,
}: {
  active: SettingsNavKey;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-6">
      <CalmPageHeader title={title} subtitle={subtitle} actions={actions} />
      <div className="flex flex-col gap-6 lg:flex-row lg:gap-8">
        <SettingsNav active={active} />
        <div className="min-w-0 flex-1 space-y-4">{children}</div>
      </div>
    </div>
  );
}
