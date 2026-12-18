"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AdminNotificationType } from "@prisma/client";
import {
  AlertTriangle,
  Banknote,
  Bell,
  Calendar,
  CreditCard,
  Scissors,
  ShoppingCart,
  Star,
  User,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { AdminNotificationRow } from "@/lib/admin-notification-access";

type FilterType =
  | "ALL"
  | "UNREAD"
  | "ACKNOWLEDGED"
  | "ORDERS"
  | "FABRIC"
  | "BESPOKE"
  | "CONSULTATIONS"
  | "REVIEWS"
  | "SYSTEM";

function iconFor(type: AdminNotificationType) {
  switch (type) {
    case "NEW_ORDER":
      return <ShoppingCart size={16} className="text-success" />;
    case "BANK_TRANSFER_RECEIPT":
      return <Banknote size={16} className="text-nut" />;
    case "NEW_BESPOKE":
    case "QUOTE_APPROVED":
    case "QUOTE_CHANGES_REQUESTED":
    case "STAGE_COMPLETED":
    case "PRODUCTION_UNLOCKED":
    case "PRODUCTION_RELOCKED":
    case "STAGE_APPROVAL_RESPONSE":
      return <Scissors size={16} className="text-choc" />;
    case "NEW_CONSULTATION":
    case "CONSULTATION_COMPLETED":
    case "CONSULTATION_BOOKED_PRUDENT":
    case "QUOTE_AWAITING":
      return <Calendar size={16} className="text-text-light" />;
    case "REVIEW_PENDING":
    case "TESTIMONIAL_SUBMITTED":
      return <Star size={16} className="text-warning" />;
    case "FABRIC_UNAVAILABLE":
      return <AlertTriangle size={16} className="text-danger" />;
    case "PAYMENT_FAILED":
      return <CreditCard size={16} className="text-danger" />;
    case "NEW_CUSTOMER":
      return <User size={16} className="text-success" />;
    default:
      return <Bell size={16} className="text-text-light" />;
  }
}

function matchesFilter(row: AdminNotificationRow, filter: FilterType): boolean {
  if (filter === "ALL") return !row.acknowledgedAt;
  if (filter === "UNREAD") return !row.isRead && !row.acknowledgedAt;
  if (filter === "ACKNOWLEDGED") return Boolean(row.acknowledgedAt);
  if (filter === "ORDERS") return row.type === "NEW_ORDER" || row.type === "PAYMENT_FAILED" || row.type === "BANK_TRANSFER_RECEIPT";
  if (filter === "FABRIC") return row.type === "FABRIC_UNAVAILABLE";
  if (filter === "BESPOKE")
    return (
      row.type === "NEW_BESPOKE" ||
      row.type === "QUOTE_APPROVED" ||
      row.type === "QUOTE_CHANGES_REQUESTED" ||
      row.type === "STAGE_COMPLETED" ||
      row.type === "PRODUCTION_UNLOCKED" ||
      row.type === "PRODUCTION_RELOCKED" ||
      row.type === "STAGE_APPROVAL_RESPONSE"
    );
  if (filter === "CONSULTATIONS")
    return (
      row.type === "NEW_CONSULTATION" ||
      row.type === "CONSULTATION_COMPLETED" ||
      row.type === "CONSULTATION_BOOKED_PRUDENT" ||
      row.type === "QUOTE_AWAITING"
    );
  if (filter === "REVIEWS") return row.type === "REVIEW_PENDING" || row.type === "TESTIMONIAL_SUBMITTED";
  return (
    row.type === "NEW_CUSTOMER" ||
    row.type === "CONTACT_FORM" ||
    row.type === "JOB_APPLICATION" ||
    row.type === "EMAIL_DEAD" ||
    row.type === "EMAIL_PROVIDER_AUTH"
  );
}

export function NotificationsPageClient({
  initialNotifications,
  initialUnreadCount,
  pageSize,
}: {
  initialNotifications: AdminNotificationRow[];
  initialUnreadCount: number;
  pageSize: number;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initialNotifications);
  const [selectedFilter, setSelectedFilter] = useState<FilterType>("ALL");
  const [page, setPage] = useState(1);

  const unreadCount = rows.filter((n) => !n.isRead && !n.acknowledgedAt).length;
  const filtered = useMemo(() => rows.filter((row) => matchesFilter(row, selectedFilter)), [rows, selectedFilter]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  async function markOneRead(id: string) {
    await fetch("/api/admin/notifications/read", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, isRead: true } : row)));
  }

  async function markAllRead() {
    await fetch("/api/admin/notifications/read", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    setRows((prev) => prev.map((row) => (row.acknowledgedAt ? row : { ...row, isRead: true })));
  }

  async function acknowledge(id: string) {
    await fetch("/api/admin/notifications/read", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, acknowledge: true }),
    });
    setRows((prev) =>
      prev.map((row) =>
        row.id === id
          ? { ...row, isRead: true, acknowledgedAt: new Date(), acknowledgedByName: row.acknowledgedByName ?? "You" }
          : row,
      ),
    );
  }

  async function openRow(row: AdminNotificationRow) {
    if (!row.isRead) await markOneRead(row.id);
    router.push(row.link || "/admin/notifications");
  }

  const tabs: { id: FilterType; label: string }[] = [
    { id: "ALL", label: "All" },
    { id: "UNREAD", label: "Unread" },
    { id: "ACKNOWLEDGED", label: "Picked up" },
    { id: "ORDERS", label: "Orders" },
    { id: "FABRIC", label: "Fabric" },
    { id: "BESPOKE", label: "Bespoke" },
    { id: "CONSULTATIONS", label: "Consultations" },
    { id: "REVIEWS", label: "Reviews" },
    { id: "SYSTEM", label: "System" },
  ];

  const unread = unreadCount || initialUnreadCount;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-ink">Notifications</h1>
          <p className="calm-ops-sub">
            {unread > 0 ? `${unread} unread · pick one up so the team knows it is yours` : "All caught up"}
          </p>
        </div>
        <button type="button" onClick={() => void markAllRead()} className="calm-ops-btn" data-variant="ghost">
          Mark all read
        </button>
      </div>

      <div className="calm-ops-chips">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setSelectedFilter(tab.id);
              setPage(1);
            }}
            aria-pressed={selectedFilter === tab.id}
            className="calm-ops-chip"
          >
            {tab.label}
          </button>
        ))}
      </div>

      {pageRows.length === 0 ? (
        <p className="calm-ops-empty">No notifications match this filter.</p>
      ) : (
        <ul className="calm-ops-list">
          {pageRows.map((row) => {
            const fresh = !row.isRead && !row.acknowledgedAt;
            return (
              <li key={row.id} className="calm-ops-row !rounded-2xl" data-clickable="" data-tone={fresh ? "needs" : undefined}>
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f1e8de] dark:bg-white/10"
                  aria-hidden
                >
                  {iconFor(row.type)}
                </span>
                <button
                  type="button"
                  onClick={() => void openRow(row)}
                  className="calm-ops-stretch min-w-0 flex-1 text-left"
                >
                  <span className="flex items-center gap-2">
                    <span className="font-sans text-15px font-medium text-ink">{row.title}</span>
                    {fresh ? <span className="h-2 w-2 shrink-0 rounded-full bg-[#c9a84c]" aria-label="Unread" /> : null}
                  </span>
                  <span className="mt-0.5 block font-sans text-sm text-text-mid">{row.message}</span>
                  <span className="mt-1 block font-sans text-xs text-text-light">
                    {formatDistanceToNow(new Date(row.createdAt), { addSuffix: true })}
                    {row.acknowledgedByName ? ` · Picked up by ${row.acknowledgedByName}` : ""}
                  </span>
                </button>
                {!row.acknowledgedAt ? (
                  <button
                    type="button"
                    onClick={() => void acknowledge(row.id)}
                    className="calm-ops-btn calm-ops-above"
                    data-variant="ghost"
                    data-size="sm"
                  >
                    Pick up
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 ? (
        <div className="flex items-center justify-between font-sans text-sm text-text-mid">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="calm-ops-btn"
              data-variant="ghost"
              data-size="sm"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="calm-ops-btn"
              data-variant="ghost"
              data-size="sm"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}

      <Link href="/admin" className="inline-flex min-h-[40px] items-center font-sans text-sm text-text-mid hover:text-ink">
        Back to dashboard
      </Link>
    </div>
  );
}
