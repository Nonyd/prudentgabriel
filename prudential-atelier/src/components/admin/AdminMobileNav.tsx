"use client";

import { ExternalLink, LayoutGrid, LogOut, Plus, Search, UserRoundCog, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import type { Session } from "next-auth";
import { avatarTone, cn, getInitials } from "@/lib/utils";
import { roleLabel } from "@/lib/roles";
import {
  adminNavItemIsActive,
  adminNavItemMatchesQuery,
  visibleAdminNavSections,
  type AdminNavItemDef,
  type AdminNavSectionDef,
} from "@/lib/admin-route-access";
import { iconFor, splitTabs, tabLabel } from "./admin-nav-icons";

/**
 * Phone navigation, app style (Direction A): a floating dark tab bar lifted off the bottom edge
 * with the most-used sections. The active tab widens into an ivory pill that shows its label; the
 * raised gold "+" in the middle opens the things this account may create; More opens a sheet with every other
 * section as an icon grid, grouped as in the sidebar. Styles in styles/calm-phone.css. Hidden from
 * lg up, where the sidebar takes over, and in print.
 */
export function AdminMobileNav({
  session,
  badges = {},
  accessRole,
  accessEmail,
  viewer = null,
  permissionGrants = [],
  permissionRevokes = [],
  rolePermissions,
  previewRole = null,
}: {
  session: Session;
  badges?: Record<string, number>;
  accessRole?: string;
  accessEmail?: string | null;
  viewer?: { name: string; role: string } | null;
  permissionGrants?: readonly string[];
  permissionRevokes?: readonly string[];
  rolePermissions?: readonly string[] | "*";
  previewRole?: string | null;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const { data: liveSession } = useSession();
  const user = liveSession?.user ?? session.user;
  const displayName = viewer?.name ?? user?.name ?? user?.email ?? "Admin";
  const avatarUrl = viewer ? null : user?.image;
  const realRole = viewer?.role ?? user?.role ?? session.user?.role ?? "ADMIN";
  const role = accessRole ?? realRole;
  const email =
    accessEmail !== undefined ? accessEmail : previewRole ? null : (user?.email ?? session.user?.email ?? null);

  const [hash, setHash] = useState("");
  useEffect(() => {
    const apply = () => setHash(window.location.hash);
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
  }, [pathname]);

  const grantsKey = permissionGrants.join(",");
  const revokesKey = permissionRevokes.join(",");
  const rolePermsKey = Array.isArray(rolePermissions) ? rolePermissions.join(",") : rolePermissions ?? "";
  const { tabs, more, create } = useMemo(
    () =>
      splitTabs(
        visibleAdminNavSections(role, email, {
          email,
          grants: permissionGrants,
          revokes: permissionRevokes,
          rolePermissions,
        }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- grantsKey/revokesKey/rolePermsKey are the value inputs
    [role, email, grantsKey, revokesKey, rolePermsKey],
  );

  const isActive = (item: AdminNavItemDef) => adminNavItemIsActive(pathname, search, hash, item);
  const moreActive =
    more.some((s) => s.items.some(isActive)) || pathname.startsWith("/admin/account-settings");
  const moreBadge = more.reduce(
    (n, s) => n + s.items.reduce((m, i) => m + (i.badgeKey ? (badges[i.badgeKey] ?? 0) : 0), 0),
    0,
  );

  const [open, setOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  // Close the sheet whenever the page changes.
  const [shownFor, setShownFor] = useState(pathname);
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setOpen(false);
    setCreateOpen(false);
  }

  return (
    <>
      <nav
        aria-label="Admin sections"
        className="admin-tabbar calm-phone-bar fixed inset-x-3 z-40 mx-auto max-w-[520px] font-sans print:hidden lg:hidden"
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 12px)" }}
      >
        <ul className="flex h-[68px] items-center gap-1 px-[9px]">
          {tabs.map((t, index) => {
            const Icon = iconFor(t);
            const active = isActive(t);
            const badge = t.badgeKey ? (badges[t.badgeKey] ?? 0) : 0;
            const label = tabLabel(t);
            return (
              <Fragment key={t.href}>
                <li className="calm-phone-item" data-active={active}>
                  <Link
                    href={t.href}
                    aria-current={active ? "page" : undefined}
                    data-active={active}
                    className="tab-link calm-phone-tab"
                  >
                    <TabIcon Icon={Icon} badge={badge} />
                    <span className="calm-phone-label">{label}</span>
                  </Link>
                </li>
                {create.length > 0 && index === Math.min(1, tabs.length - 1) ? (
                  <li className="flex flex-none justify-center px-0.5">
                    <button
                      type="button"
                      onClick={() => setCreateOpen((v) => !v)}
                      aria-haspopup="dialog"
                      aria-expanded={createOpen}
                      aria-label={createOpen ? "Close" : "Create something new"}
                      data-open={createOpen}
                      className="tab-link calm-phone-raised relative"
                    >
                      <Plus className="h-6 w-6" strokeWidth={2.2} aria-hidden />
                    </button>
                  </li>
                ) : null}
              </Fragment>
            );
          })}
          <li className="calm-phone-item" data-active={moreActive || open}>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={open}
              data-active={moreActive || open}
              className="tab-link calm-phone-tab"
            >
              <TabIcon Icon={LayoutGrid} badge={moreBadge} />
              <span className="calm-phone-label">More</span>
            </button>
          </li>
        </ul>
      </nav>

      {createOpen ? <CreateMenu actions={create} onClose={() => setCreateOpen(false)} /> : null}

      {open ? (
        <MoreSheet
          sections={more}
          badges={badges}
          isActive={isActive}
          pathname={pathname}
          displayName={displayName}
          avatarUrl={avatarUrl}
          roleText={previewRole ? `As ${roleLabel(role)}` : roleLabel(realRole)}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

/** The tiles above the bar when "+" is pressed. The bar stays above the dimmed page, so "+" closes it. */
function CreateMenu({
  actions,
  onClose,
}: {
  actions: { href: string; label: string; item: AdminNavItemDef }[];
  onClose: () => void;
}) {
  const first = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    first.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus({ preventScroll: true });
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[39] print:hidden lg:hidden">
      <div aria-hidden onClick={onClose} className="admin-sheet-backdrop absolute inset-0 bg-[#2a1a0e]/35" />
      <div
        role="dialog"
        aria-label="Create something new"
        className="absolute inset-x-5 mx-auto grid max-w-[460px] grid-cols-2 gap-2.5 font-sans"
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 112px)" }}
      >
        {actions.map((a, i) => {
          const Icon = iconFor(a.item);
          return (
            <Link
              key={a.href}
              ref={i === 0 ? first : undefined}
              href={a.href}
              onClick={onClose}
              className="calm-phone-create"
              style={{ ["--i" as string]: i }}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-sand/45">
                <Icon className="h-[18px] w-[18px]" strokeWidth={1.7} aria-hidden />
              </span>
              {a.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function TabBadge({ count }: { count: number }) {
  return (
    <span className="calm-phone-badge">
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** Badge on a light tile in the More sheet. */
function TileBadge({ count }: { count: number }) {
  return (
    <span
      className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-wine px-1 font-sans text-10px font-semibold leading-none text-[#f7f2ec] ring-2 ring-[var(--bg-page)]"
     
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

function TabIcon({ Icon, badge = 0 }: { Icon: LucideIcon; badge?: number }) {
  return (
    <span className="relative flex shrink-0">
      <Icon className="h-[22px] w-[22px]" strokeWidth={1.8} aria-hidden />
      {badge ? <TabBadge count={badge} /> : null}
    </span>
  );
}

function MoreSheet({
  sections,
  badges,
  isActive,
  pathname,
  displayName,
  avatarUrl,
  roleText,
  onClose,
}: {
  sections: AdminNavSectionDef[];
  badges: Record<string, number>;
  isActive: (item: AdminNavItemDef) => boolean;
  pathname: string;
  displayName: string;
  avatarUrl?: string | null;
  roleText: string;
  onClose: () => void;
}) {
  const titleId = useId();
  const sheet = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    sheet.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    // Stop the page behind from scrolling while the sheet is open.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [onClose]);

  const q = query.trim();
  const shown = q
    ? sections
        .map((s) => ({ ...s, items: s.items.filter((i) => adminNavItemMatchesQuery(q, s.label, i)) }))
        .filter((s) => s.items.length > 0)
    : sections;

  return (
    <div className="fixed inset-0 z-[60] print:hidden lg:hidden">
      {/* Tap outside to close; the close button and Escape cover keyboard users. */}
      <div
        aria-hidden
        onClick={onClose}
        className="admin-sheet-backdrop absolute inset-0 bg-black/50 backdrop-blur-[2px]"
      />
      <div
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="admin-sheet calm-phone-sheet absolute inset-x-0 bottom-0 mx-auto max-h-[88dvh] max-w-[640px] overflow-y-auto overscroll-contain rounded-t-[28px] px-4 pt-3 font-sans focus:outline-none"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 24px)" }}
        data-lenis-prevent
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-text-light/40" aria-hidden />
        <div className="mb-4 flex items-center justify-between">
          <h2 id={titleId} className="font-display text-[28px] font-medium leading-none text-choc">
            All sections
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="calm-phone-pill flex h-10 w-10 items-center justify-center rounded-full text-text-mid"
          >
            <X className="h-5 w-5" strokeWidth={1.5} aria-hidden />
          </button>
        </div>

        <label className="relative mb-5 block">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-light"
            strokeWidth={1.5}
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a section"
            aria-label="Find a section"
            autoComplete="off"
            className="input-field w-full rounded-full py-2.5 pl-9 pr-3 font-sans"
          />
        </label>

        {shown.length === 0 ? <p className="mb-4 font-sans text-13px text-text-mid">Nothing matches.</p> : null}

        {shown.map((section) => (
          <section key={section.id} className="mb-5">
            <h3 className="mb-2 px-1 font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">
              {section.label}
            </h3>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {section.items.map((item, index) => {
                const Icon = iconFor(item);
                const active = isActive(item);
                const badge = item.badgeKey ? (badges[item.badgeKey] ?? 0) : 0;
                return (
                  <li key={item.href} style={{ ["--i" as string]: index }}>
                    <Link
                      href={item.href}
                      onClick={onClose}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "calm-phone-tile flex h-full flex-col items-center gap-2 rounded-[16px] px-1.5 py-3.5 text-center",
                      )}
                    >
                      <span
                        className={cn(
                          "relative flex h-11 w-11 items-center justify-center rounded-[12px]",
                          active ? "bg-wine text-[#f7f2ec]" : "bg-sand/45 text-choc",
                        )}
                      >
                        <Icon className="h-5 w-5" strokeWidth={1.6} aria-hidden />
                        {badge ? <TileBadge count={badge} /> : null}
                      </span>
                      <span className="font-sans text-12px font-medium leading-tight text-choc">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        <div className="calm-phone-card mt-2 rounded-[18px] p-4">
          <div className="flex items-center gap-3">
            <span
              className="calm-avatar flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full font-sans text-13px font-medium"
              data-tone={avatarTone(displayName)}
            >
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                getInitials(displayName)
              )}
            </span>
            <div className="min-w-0">
              <p className="truncate font-sans text-15px font-medium text-choc">{displayName}</p>
              <p className="mt-0.5 font-sans text-10px font-semibold uppercase tracking-[0.14em] text-text-light">
                {roleText}
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-2 min-[360px]:grid-cols-3">
            <Link
              href="/admin/account-settings"
              onClick={onClose}
              aria-current={pathname.startsWith("/admin/account-settings") ? "page" : undefined}
              className="calm-phone-pill flex min-h-[44px] items-center justify-center gap-2 rounded-full px-3 py-2.5 font-sans text-13px text-choc"
            >
              <UserRoundCog className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Account
            </Link>
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="calm-phone-pill flex min-h-[44px] items-center justify-center gap-2 rounded-full px-3 py-2.5 font-sans text-13px text-choc"
            >
              <ExternalLink className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Website
            </a>
            <button
              type="button"
              onClick={() => void signOut({ callbackUrl: "/login?tab=admin" })}
              className="calm-phone-pill flex min-h-[44px] items-center justify-center gap-2 rounded-full px-3 py-2.5 font-sans text-13px text-choc"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Sign out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
