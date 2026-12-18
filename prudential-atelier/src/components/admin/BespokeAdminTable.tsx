"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { BespokeRequest, BespokeStatus } from "@prisma/client";
import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import toast from "react-hot-toast";
import { avatarTone, getInitials } from "@/lib/utils";
import { CalmChip, CalmEmpty, CalmFilters, CalmSearch, type CalmTone } from "@/components/admin/calm/CalmKit";

const STATUS: Record<BespokeStatus, { label: string; tone: CalmTone }> = {
  PENDING: { label: "New", tone: "needs" },
  REVIEWED: { label: "Reviewed", tone: "neutral" },
  CONFIRMED: { label: "Confirmed", tone: "done" },
  IN_PROGRESS: { label: "In progress", tone: "neutral" },
  READY: { label: "Ready", tone: "done" },
  DELIVERED: { label: "Delivered", tone: "done" },
  CANCELLED: { label: "Cancelled", tone: "wine" },
};

export function BespokeAdminTable({ initial }: { initial: BespokeRequest[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<"ALL" | BespokeStatus>("ALL");
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return initial.filter((r) => {
      if (tab !== "ALL" && r.status !== tab) return false;
      if (!needle) return true;
      return [r.name, r.email, r.occasion, r.requestNumber].some((v) => v?.toLowerCase().includes(needle));
    });
  }, [initial, tab, q]);

  async function updateStatus(id: string, status: BespokeStatus) {
    const res = await fetch(`/api/admin/bespoke/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      toast.error("Update failed");
      return;
    }
    toast.success("Updated");
    router.refresh();
  }

  const tabs: ("ALL" | BespokeStatus)[] = [
    "ALL",
    "PENDING",
    "REVIEWED",
    "CONFIRMED",
    "IN_PROGRESS",
    "READY",
    "DELIVERED",
    "CANCELLED",
  ];

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of initial) m.set(r.status, (m.get(r.status) ?? 0) + 1);
    return m;
  }, [initial]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <CalmSearch value={q} onChange={setQ} placeholder="Client, piece or number" />
        <CalmFilters
          label="Show requests"
          options={tabs.map((t) => ({
            id: t,
            label: t === "ALL" ? "All" : STATUS[t].label,
            count: t === "ALL" ? initial.length : (counts.get(t) ?? 0),
          }))}
          value={tab}
          onChange={setTab}
        />
      </div>

      {filtered.length === 0 ? (
        <CalmEmpty>No requests here.</CalmEmpty>
      ) : (
        <div className="overflow-x-auto">
          <table className="pill-rows w-full min-w-[760px] text-left font-sans text-sm text-ink">
            <thead className="text-10px font-semibold uppercase tracking-[0.12em] text-text-light">
              <tr>
                <th className="px-4 py-2">Client</th>
                <th className="px-4 py-2">Piece</th>
                <th className="hidden px-4 py-2 md:table-cell">Budget</th>
                <th className="hidden px-4 py-2 md:table-cell">When</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Move to</th>
                <th className="w-14" aria-hidden />
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const href = `/admin/bespoke/intake/${r.id}`;
                const st = STATUS[r.status] ?? { label: r.status, tone: "neutral" as const };
                return (
                  <tr
                    key={r.id}
                    className="pill-clickable cursor-pointer"
                    tabIndex={0}
                    role="link"
                    aria-label={`Open ${r.requestNumber} for ${r.name}`}
                    onClick={() => router.push(href)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        router.push(href);
                      }
                    }}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="calm-avatar" data-tone={avatarTone(r.name)} aria-hidden>
                          {getInitials(r.name)}
                        </span>
                        <div className="min-w-0">
                          <Link
                            href={href}
                            onClick={(e) => e.stopPropagation()}
                            className="relative z-[1] text-ink hover:underline"
                          >
                            {r.name}
                          </Link>
                          <div className="truncate text-xs text-text-light">
                            {r.requestNumber} · {r.email}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="max-w-[220px] truncate px-4 py-3">{r.occasion}</td>
                    <td className="hidden max-w-[140px] truncate px-4 py-3 text-text-mid md:table-cell">
                      {r.budgetRange ?? r.budget ?? "—"}
                    </td>
                    <td className="hidden max-w-[140px] px-4 py-3 text-text-mid md:table-cell">
                      <span className="block truncate">{r.timeline ?? "—"}</span>
                      <span className="block text-xs text-text-light">Sent {r.createdAt.toLocaleDateString("en-NG")}</span>
                    </td>
                    <td className="px-4 py-3">
                      <CalmChip tone={st.tone}>{st.label}</CalmChip>
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <select
                        aria-label={`Status for ${r.requestNumber}`}
                        className="relative z-[1] min-h-[34px] rounded-full border border-sand bg-bg-card px-3 text-xs text-ink"
                        value={r.status}
                        onChange={(e) => void updateStatus(r.id, e.target.value as BespokeStatus)}
                      >
                        {tabs
                          .filter((x): x is BespokeStatus => x !== "ALL")
                          .map((s) => (
                            <option key={s} value={s}>
                              {STATUS[s].label}
                            </option>
                          ))}
                      </select>
                    </td>
                    <td className="w-14 py-3 pl-1 pr-4 text-right">
                      <span className="pill-chevron" aria-hidden>
                        <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
