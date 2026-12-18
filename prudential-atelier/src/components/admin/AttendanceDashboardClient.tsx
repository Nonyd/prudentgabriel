"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import QRCode from "qrcode";
import { avatarTone, formatDate, getInitials } from "@/lib/utils";
import {
  CalmChip,
  CalmKpis,
  CalmPageHeader,
  calmBtnPrimary,
  calmBtnSecondary,
  calmCard,
  calmInput,
  calmLabel,
} from "@/components/admin/calm/CalmKit";
import { AttendanceGridCard, type MonthTotals } from "@/components/admin/AttendanceGridCard";
import { departmentLabel } from "@/lib/staff-departments";

type TodaySummary = {
  date: string;
  resumptionTime: string;
  summary: { clockedIn: number; late: number; absent: number; freelancers: number };
  staff: {
    staffId: string;
    name: string;
    department: string;
    employmentType: string;
    status: string;
    log: { clockIn: string | null; clockOut: string | null } | null;
  }[];
};

type AttendanceLog = {
  id: string;
  date: string;
  clockIn: string | null;
  clockOut: string | null;
  totalHours: number | null;
  staff: { user: { name: string | null; email: string } };
};

function statusBadge(status: string) {
  switch (status) {
    case "clocked_in":
      return <CalmChip tone="done">Clocked in</CalmChip>;
    case "late":
      return <CalmChip tone="needs">Late</CalmChip>;
    case "clocked_out":
      return <CalmChip tone="neutral">Clocked out</CalmChip>;
    case "freelancer":
      return <CalmChip tone="neutral">Freelancer</CalmChip>;
    default:
      return <CalmChip tone="wine">Absent</CalmChip>;
  }
}

function hm(v: string) {
  return new Date(v).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });
}

