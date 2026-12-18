"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/admin/store", label: "Morning" },
  { href: "/admin/store/items", label: "Catalogue" },
  { href: "/admin/store/book", label: "Issue book" },
  { href: "/admin/store/opening", label: "Opening count" },
  { href: "/admin/store/costs", label: "Cost of production" },
  { href: "/admin/store/requisitions", label: "Requisitions" },
] as const;

export function StoreSubnav() {
  const path = usePathname();
  return (
    <nav aria-label="Store" className="calm-ops-chips">
      {LINKS.map((link) => {
        const active = path === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "true" : undefined}
            className="calm-ops-chip"
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

export const STORE_FIELD =
  "w-full rounded-xl border border-sand bg-bg-card px-3 py-2 font-sans text-sm text-ink outline-none focus:border-choc";
