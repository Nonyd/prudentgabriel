"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/admin/invoices", label: "Invoices" },
  { href: "/admin/quotations", label: "Quotations" },
] as const;

function isQuotationsPath(pathname: string): boolean {
  return (
    pathname === "/admin/quotations" ||
    pathname.startsWith("/admin/quotations/") ||
    pathname.startsWith("/admin/invoices/quotations")
  );
}

export function InvoicesQuotationsNav() {
  const pathname = usePathname();
  const onQuotations = isQuotationsPath(pathname);

  return (
    <nav
      className="calm-tabs mt-4 inline-flex gap-1 rounded-full border border-sand bg-bg-card p-1"
      aria-label="Invoices and quotations"
    >
      {TABS.map((tab) => {
        const active =
          tab.href === "/admin/quotations" ? onQuotations : !onQuotations && pathname.startsWith(tab.href);

        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "true" : undefined}
            className={cn(
              "calm-tab inline-flex min-h-[36px] items-center rounded-full px-4 font-sans text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lightbr",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