export function AttendanceDashboardClient() {
  const [today, setToday] = useState<TodaySummary | null>(null);
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [resumptionTime, setResumptionTime] = useState("09:00");
  const [savingTime, setSavingTime] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [thisMonth, setThisMonth] = useState<MonthTotals | null>(null);
  const [gridKey, setGridKey] = useState(0);

  const refresh = useCallback(async () => {
    const [todayRes, logsRes, qrRes, settingsRes] = await Promise.all([
      fetch("/api/attendance/today"),
      fetch("/api/attendance?limit=20"),
      fetch("/api/qr/current"),
      fetch("/api/attendance/settings"),
    ]);

    if (todayRes.ok) {
      setToday((await todayRes.json()) as TodaySummary);
    } else {
      toast.error("Failed to load today's attendance");
    }

    if (logsRes.ok) {
      const data = (await logsRes.json()) as { items: AttendanceLog[] };
      setLogs(data.items);
    }

    if (qrRes.ok) {
      const data = (await qrRes.json()) as { code: string };
      const payload = JSON.stringify({
        code: data.code,
        date: new Date().toISOString().slice(0, 10),
        location: "Atelier Floor",
      });
      const url = await QRCode.toDataURL(payload, { width: 200, margin: 2 });
      setQrDataUrl(url);
    } else {
      setQrDataUrl(null);
    }

    if (settingsRes.ok) {
      const data = (await settingsRes.json()) as { resumptionTime: string };
      setResumptionTime(data.resumptionTime);
    }

    setLoading(false);
    setGridKey((k) => k + 1);
  }, []);

  async function saveResumptionTime() {
    setSavingTime(true);
    try {
      const res = await fetch("/api/attendance/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumptionTime }),
      });
      if (!res.ok) {
        toast.error("Failed to save resumption time");
        return;
      }
      toast.success("Resumption time saved");
      await refresh();
    } finally {
      setSavingTime(false);
    }
  }

  async function regenerateQr() {
    setRegenerating(true);
    try {
      const res = await fetch("/api/qr/regenerate", { method: "POST" });
      const data = (await res.json()) as { dataUrl?: string; error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to regenerate QR");
        return;
      }
      if (data.dataUrl) setQrDataUrl(data.dataUrl);
      toast.success("QR code regenerated");
    } finally {
      setRegenerating(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (loading) {
    return <p className="font-sans text-sm text-text-mid">Loading attendance…</p>;
  }

  const staffCount = today?.staff.length ?? 0;
  const monthIn = thisMonth ? thisMonth.onTime + thisMonth.late : 0;

  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Attendance"
        sub={
          <>
            Who came in, and when. {today ? formatDate(today.date) : "Today"} · work starts{" "}
            {today?.resumptionTime ?? "09:00"}
          </>
        }
        actions={
          <button type="button" className={calmBtnSecondary} onClick={() => void refresh()}>
            Refresh
          </button>
        }
      />

      <CalmKpis
        items={[
          {
            label: "In today",
            value: staffCount ? `${today?.summary.clockedIn ?? 0} of ${staffCount}` : String(today?.summary.clockedIn ?? 0),
            tone: "done",
          },
          { label: "Late today", value: String(today?.summary.late ?? 0), tone: (today?.summary.late ?? 0) > 0 ? "needs" : "neutral" },
          { label: "Absent today", value: String(today?.summary.absent ?? 0), tone: (today?.summary.absent ?? 0) > 0 ? "wine" : "neutral" },
          {
            label: "On time this month",
            value: monthIn > 0 ? `${Math.round((thisMonth!.onTime / monthIn) * 100)}%` : "—",
            hint: monthIn > 0 ? `${thisMonth!.onTime} of ${monthIn} clock-ins` : "No clock-ins yet this month",
          },
        ]}
      />

      <AttendanceGridCard refreshKey={gridKey} onThisMonth={setThisMonth} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className={`${calmCard} min-w-0 p-5 sm:p-6`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-[24px] font-semibold text-ink">Today</h2>
            <span className="font-sans text-xs text-text-light">
              {staffCount} on the team
              {today?.summary.freelancers ? `, ${today.summary.freelancers} freelance` : ""}
            </span>
          </div>
          {today && today.staff.length > 0 ? (
            <ul className="mt-4 space-y-2">
              {today.staff.map((member) => (
                <li
                  key={member.staffId}
                  className="calm-catalogue-row flex flex-wrap items-center gap-3 rounded-full border border-sand/70 px-3 py-2 sm:flex-nowrap"
                >
                  <span className="calm-avatar !h-9 !w-9" data-tone={avatarTone(member.name)} aria-hidden>
                    {getInitials(member.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-sans text-sm text-ink">{member.name}</p>
                    <p className="truncate font-sans text-xs text-text-light">{departmentLabel(member.department)}</p>
                  </div>
                  <span className="font-sans text-xs tabular-nums text-text-mid">
                    {member.log?.clockIn ? `In ${hm(member.log.clockIn)}` : ""}
                    {member.log?.clockOut ? ` · out ${hm(member.log.clockOut)}` : ""}
                  </span>
                  {statusBadge(member.status)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 font-sans text-sm text-text-mid">No staff to show.</p>
          )}
        </section>

        <aside className="space-y-4">
          <section className={`${calmCard} p-5`}>
            <h2 className="font-display text-[22px] font-semibold text-ink">Clock-in QR</h2>
            <p className="mt-1 font-sans text-xs text-text-mid">
              Show it at{" "}
              <a href="/attendance/qr" className="text-nut underline" target="_blank" rel="noreferrer">
                /attendance/qr
              </a>
            </p>
            {qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- a data URL made in the browser
              <img src={qrDataUrl} alt="Attendance QR code" className="mx-auto mt-4 rounded-xl border border-sand" />
            ) : (
              <p className="mt-4 font-sans text-sm text-text-mid">No active QR code</p>
            )}
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                className={calmBtnSecondary}
                disabled={regenerating}
                aria-busy={regenerating || undefined}
                onClick={() => void regenerateQr()}
              >
                {regenerating ? "Making a new code…" : "New QR code now"}
              </button>
              {qrDataUrl ? (
                <a href={qrDataUrl} download="attendance-qr.png" className="text-center font-sans text-xs text-nut underline">
                  Download PNG
                </a>
              ) : null}
            </div>
          </section>

          <section className={`${calmCard} p-5`}>
            <h2 className="font-display text-[22px] font-semibold text-ink">Late after</h2>
            <p className="mt-1 font-sans text-xs text-text-mid">
              Clocking in after this time counts as late. HR gets an alert from the daily check.
            </p>
            <div className="mt-4 flex items-end gap-2">
              <label className="block flex-1">
                <span className={calmLabel}>Work starts</span>
                <input
                  type="time"
                  value={resumptionTime}
                  onChange={(e) => setResumptionTime(e.target.value)}
                  className={`${calmInput} mt-1.5`}
                />
              </label>
              <button
                type="button"
                className={calmBtnPrimary}
                disabled={savingTime}
                aria-busy={savingTime || undefined}
                onClick={() => void saveResumptionTime()}
              >
                Save
              </button>
            </div>
          </section>
        </aside>
      </div>

      <section className="space-y-2">
        <h2 className={calmLabel}>Recent clock-ins</h2>
        <div className="overflow-x-auto">
          <table className="pill-rows w-full min-w-[640px] text-left font-sans text-sm">
            <thead>
              <tr className="text-10px font-semibold uppercase tracking-[0.12em] text-text-light">
                <th className="px-4 py-2">Staff</th>
                <th className="px-4 py-2">Date</th>
                <th className="px-4 py-2">Clock in</th>
                <th className="px-4 py-2">Clock out</th>
                <th className="px-4 py-2 text-right">Hours</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => {
                const name = log.staff.user.name ?? log.staff.user.email;
                return (
                  <tr key={log.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="calm-avatar !h-8 !w-8 !text-11px" data-tone={avatarTone(name)} aria-hidden>
                          {getInitials(name)}
                        </span>
                        <span className="text-ink">{name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-text-mid">{formatDate(log.date)}</td>
                    <td className="px-4 py-3 tabular-nums">{log.clockIn ? hm(log.clockIn) : "—"}</td>
                    <td className="px-4 py-3 tabular-nums">{log.clockOut ? hm(log.clockOut) : "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {log.totalHours != null ? `${log.totalHours}h` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
