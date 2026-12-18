"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";
import type { Session } from "next-auth";
import { LogOut, ShoppingCart } from "lucide-react";
import { AccountSidebar } from "@/components/account/AccountSidebar";
import { CustomerNotificationBell } from "@/components/account/CustomerNotificationBell";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { getInitials } from "@/lib/utils";
import type { LoyaltyTier } from "@prisma/client";

/** The house, a step away: the storefront's three doors. */
const HOUSE_LINKS = [
  { href: "/bridal", label: "Bespoke" },
  { href: "/rtw", label: "Ready-to-wear" },
  { href: "/consultation", label: "Book a consultation" },
];

export function AccountShell({
  session,
  tier,
  points,
  activeOrders,
  wishlistCount,
  children,
}: {
  session: Session;
  tier: LoyaltyTier;
  points: number;
  activeOrders: number;
  wishlistCount: number;
  children: React.ReactNode;
}) {
  const name = session.user?.name ?? "Member";

  return (
    <div className="calm-account relative min-h-screen">
      <div className="storefront-field" aria-hidden="true" />
      <div className="relative z-[1] flex min-h-screen flex-col">
        <header className="calm-account-topbar glass-1 sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 px-4 sm:px-6 lg:static lg:h-[76px] lg:px-14">
          {/* Logo is itself the link: wrapping it in another <Link> nests <a> and breaks hydration. */}
          <Logo variant="dark" size="sm" themeAdaptive={false} href="/account" className="shrink-0" />

          <nav aria-label="The house" className="hidden items-center gap-7 xl:flex">
            {HOUSE_LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="font-sans text-[15px] text-choc transition-colors hover:text-nut dark:text-cream"
              >
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <CustomerNotificationBell />
            <ThemeToggle color="#5c3422" />
            <Link
              href="/cart"
              className="hidden h-10 w-10 items-center justify-center rounded-full text-nut transition-colors hover:bg-sand/30 hover:text-choc lg:inline-flex"
              aria-label="View cart"
            >
              <ShoppingCart className="h-4 w-4" strokeWidth={1.75} />
            </Link>
            <button
              type="button"
              onClick={() => void signOut({ callbackUrl: "/" })}
              className="inline-flex h-10 items-center gap-1.5 rounded-full px-2.5 font-sans text-[13px] text-nut transition-colors hover:bg-sand/30 hover:text-choc lg:hidden"
              aria-label="Log out"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <Link href="/account/profile" className="calm-account-me ml-1" aria-label="My profile">
              {getInitials(name)}
            </Link>
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          <AccountSidebar
            name={name}
            tier={tier}
            points={points}
            activeOrders={activeOrders}
            wishlistCount={wishlistCount}
          />
          <main className="calm-account-main min-w-0 flex-1 px-4 pb-[88px] pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8 xl:pr-14">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
