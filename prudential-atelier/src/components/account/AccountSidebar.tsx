"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { signOut } from "next-auth/react";
import type { LoyaltyTier } from "@prisma/client";
import {
  ArrowLeft,
  Bell,
  Calendar,
  Crown,
  Heart,
  ImageIcon,
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
  Receipt,
  Ruler,
  Scissors,
  Settings,
  ShoppingBag,
  Sparkles,
  Users,
} from "lucide-react";
import { TIER_LABELS } from "@/lib/loyalty";

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  /** Other paths that belong to this item. */
  also?: string[];
  /** For /account/orders: which tab this item opens. */
  tab?: "bespoke" | "rtw";
  badge?: number;
};

/** One quiet list, in the order she uses it. Spacers between the three kinds. */
const GROUPS: NavItem[][] = [
  [
    { href: "/account", label: "Overview", icon: LayoutDashboard },
    { href: "/account/orders?tab=bespoke", label: "My commissions", icon: Scissors, tab: "bespoke" },
    { href: "/account/orders?tab=rtw", label: "Orders", icon: ShoppingBag, tab: "rtw" },
    { href: "/account/consultations", label: "Consultations", icon: Calendar },
    { href: "/account/measurements", label: "Measurements", icon: Ruler },
    { href: "/account/style-profile", label: "Style profile", icon: Sparkles },
    { href: "/account/moodboards", label: "Mood boards", icon: ImageIcon },
  ],
  [
    { href: "/account/wishlist", label: "Wishlist", icon: Heart },
    { href: "/account/loyalty", label: "Points and wallet", icon: Crown, also: ["/account/wallet"] },
    { href: "/account/transactions", label: "Transactions", icon: Receipt },
    { href: "/account/referrals", label: "Refer a friend", icon: Users, also: ["/account/referral"] },
  ],
  [
    { href: "/account/addresses", label: "Addresses", icon: MapPin },
    { href: "/account/notifications", label: "Notifications", icon: Bell },
    { href: "/account/settings", label: "Settings", icon: Settings, also: ["/account/profile"] },
  ],
];

const MOBILE_TABS: NavItem[] = [
  { href: "/account", label: "Home", icon: LayoutDashboard },
  { href: "/account/orders", label: "Orders", icon: Package },
  { href: "/account/loyalty", label: "Points", icon: Crown, also: ["/account/wallet"] },
  { href: "/account/wishlist", label: "Wishlist", icon: Heart },
  { href: "/account/settings", label: "Profile", icon: Settings, also: ["/account/profile"] },
];

function pathOf(href: string): string {
  return href.split("?")[0];
}

function isActive(item: NavItem, pathname: string, ordersTab: string | null): boolean {
  const base = pathOf(item.href);
  if (base === "/account") return pathname === "/account";
  const paths = [base, ...(item.also ?? [])];
  const onPath = paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!onPath) return false;
  if (!item.tab) return true;
  // Inside a commission page: that is a commission.
  if (pathname.startsWith("/account/orders/bespoke")) return item.tab === "bespoke";
  // A ready-to-wear order page or review: Orders.
  if (pathname !== "/account/orders") return item.tab === "rtw";
  // The list itself: whichever tab the link asked for (none = commissions).
  return (ordersTab ?? "bespoke") === item.tab;
}

export function AccountSidebar({
  tier,
  points,
  activeOrders,
  wishlistCount,
}: {
  name: string;
  tier: LoyaltyTier;
  points: number;
  activeOrders: number;
  wishlistCount: number;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const ordersTab = searchParams.get("tab");

  const groups = GROUPS.map((group) =>
    group.map((item) => {
      if (item.tab === "bespoke") return { ...item, badge: activeOrders };
      if (item.href === "/account/wishlist") return { ...item, badge: wishlistCount };
      return item;
    }),
  );

  return (
    <>
      <aside className="calm-account-nav hidden w-[232px] shrink-0 flex-col lg:flex">
        <nav className="sticky top-0 flex max-h-screen flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4 pt-7" aria-label="Account">
          {groups.map((group, gi) => (
            <ul key={gi} className="flex flex-col gap-px" role="list">
              {group.map((item) => {
                const { href, label, icon: Icon, badge } = item;
                const active = isActive(item, pathname, ordersTab);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className="calm-account-nav-link"
                    >
                      <Icon className="h-4 w-4 shrink-0 opacity-80" strokeWidth={1.75} aria-hidden />
                      <span className="flex-1">{label}</span>
                      {badge != null && badge > 0 ? (
                        <span className="calm-account-nav-badge" aria-label={`${badge} open`}>
                          {badge}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ))}

          <div className="mt-auto space-y-3 pt-4">
            <Link
              href="/account/loyalty"
              className="block rounded-[14px] border border-sand px-4 py-3 transition-colors hover:border-lightbr"
            >
              <span className="calm-account-label block">{TIER_LABELS[tier]} member</span>
              <span className="mt-1 block font-display text-[22px] font-semibold leading-none text-choc dark:text-cream">
                {points.toLocaleString()}
                <span className="ml-1.5 font-sans text-[12px] font-normal text-text-mid">points</span>
              </span>
            </Link>
            <div className="flex flex-col">
              <Link
                href="/rtw"
                className="inline-flex min-h-[36px] items-center gap-2 px-3 font-sans text-[13px] text-text-mid transition-colors hover:text-choc"
              >
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                Back to shop
              </Link>
              <button
                type="button"
                onClick={() => void signOut({ callbackUrl: "/" })}
                className="inline-flex min-h-[36px] items-center gap-2 px-3 text-left font-sans text-[13px] text-text-mid transition-colors hover:text-choc"
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                Log out
              </button>
            </div>
          </div>
        </nav>
      </aside>

      <nav
        className="calm-account-tabbar fixed bottom-0 left-0 right-0 z-40 flex h-[64px] lg:hidden"
        aria-label="Account"
      >
        {MOBILE_TABS.map((item) => {
          const { href, label, icon: Icon } = item;
          const active = isActive(item, pathname, null);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 font-sans text-[11px] font-medium ${
                active ? "text-choc dark:text-cream" : "text-text-mid"
              }`}
            >
              <span className="calm-account-tabdot">
                <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
              </span>
              {label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
