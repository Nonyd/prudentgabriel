"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import type { StaffNotification } from "@prisma/client";
import { ChevronRight, Loader2 } from "lucide-react";
import { StaffPageHeader } from "@/components/staff/StaffPageHeader";

export default function StaffNotificationsPage() {
  const router = useRouter();
  const [items, setItems] = useState<StaffNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [unreadOnly, setUnreadOnly] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/staff/notifications");
      if (!res.ok) return;
      const j = (await res.json()) as { notifications: StaffNotification[] };
      setItems(j.notifications);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function openItem(n: StaffNotification) {
    if (!n.isRead) {
      await fetch("/api/staff/notifications/read", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: n.id }),
      });
    }
    router.push(n.link || "/staff");
  }

  async function markAllRead() {
    await fetch("/api/staff/notifications/read", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
  }

  const unread = items.filter((n) => !n.isRead).length;
  const shown = useMemo(() => (unreadOnly ? items.filter((n) => !n.isRead) : items), [items, unreadOnly]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-choc" aria-label="Loading" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <StaffPageHeader
        title="Alerts"
        subtitle="Job assignments and updates for your work."
        actions={
          unread > 0 ? (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="inline-flex min-h-[44px] items-center rounded-full bg-[#442913] px-5 font-sans text-14px font-medium text-[#f7f2ec] transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9a84c]"
            >
              Mark all read
            </button>
          ) : null
        }
      />

      {items.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)} className="calm-staff-chip">
            All
          </button>
          <button type="button" aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)} className="calm-staff-chip">
            Unread{unread > 0 ? ` · ${unread}` : ""}
          </button>
        </div>
      ) : null}

      {items.length === 0 ? (
        <p className="py-10 text-center font-display text-24px text-text-mid">No notifications yet.</p>
      ) : shown.length === 0 ? (
        <p className="py-10 text-center font-display text-24px text-text-mid">All read. Nothing new.</p>
      ) : (
        <ul className="calm-staff-pills space-y-2.5">
          {shown.map((n) => (
            <li key={n.id} className="calm-staff-pill" data-unread={!n.isRead ? "" : undefined}>
              <button
                type="button"
                className="calm-staff-pill-link grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-[inherit] px-5 py-3.5 text-left md:min-h-[68px] md:grid-cols-[minmax(0,2.6fr)_minmax(0,1fr)_auto_32px] md:px-6"
                onClick={() => void openItem(n)}
              >
                <span className="min-w-0">
                  <span className="block truncate font-sans text-15px font-medium text-ink">{n.title}</span>
                  <span className="mt-0.5 line-clamp-2 block font-sans text-13px text-text-mid">{n.message}</span>
                </span>
                <span className="col-start-1 font-sans text-13px text-text-light md:col-start-auto">
                  {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                </span>
                <span
                  className="calm-chip col-start-2 row-start-1 justify-self-end md:col-start-auto md:row-start-auto"
                  data-tone={n.isRead ? "neutral" : "needs"}
                >
                  {n.isRead ? "Read" : "Unread"}
                </span>
                <span className="pill-chevron hidden md:inline-flex" aria-hidden>
                  <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
