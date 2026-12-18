"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ChevronRight } from "lucide-react";
import { STAGE_LABELS } from "@/lib/bespoke-stages";
import { avatarTone, formatDate, getInitials } from "@/lib/utils";
import {
  CalmChip,
  CalmKpis,
  CalmPageHeader,
  calmBtnSecondary,
  calmCard,
  calmLabel,
} from "@/components/admin/calm/CalmKit";
import { departmentLabel } from "@/lib/staff-departments";

type StaffDetail = {
  id: string;
  department: string;
  employmentType: string;
  skillTags: string[];
  isActive: boolean;
  user: { name: string | null; email: string; phone: string | null };
  assignments: {
    id: string;
    role: string;
    assignedAt: string;
    completedAt: string | null;
    order: {
      id: string;
      orderRef: string;
      clientName: string;
      currentStage: string;
      status: string;
    };
  }[];
  attendanceLogs: {
    id: string;
    date: string;
    clockIn: string | null;
    clockOut: string | null;
    totalHours: number | null;
    taskNote: string | null;
  }[];
};

function formatTime(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString("en-NG", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

type Tab = "overview" | "pieces" | "attendance";

export function StaffProfileClient({ staffId }: { staffId: string }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [item, setItem] = useState<StaffDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/staff/${staffId}`);
    if (!res.ok) {
      toast.error("Failed to load staff profile");
      setLoading(false);
      return;
    }
    const data = (await res.json()) as { item: StaffDetail };
    setItem(data.item);
    setLoading(false);
  }, [staffId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (loading) {
    return <p className="font-sans text-sm text-text-mid">Loading profile…</p>;
  }

  if (!item) {
    return (
      <div className={`${calmCard} p-8 text-center`}>
        <p className="font-display text-xl text-ink">Staff member not found</p>
        <Link href="/admin/staff" className={`${calmBtnSecondary} mt-4`}>
          Back to staff
        </Link>
      </div>
    );
  }

  const activeAssignments = item.assignments.filter((a) => !a.completedAt);
  const completedAssignments = item.assignments.filter((a) => a.completedAt);

  const name = item.user.name ?? item.user.email;
  const hours = item.attendanceLogs.reduce((n, l) => n + (l.totalHours ?? 0), 0);
  const stage = (code: string) => STAGE_LABELS[code as keyof typeof STAGE_LABELS] ?? code;
  const tabs: { id: Tab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "pieces", label: `Pieces (${item.assignments.length})` },
    { id: "attendance", label: "Attendance" },
  ];

  const attendanceTable = (rows: StaffDetail["attendanceLogs"]) =>
    rows.length === 0 ? (
      <p className="font-sans text-sm text-text-mid">No attendance records</p>
    ) : (
      <div className="overflow-x-auto">
        <table className="pill-rows w-full min-w-[520px] text-left font-sans text-sm">
          <thead>
            <tr className="text-10px font-semibold uppercase tracking-[0.12em] text-text-light">
              <th className="px-4 py-2">Date</th>
              <th className="px-4 py-2">Clock in</th>
              <th className="px-4 py-2">Clock out</th>
              <th className="px-4 py-2 text-right">Hours</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((log) => (
              <tr key={log.id}>
                <td className="px-4 py-3 text-ink">{formatDate(log.date)}</td>
                <td className="px-4 py-3 tabular-nums">{formatTime(log.clockIn)}</td>
                <td className="px-4 py-3 tabular-nums">{formatTime(log.clockOut)}</td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {log.totalHours != null ? `${log.totalHours}h` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

  return (
    <div className="space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/staff", label: "Staff" }}
        title={
          <span className="flex items-center gap-4">
            <span className="calm-avatar !h-14 !w-14 !text-base" data-tone={avatarTone(name)} aria-hidden>
              {getInitials(name)}
            </span>
            {name}
          </span>
        }
        sub={departmentLabel(item.department)}
        tags={
          <>
            <CalmChip tone={item.isActive ? "done" : "wine"}>{item.isActive ? "Active" : "Inactive"}</CalmChip>
            <span className="calm-tag">{item.employmentType.replace(/_/g, " ")}</span>
          </>
        }
      />

      <div role="tablist" aria-label="Staff profile" className="calm-tabs flex gap-1 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-current={tab === t.id ? "true" : undefined}
            onClick={() => setTab(t.id)}
            className="calm-tab min-h-[40px] shrink-0 rounded-full px-4 font-sans text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lightbr"
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" ? (
        <div key="overview" className="calm-tabpanel space-y-6" role="tabpanel">
          <CalmKpis
            items={[
              { label: "Pieces now", value: String(activeAssignments.length) },
              { label: "Pieces finished", value: String(completedAssignments.length), tone: "done" },
              { label: "Hours in the last 30 records", value: `${Math.round(hours)} h` },
            ]}
          />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-5">
              <section className={`${calmCard} p-5 sm:p-6`}>
                <h2 className={calmLabel}>Making now</h2>
                {activeAssignments.length === 0 ? (
                  <p className="mt-3 font-sans text-sm text-text-mid">No active assignments</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {activeAssignments.map((a) => (
                      <li
                        key={a.id}
                        className="calm-card calm-catalogue-row relative flex items-center gap-3 rounded-full border border-sand px-4 py-2.5"
                      >
                        <div className="min-w-0 flex-1 font-sans text-sm">
                          <Link
                            href={`/admin/bespoke/${a.order.id}`}
                            className="text-ink after:absolute after:inset-0 after:rounded-full focus-visible:outline-none"
                          >
                            {a.order.clientName} · {a.order.orderRef}
                          </Link>
                          <p className="text-xs text-text-light">{a.role.replace(/_/g, " ").toLowerCase()}</p>
                        </div>
                        <CalmChip tone="neutral">{stage(a.order.currentStage)}</CalmChip>
                        <span className="pill-chevron" aria-hidden>
                          <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {item.skillTags.length > 0 ? (
                <section className={`${calmCard} p-5 sm:p-6`}>
                  <h2 className={calmLabel}>Skills</h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {item.skillTags.map((tag) => (
                      <span key={tag} className="calm-tag">
                        {tag}
                      </span>
                    ))}
                  </div>
                </section>
              ) : null}
            </div>

            <aside className="space-y-4">
              <section className={`${calmCard} p-5`}>
                <h2 className="font-display text-[22px] font-semibold text-ink">Contact</h2>
                <dl className="mt-3 space-y-2 font-sans text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-text-mid">Email</dt>
                    <dd className="truncate text-right text-ink">
                      <a href={`mailto:${item.user.email}`} className="hover:underline">
                        {item.user.email}
                      </a>
                    </dd>
                  </div>
                  {item.user.phone ? (
                    <div className="flex justify-between gap-4">
                      <dt className="text-text-mid">Phone</dt>
                      <dd className="text-right text-ink">
                        <a href={`tel:${item.user.phone}`} className="hover:underline">
                          {item.user.phone}
                        </a>
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </section>
              <section className={`${calmCard} p-5`}>
                <h2 className="font-display text-[22px] font-semibold text-ink">Recent</h2>
                {item.attendanceLogs.length === 0 ? (
                  <p className="mt-3 font-sans text-sm text-text-mid">No attendance records</p>
                ) : (
                  <ol className="mt-3 space-y-3">
                    {item.attendanceLogs.slice(0, 5).map((log) => (
                      <li key={log.id} className="flex gap-3 font-sans text-sm">
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-success" aria-hidden />
                        <div>
                          <p className="text-ink">
                            In {formatTime(log.clockIn)}
                            {log.clockOut ? `, out ${formatTime(log.clockOut)}` : ""}
                          </p>
                          <p className="text-xs text-text-light">
                            {formatDate(log.date)}
                            {log.taskNote ? ` · ${log.taskNote}` : ""}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </aside>
          </div>
        </div>
      ) : null}

      {tab === "pieces" ? (
        <div key="pieces" className="calm-tabpanel space-y-5" role="tabpanel">
          <section className={`${calmCard} p-5 sm:p-6`}>
            <h2 className={calmLabel}>In progress · {activeAssignments.length}</h2>
            {activeAssignments.length === 0 ? (
              <p className="mt-3 font-sans text-sm text-text-mid">No active assignments</p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="pill-rows w-full min-w-[600px] text-left font-sans text-sm">
                  <thead>
                    <tr className="text-10px font-semibold uppercase tracking-[0.12em] text-text-light">
                      <th className="px-4 py-2">Order</th>
                      <th className="px-4 py-2">Client</th>
                      <th className="px-4 py-2">Role</th>
                      <th className="px-4 py-2">Stage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeAssignments.map((a) => (
                      <tr key={a.id}>
                        <td className="px-4 py-3">
                          <Link href={`/admin/bespoke/${a.order.id}`} className="text-ink hover:underline">
                            {a.order.orderRef}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-text-mid">{a.order.clientName}</td>
                        <td className="px-4 py-3 text-xs uppercase text-text-mid">{a.role}</td>
                        <td className="px-4 py-3">
                          <CalmChip tone="neutral">{stage(a.order.currentStage)}</CalmChip>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {completedAssignments.length > 0 ? (
            <section className={`${calmCard} p-5 sm:p-6`}>
              <h2 className={calmLabel}>Finished · {completedAssignments.length}</h2>
              <ul className="mt-3 space-y-2">
                {completedAssignments.slice(0, 10).map((a) => (
                  <li key={a.id} className="flex justify-between gap-4 font-sans text-sm">
                    <span className="text-ink">
                      {a.order.orderRef} · <span className="text-text-mid">{a.role}</span>
                    </span>
                    <span className="text-xs text-text-light">{formatDate(a.completedAt!)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}

      {tab === "attendance" ? (
        <section key="attendance" className={`${calmCard} calm-tabpanel p-5 sm:p-6`} role="tabpanel">
          <h2 className={calmLabel}>Attendance · last 30 records</h2>
          <div className="mt-2">{attendanceTable(item.attendanceLogs)}</div>
        </section>
      ) : null}
    </div>
  );
}
