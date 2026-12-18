"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { format } from "date-fns";
import { ChevronRight, Loader2 } from "lucide-react";
import { EndOfDayCard } from "@/components/staff/EndOfDayCard";
import { useStaffViewer } from "@/components/staff/StaffShell";
import { StaffCardTitle, StaffPageHeader } from "@/components/staff/StaffPageHeader";

type DashboardData = {
  clockStatus: {
    isClockedIn: boolean;
    clockIn: string | null;
    taskNote: string | null;
    hoursToday: number | null;
  };
  assignments: {
    id: string;
    orderId: string;
    orderRef: string;
    outfitDescription: string | null;
    clientFirstName: string;
    role: string;
    deliveryDate: string | null;
    status: string;
    daysUntilDelivery: number | null;
  }[];
  summary: {
    hoursToday: number;
    tasksCompletedWeek: number;
    attendanceScore: number | null;
  };
};

const RING = 213.6; // 2πr for r = 34

function greeting(now: Date) {
  const h = now.getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

/** How near the delivery is, as a calm chip. */
function deliveryChip(days: number | null) {
  if (days == null) return null;
  if (days < 0) return { tone: "wine", text: `Late · ${Math.abs(days)} day${days === -1 ? "" : "s"}` };
  if (days === 0) return { tone: "needs", text: "Due today" };
  if (days <= 7) return { tone: "needs", text: `${days} day${days === 1 ? "" : "s"} left` };
  return { tone: "done", text: `${days} days left` };
}

export default function StaffDashboardPage() {
  const { name } = useStaffViewer();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetch("/api/staff/dashboard")
      .then((r) => r.json())
      .then((d) => setData(d as DashboardData))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-choc" aria-label="Loading" />
      </div>
    );
  }

  if (!data) {
    return <p className="font-sans text-sm text-text-mid">Unable to load dashboard.</p>;
  }

  const { clockStatus, assignments, summary } = data;
  const now = new Date();
  const firstName = name.trim().split(/\s+/)[0] ?? "";
  const score = summary.attendanceScore != null ? Math.max(0, Math.min(100, Math.round(summary.attendanceScore))) : null;

  const subtitle = [
    format(now, "EEEE d MMMM"),
    assignments.length === 0
      ? "nothing assigned to you right now"
      : `${assignments.length} piece${assignments.length === 1 ? "" : "s"} in your hands`,
  ].join(" · ");

  return (
    <div className="space-y-6">
      <StaffPageHeader title={`${greeting(now)}${firstName ? `, ${firstName}` : ""}.`} subtitle={subtitle} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="flex flex-col gap-6">
          {/* Clocking in happens on the Time page (QR at the workstation); this card says where she stands. */}
          <section className="calm-staff-clock px-6 py-5" data-state={clockStatus.isClockedIn ? "in" : "out"}>
            <p className="font-sans text-14px opacity-85">
              {clockStatus.isClockedIn ? "On the clock since" : "You haven’t clocked in yet today"}
            </p>
            <p className="mb-4 mt-1 font-display text-40px font-semibold leading-tight">
              {clockStatus.isClockedIn && clockStatus.clockIn ? format(new Date(clockStatus.clockIn), "h:mm a") : "—"}
            </p>
            {clockStatus.isClockedIn && clockStatus.taskNote ? (
              <p className="-mt-2 mb-4 font-sans text-13px opacity-85">Working on: {clockStatus.taskNote}</p>
            ) : null}
            <Link href="/staff/time" className="calm-staff-clock-btn">
              {clockStatus.isClockedIn ? "Clock out" : "Clock in now"}
            </Link>
          </section>

          <section className="staff-card px-6 py-5">
            <div className="flex items-center gap-5">
              <svg
                width="84"
                height="84"
                viewBox="0 0 84 84"
                role="img"
                aria-label={score != null ? `Attendance ${score}%` : "No attendance score yet"}
                className="shrink-0"
              >
                <circle cx="42" cy="42" r="34" fill="none" stroke="currentColor" strokeWidth="9" className="text-sand/50" />
                {score != null ? (
                  <circle
                    cx="42"
                    cy="42"
                    r="34"
                    fill="none"
                    stroke="#2f5e3d"
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={RING}
                    strokeDashoffset={(RING * (1 - score / 100)).toFixed(1)}
                    transform="rotate(-90 42 42)"
                    className="calm-staff-ring"
                  />
                ) : null}
              </svg>
              <div className="min-w-0">
                <p className="font-display text-32px font-semibold leading-tight text-choc">
                  {score != null ? `${score}%` : "—"}
                  <span className="ml-2 font-sans text-14px font-normal text-text-mid">attendance</span>
                </p>
                <p className="mt-1 font-sans text-14px text-text-mid">
                  {summary.hoursToday.toFixed(1)}h today · {summary.tasksCompletedWeek} finished this week
                </p>
              </div>
            </div>
          </section>
        </div>

        <section className="staff-card px-5 py-5 md:px-6">
          <StaffCardTitle className="mb-2">My pieces</StaffCardTitle>
          {assignments.length === 0 ? (
            <p className="py-6 font-sans text-14px text-text-mid">No active assignments right now.</p>
          ) : (
            <ul className="divide-y divide-sand/50">
              {assignments.map((a) => {
                const chip = deliveryChip(a.daysUntilDelivery);
                return (
                  <li key={a.id}>
                    <Link
                      href={`/staff/orders/${a.orderId}`}
                      className="group -mx-2 flex items-center gap-4 rounded-xl px-2 py-3.5 transition-colors hover:bg-sand/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#c9a84c]"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-sans text-15px font-medium text-ink">
                          {a.outfitDescription ?? "Bespoke order"}
                        </span>
                        <span className="mt-0.5 block truncate font-sans text-13px text-text-mid">
                          {a.clientFirstName} · {a.role} · {a.orderRef}
                        </span>
                      </span>
                      <span className="hidden shrink-0 text-right sm:block">
                        {a.deliveryDate ? (
                          <span className="block font-sans text-13px text-text-mid">
                            {format(new Date(a.deliveryDate), "d MMM")}
                          </span>
                        ) : null}
                      </span>
                      {chip ? (
                        <span className="calm-chip shrink-0" data-tone={chip.tone}>
                          {chip.text}
                        </span>
                      ) : null}
                      <span className="pill-chevron shrink-0 group-hover:bg-[#442913] group-hover:text-[#f7f2ec]" aria-hidden>
                        <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <EndOfDayCard />
    </div>
  );
}
