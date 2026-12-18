"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { CustomerNotification, CustomerNotificationType } from "@prisma/client";
import { Bell, Calendar, ChevronRight, CreditCard, Package, Scissors, Star, Truck } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

type FilterType = "ALL" | "UNREAD" | "ATELIER" | "ORDERS" | "CONSULTATIONS";

const ATELIER_TYPES: CustomerNotificationType[] = ["ATELIER_STAGE_ADVANCED", "MOODBOARD_READY"];
const ORDER_TYPES: CustomerNotificationType[] = [
  "ORDER_SHIPPED",
  "ORDER_DELIVERED",
  "ORDER_CONFIRMED",
  "INVOICE_ISSUED",
  "QUOTE_READY",
  "REVIEW_REQUEST",
];
const CONSULTATION_TYPES: CustomerNotificationType[] = [
  "CONSULTATION_CONFIRMED",
  "MEETING_LINK_SENT",
  "EVENT_REMINDER",
];

function iconFor(type: CustomerNotificationType) {
  switch (type) {
    case "ATELIER_STAGE_ADVANCED":
    case "MOODBOARD_READY":
      return <Scissors size={16} className="text-choc" />;
    case "CONSULTATION_CONFIRMED":
    case "MEETING_LINK_SENT":
    case "EVENT_REMINDER":
      return <Calendar size={16} className="text-text-light" />;
    case "ORDER_SHIPPED":
      return <Truck size={16} className="text-nut" />;
    case "ORDER_DELIVERED":
    case "ORDER_CONFIRMED":
    case "INVOICE_ISSUED":
    case "QUOTE_READY":
    case "REVIEW_REQUEST":
      return <Package size={16} className="text-nut" />;
    case "PAYMENT_CONFIRMED":
    case "BALANCE_REMINDER":
    case "BANK_TRANSFER_CONFIRMED":
      return <CreditCard size={16} className="text-success" />;
    case "LOYALTY_TIER_UPGRADE":
    case "REFERRAL_REWARD":
      return <Star size={16} className="text-nut" />;
    default:
      return <Bell size={16} className="text-text-light" />;
  }
}

function matchesFilter(row: CustomerNotification, filter: FilterType): boolean {
  if (filter === "ALL") return true;
  if (filter === "UNREAD") return !row.isRead;
  if (filter === "ATELIER") return ATELIER_TYPES.includes(row.type);
  if (filter === "ORDERS") return ORDER_TYPES.includes(row.type);
  if (filter === "CONSULTATIONS") return CONSULTATION_TYPES.includes(row.type);
  return true;
}

export function CustomerNotificationsPageClient({
  initialNotifications,
}: {
  initialNotifications: CustomerNotification[];
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initialNotifications);
  const [selectedFilter, setSelectedFilter] = useState<FilterType>("ALL");

  const unreadCount = rows.filter((n) => !n.isRead).length;
  const filtered = useMemo(() => rows.filter((row) => matchesFilter(row, selectedFilter)), [rows, selectedFilter]);

  async function markOneRead(id: string) {
    await fetch("/api/account/notifications/read", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, isRead: true } : row)));
  }

  async function markAllRead() {
    await fetch("/api/account/notifications/read", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    setRows((prev) => prev.map((row) => ({ ...row, isRead: true })));
  }

  async function openRow(row: CustomerNotification) {
    if (!row.isRead) await markOneRead(row.id);
    router.push(row.link || "/account/notifications");
  }

  const tabs: { id: FilterType; label: string }[] = [
    { id: "ALL", label: "All" },
    { id: "UNREAD", label: "Unread" },
    { id: "ATELIER", label: "Atelier" },
    { id: "ORDERS", label: "Orders" },
    { id: "CONSULTATIONS", label: "Consultations" },
  ];

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="calm-account-title">Notifications</h1>
          <p className="calm-account-lede">
            {unreadCount === 0 ? "You are all caught up" : `${unreadCount} unread`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void markAllRead()}
          disabled={unreadCount === 0}
          className="calm-account-btn-ghost"
        >
          Mark all read
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter notifications">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSelectedFilter(tab.id)}
            aria-pressed={selectedFilter === tab.id}
            className="calm-account-chip"
          >
            {tab.label}
            {tab.id === "UNREAD" && unreadCount > 0 ? (
              <span className="font-sans text-[12px] opacity-75">{unreadCount}</span>
            ) : null}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="py-10 text-center font-display text-2xl text-text-mid">Nothing here with this filter.</p>
      ) : (
        <ul className="flex flex-col gap-2.5" role="list">
          {filtered.map((row) => (
            <li key={row.id} className="calm-account-row" data-tone={row.isRead ? undefined : "unread"}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sand/25">
                {iconFor(row.type)}
              </span>
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => void openRow(row)}
                  className="text-left font-sans text-[15px] font-medium text-choc after:absolute after:inset-0 after:rounded-[40px] after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-[#c9a84c] dark:text-cream"
                >
                  {row.title}
                </button>
                <p className="mt-0.5 truncate font-sans text-[13px] text-text-mid">{row.message}</p>
                <p className="mt-0.5 font-sans text-[12px] text-text-light sm:hidden">
                  {formatDistanceToNow(new Date(row.createdAt), { addSuffix: true })}
                </p>
              </div>
              <span className="hidden shrink-0 font-sans text-[13px] text-text-mid sm:inline">
                {formatDistanceToNow(new Date(row.createdAt), { addSuffix: true })}
              </span>
              <span className="calm-chip hidden shrink-0 sm:inline-flex" data-tone={row.isRead ? "neutral" : "needs"}>
                {row.isRead ? "Read" : "Unread"}
              </span>
              <span className="pill-chevron shrink-0" aria-hidden>
                <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
