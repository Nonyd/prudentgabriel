"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import type { Session } from "next-auth";
import { createContext, useContext, useState } from "react";
import { ClipboardList, Clock, FolderOpen, Home, LogOut, Settings, UserRoundCog } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { StaffTopbar } from "@/components/staff/StaffTopbar";
import { PortalImageLightbox } from "@/components/ui/ImageLightbox";
import { AdminImpersonateBanner } from "@/components/admin/AdminImpersonateBanner";
import type { ImpersonationPayload } from "@/lib/admin-impersonate";
import { avatarTone, cn, getInitials } from "@/lib/utils";

const NAV = [
  { href: "/staff", label: "Today", icon: Home },
  { href: "/staff/tasks", label: "My tasks", icon: ClipboardList },
  { href: "/staff/time", label: "Time", icon: Clock },
  { href: "/staff/settings", label: "Settings", icon: Settings },
];

/** The Creative Team also reads every order. */
const CREATIVE_NAV = { href: "/staff/orders", label: "All orders", icon: FolderOpen };

function isNavActive(pathname: string, href: string) {
  if (href === "/staff") return pathname === "/staff";
  if (href === "/staff/orders") return pathname === "/staff/orders";
  return pathname.startsWith(href);
}

/** Who the portal is showing (themselves, or the person the Super Admin views as). */
const StaffViewerContext = createContext<{ name: string }>({ name: "" });

export function useStaffViewer() {
  return useContext(StaffViewerContext);
}

export function StaffShell({
  session,
  viewer,
  viewingAs,
  creative = false,
  children,
}: {
  session: Session;
  /** Who the portal is showing: themselves, or the staff member being viewed as. */
  viewer?: { name: string | null; email: string; image: string | null };
  /** Set while the Super Admin views the portal as this staff member (read-only). */
  viewingAs?: ImpersonationPayload | null;
  /** On the Creative Team: show "All orders". */
  creative?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { data: liveSession } = useSession();
  const user = viewingAs && viewer ? viewer : (liveSession?.user ?? session.user);
  const name = user?.name ?? user?.email ?? "Staff";
  const avatarUrl = user?.image ?? "";
  const [mobileNav, setMobileNav] = useState(false);
  const nav = creative ? [NAV[0], CREATIVE_NAV, ...NAV.slice(1)] : NAV;

  return (
    <StaffViewerContext.Provider value={{ name: user?.name ?? "" }}>
      <div className="calm-staff-area flex h-screen overflow-hidden bg-bg-page">
        {mobileNav ? (
          <button
            type="button"
            className="fixed inset-0 z-40 bg-black/40 md:hidden"
            aria-label="Close navigation"
            onClick={() => setMobileNav(false)}
          />
        ) : null}

        <aside
          className={cn(
            "calm-staff-sidebar fixed inset-y-0 left-0 z-50 flex w-[248px] shrink-0 flex-col border-r border-sand bg-bg-card transition-transform duration-200 md:static md:z-0 md:translate-x-0",
            mobileNav ? "translate-x-0" : "-translate-x-full md:translate-x-0",
          )}
        >
          <div className="px-5 pb-4 pt-5">
            <Logo size="sm" href="/staff" showSubline={false} />
            <p className="mt-2 font-sans text-10px font-semibold uppercase tracking-[0.24em] text-text-light">
              Staff portal
            </p>
          </div>

          <nav aria-label="Staff" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-2">
            {nav.map((item) => {
              const active = isNavActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileNav(false)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "calm-staff-nav-item flex items-center gap-3 px-3 py-2 font-sans text-14px",
                    active ? "" : "text-text-mid hover:text-ink",
                  )}
                >
                  <item.icon className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-sand/70 p-3">
            <div className="flex items-center gap-3 px-2 py-2">
              {avatarUrl ? (
                <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                </span>
              ) : (
                <span className="calm-avatar" data-tone={avatarTone(name)} aria-hidden>
                  {getInitials(name)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-sans text-14px font-medium text-ink">{name}</p>
                <p className="mt-0.5 font-sans text-10px font-semibold uppercase tracking-[0.14em] text-text-light">
                  Staff
                </p>
              </div>
            </div>
            <Link
              href="/staff/settings"
              onClick={() => setMobileNav(false)}
              aria-current={pathname.startsWith("/staff/settings") ? "page" : undefined}
              className={cn(
                "calm-staff-nav-item mt-1 flex items-center gap-2 px-3 py-2 font-sans text-13px",
                pathname.startsWith("/staff/settings") ? "" : "text-text-mid hover:text-ink",
              )}
            >
              <UserRoundCog className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden />
              My profile
            </Link>
            <button
              type="button"
              onClick={() => void signOut({ callbackUrl: "/login?tab=staff" })}
              className="calm-staff-nav-item mt-1 flex w-full items-center gap-2 px-3 py-2 font-sans text-13px text-text-mid hover:text-ink"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.5} aria-hidden />
              Sign out
            </button>
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <StaffTopbar onOpenNav={() => setMobileNav(true)} />
          <AdminImpersonateBanner impersonation={viewingAs ?? null} />

          <main
            className="calm-staff-main staff-scroll min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 py-6 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] md:px-10 md:py-8 md:pb-10"
            data-lenis-prevent
          >
            <div className="mx-auto w-full max-w-6xl">{children}</div>
          </main>
          <PortalImageLightbox />

          <nav
            aria-label="Staff"
            className="calm-staff-tabbar fixed bottom-0 left-0 right-0 z-30 border-t border-sand bg-bg-card px-2 pb-[env(safe-area-inset-bottom,0px)] pt-2 md:hidden"
          >
            <ul className="flex items-center justify-around pb-1.5">
              {nav.map((item) => {
                const active = isNavActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "calm-staff-tab flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-3 py-1.5 font-sans text-9px uppercase tracking-wide",
                        active ? "" : "text-text-mid",
                      )}
                    >
                      <item.icon className="h-5 w-5" strokeWidth={1.5} aria-hidden />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </div>
    </StaffViewerContext.Provider>
  );
}
