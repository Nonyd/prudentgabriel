"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import toast from "react-hot-toast";
import { CheckCircle2, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { AttendanceGrid, AttendanceLegend } from "@/components/common/AttendanceGrid";
import { QRScanner } from "@/components/staff/QRScanner";
import { StaffCardTitle, StaffFigure, StaffPageHeader, StaffSectionLabel } from "@/components/staff/StaffPageHeader";
import type { AttendanceGridData } from "@/lib/attendance-grid";

type ClockStatus = {
  isClockedIn: boolean;
  log: { clockIn: string | null; clockOut: string | null; totalHours: number | null } | null;
  employmentType: string;
};

type AssignmentOption = { orderId: string; label: string };

type HistoryRow = {
  date: string;
  clockIn: string | null;
  clockOut: string | null;
  totalHours: number | null;
  taskNote: string | null;
};

export default function StaffTimePage() {
  const [status, setStatus] = useState<ClockStatus | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [month, setMonth] = useState<AttendanceGridData | null>(null);
  const [monthLoading, setMonthLoading] = useState(false);
  const [assignments, setAssignments] = useState<AssignmentOption[]>([]);
  const [manualCode, setManualCode] = useState("");
  const [taskNote, setTaskNote] = useState("");
  const [selectedOrder, setSelectedOrder] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingCode, setPendingCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [clockInSuccessAt, setClockInSuccessAt] = useState<Date | null>(null);
  const scanLockRef = useRef(false);

  const refresh = useCallback(async () => {
    const [statusRes, historyRes, tasksRes] = await Promise.all([
      fetch("/api/staff/clock-status"),
      fetch("/api/staff/attendance-history"),
      fetch("/api/staff/tasks?filter=active"),
    ]);
    if (statusRes.ok) setStatus((await statusRes.json()) as ClockStatus);
    if (historyRes.ok) {
      const d = (await historyRes.json()) as { items: HistoryRow[]; month: AttendanceGridData };
      setHistory(d.items);
      setMonth(d.month);
    }
    if (tasksRes.ok) {
      const d = (await tasksRes.json()) as {
        items: { orderId: string; orderRef: string; outfitDescription: string | null }[];
      };
      setAssignments(
        d.items.map((i) => ({
          orderId: i.orderId,
          label: `${i.orderRef} — ${i.outfitDescription ?? "Order"}`,
        })),
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const openMonth = async (firstDay: string) => {
    setMonthLoading(true);
    try {
      const res = await fetch(`/api/staff/attendance-history?month=${firstDay.slice(0, 7)}`);
      if (!res.ok) throw new Error("month");
      setMonth(((await res.json()) as { month: AttendanceGridData }).month);
    } catch {
      toast.error("Could not open that month");
    } finally {
      setMonthLoading(false);
    }
  };

  const submitClockIn = useCallback(
    async (code: string, note: string, fromQr = false) => {
      if (actionLoading || scanLockRef.current) return;
      scanLockRef.current = true;
      setActionLoading(true);
      try {
        const res = await fetch("/api/attendance/clock-in", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ qrCode: code, taskNote: note }),
        });
        const data = (await res.json()) as { message?: string; error?: string; clockIn?: string };
        if (!res.ok) {
          toast.error(data.error ?? "Clock-in failed");
          scanLockRef.current = false;
          return;
        }
        setClockInSuccessAt(new Date(data.clockIn ?? Date.now()));
        setConfirmOpen(false);
        setManualCode("");
        await refresh();
        if (!fromQr) {
          toast.success(data.message ?? "Clocked in");
        }
      } finally {
        setActionLoading(false);
        setTimeout(() => {
          scanLockRef.current = false;
        }, 2000);
      }
    },
    [actionLoading, refresh],
  );

  const onQrScan = useCallback(
    (code: string) => {
      void submitClockIn(code, taskNote, true);
    },
    [submitClockIn, taskNote],
  );

  const onManualSubmit = () => {
    const code = manualCode.trim();
    if (!code) {
      toast.error("Enter the QR code from the workstation display");
      return;
    }
    setPendingCode(code);
    setConfirmOpen(true);
  };

  const clockOut = async () => {
    setActionLoading(true);
    try {
      const res = await fetch("/api/attendance/clock-out", { method: "POST" });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Clock-out failed");
        return;
      }
      setClockInSuccessAt(null);
      toast.success(data.message ?? "Clocked out");
      void refresh();
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-choc" aria-label="Loading" />
      </div>
    );
  }

  const hoursToday = status?.log?.totalHours;
  const successTime = clockInSuccessAt ?? (status?.log?.clockIn ? new Date(status.log.clockIn) : null);
  const mine = month?.rows[0] ?? null;
  const daysIn = mine ? mine.onTime + mine.late : 0;
  const when = !month || month.isCurrent ? "this month" : `in ${month.title}`;

  return (
    <div className="space-y-6">
      <StaffPageHeader title="My time" subtitle="Your clock-ins, month by month. Ask the manager if something looks wrong." />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StaffFigure label={`Hours ${when}`} value={mine ? `${mine.hours.toFixed(1)} h` : "—"} />
        <StaffFigure
          label={`On time ${when}`}
          value={daysIn > 0 ? `${mine!.onTime} of ${daysIn}` : "—"}
          tone={daysIn > 0 ? "done" : undefined}
        />
        <StaffFigure label={`Late ${when}`} value={mine ? mine.late : "—"} />
        <StaffFigure
          label="Today"
          value={hoursToday != null ? `${hoursToday.toFixed(1)} h` : status?.isClockedIn ? "On" : "—"}
          tone={status?.isClockedIn ? "done" : undefined}
        />
      </div>

      {status?.employmentType === "FREELANCER" ? (
        <p className="staff-card p-5 font-sans text-sm text-text-mid">Freelancers are not required to clock in.</p>
      ) : status?.isClockedIn ? (
        <section className="calm-staff-clock px-6 py-5 md:max-w-md" data-state="in">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-1 h-5 w-5 shrink-0" aria-hidden />
            <div>
              <p className="font-sans text-14px opacity-85">On the clock since</p>
              <p className="mt-0.5 font-display text-40px font-semibold leading-tight">
                {successTime ? format(successTime, "h:mm a") : "—"}
              </p>
              {hoursToday != null ? (
                <p className="mt-1 font-sans text-13px opacity-85">You worked {hoursToday.toFixed(2)}h today</p>
              ) : null}
            </div>
          </div>
          <button type="button" className="calm-staff-clock-btn mt-4" onClick={() => void clockOut()} disabled={actionLoading}>
            {actionLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Clocking out" /> : "Clock out"}
          </button>
        </section>
      ) : (
        <section className="staff-card space-y-4 p-5 md:p-6">
          <div>
            <StaffCardTitle>Clock in</StaffCardTitle>
            <p className="mt-1 font-sans text-14px text-text-mid">Scan the QR code on the workstation display.</p>
          </div>

          {clockInSuccessAt ? (
            <div className="flex items-center gap-3 rounded-2xl border border-success/30 bg-success-soft p-4" role="status">
              <CheckCircle2 className="h-6 w-6 shrink-0 text-success" aria-hidden />
              <p className="font-sans text-sm font-medium text-success">Clocked in at {format(clockInSuccessAt, "h:mm a")}</p>
            </div>
          ) : null}

          <div className="overflow-hidden rounded-2xl">
            <QRScanner onScan={onQrScan} active={!actionLoading && !status?.isClockedIn} />
          </div>

          {actionLoading ? (
            <div className="flex items-center justify-center gap-2 py-2 font-sans text-sm text-text-mid">
              <Loader2 className="h-4 w-4 animate-spin" />
              Recording clock-in…
            </div>
          ) : null}

          <div className="border-t border-sand/60 pt-4">
            <p className="mb-2 font-sans text-13px text-text-mid">Or enter the code manually</p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Enter QR code manually"
                aria-label="QR code"
                className="min-h-[44px] w-full rounded-full border border-sand bg-bg-card px-4 font-sans text-sm text-ink focus:border-nut focus:outline-none"
              />
              <Button className="sm:w-auto sm:shrink-0" onClick={onManualSubmit} disabled={actionLoading}>
                Continue
              </Button>
            </div>
          </div>
        </section>
      )}

      {month && mine ? (
        <section className="staff-card min-w-0 p-5 md:p-6" aria-label="Your month">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="calm-grid-nav"
                aria-label="Previous month"
                disabled={monthLoading}
                onClick={() => void openMonth(month.prev)}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </button>
              <button
                type="button"
                className="calm-grid-nav"
                aria-label="Next month"
                disabled={monthLoading || !month.next}
                onClick={() => month.next && void openMonth(month.next)}
              >
                <ChevronRight className="h-4 w-4" aria-hidden />
              </button>
              <div aria-live="polite">
                <StaffCardTitle>{month.title}</StaffCardTitle>
              </div>
            </div>
            <AttendanceLegend />
          </div>
          <AttendanceGrid grid={month} caption={`Your attendance, ${month.title}`} />
        </section>
      ) : null}

      <section className="space-y-2">
        <StaffSectionLabel>Last 30 days</StaffSectionLabel>
        {history.length === 0 ? (
          <p className="py-8 text-center font-display text-24px text-text-mid">No clock-ins yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="pill-rows w-full min-w-[360px] border-separate text-left font-sans text-14px">
              <thead>
                <tr className="text-13px text-text-light">
                  <th className="px-5 pb-1 font-normal">Date</th>
                  <th className="px-3 pb-1 font-normal">In</th>
                  <th className="px-3 pb-1 font-normal">Out</th>
                  <th className="px-5 pb-1 text-right font-normal">Hours</th>
                </tr>
              </thead>
              <tbody>
                {history.map((row) => (
                  <tr key={row.date}>
                    <td className="rounded-l-full px-5 py-2 text-ink">
                      {format(new Date(row.date), "EEE d MMM")}
                      {row.taskNote ? (
                        <span className="block max-w-[260px] truncate text-13px text-text-light">{row.taskNote}</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-text-mid">{row.clockIn ? format(new Date(row.clockIn), "HH:mm") : "—"}</td>
                    <td className="px-3 py-2 text-text-mid">{row.clockOut ? format(new Date(row.clockOut), "HH:mm") : "—"}</td>
                    <td className="rounded-r-full px-5 py-2 text-right font-medium text-ink">
                      {row.totalHours?.toFixed(1) ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Confirm clock in">
        <div className="space-y-4">
          <p className="font-sans text-sm text-text-mid">What will you be working on today?</p>
          {assignments.length > 0 ? (
            <select
              value={selectedOrder}
              onChange={(e) => {
                setSelectedOrder(e.target.value);
                const opt = assignments.find((a) => a.orderId === e.target.value);
                if (opt) setTaskNote(opt.label);
              }}
              aria-label="Assigned order"
              className="min-h-[44px] w-full rounded-full border border-sand bg-bg-card px-4 font-sans text-sm text-ink"
            >
              <option value="">Select assigned order</option>
              {assignments.map((a) => (
                <option key={a.orderId} value={a.orderId}>
                  {a.label}
                </option>
              ))}
            </select>
          ) : null}
          <input
            value={taskNote}
            onChange={(e) => setTaskNote(e.target.value)}
            placeholder="Describe your task"
            aria-label="Task"
            className="min-h-[44px] w-full rounded-full border border-sand bg-bg-card px-4 font-sans text-sm text-ink focus:border-nut focus:outline-none"
          />
          <Button className="w-full" disabled={actionLoading} onClick={() => void submitClockIn(pendingCode, taskNote)}>
            {actionLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm clock in"}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
