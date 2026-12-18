"use client";

import { usePathname } from "next/navigation";
import { ExternalLink, Menu } from "lucide-react";
import { StaffNotificationBell } from "@/components/staff/StaffNotificationBell";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

const PAGE_TITLES: Record<string, string> = {
  "/staff": "Today",
  "/staff/tasks": "My tasks",
  "/staff/orders": "All orders",
  "/staff/time": "My time",
  "/staff/profile": "My profile",
  "/staff/settings": "My profile",
  "/staff/notifications": "Alerts",
};

function titleForPath(pathname: string): string {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname];
  if (pathname.startsWith("/staff/orders/")) return "The piece";
  if (pathname.startsWith("/staff/clients/")) return "Client file";
  const segment = pathname.replace(/^\/staff\/?/, "").split("/")[0]?.replace(/-/g, " ");
  return segment ? segment.charAt(0).toUpperCase() + segment.slice(1) : "Staff Portal";
}

export function StaffTopbar({ onOpenNav }: { onOpenNav?: () => void }) {
  const pathname = usePathname();

  return (
    <header className="calm-staff-topbar flex h-auto min-h-14 shrink-0 items-center justify-between border-b border-sand bg-ivory px-4 py-2.5 md:px-10">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          className="-ml-2 inline-flex h-10 w-10 items-center justify-center rounded-full text-text-mid transition-colors hover:bg-sand/30 hover:text-ink md:hidden"
          onClick={() => onOpenNav?.()}
          aria-label="Toggle navigation"
        >
          <Menu size={20} strokeWidth={1.5} />
        </button>
        {/* The page carries its own Cormorant title; up here, only where she is. */}
        <p className="truncate font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">
          {titleForPath(pathname)}
        </p>
      </div>

      <div className="flex items-center gap-3 md:gap-4">
        <ThemeToggle className="inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-sand/30 hover:text-choc" />
        <StaffNotificationBell />
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          title="View live site"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-sand px-3 font-sans text-12px font-medium text-text-mid transition-colors hover:border-nut hover:text-choc"
        >
          <ExternalLink className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span className="hidden sm:inline">Homepage</span>
        </a>
      </div>
    </header>
  );
}
