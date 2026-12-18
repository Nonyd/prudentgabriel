"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { ChevronRight } from "lucide-react";
import type { JobPosting } from "@prisma/client";
import { JOB_TYPE_LABELS } from "@/lib/job-custom-fields";
import { applicationsClosed } from "@/lib/job-deadline";
import { CalmChip, CalmChipRow, CalmSearch } from "@/components/admin/calm-house/CalmHouse";

type JobRow = JobPosting & { _count: { applications: number } };

type Status = "Live" | "Draft" | "Expired";

function statusFor(job: JobRow): { label: Status; tone: "done" | "needs" | "neutral" } {
  if (applicationsClosed(job)) return { label: "Expired", tone: "needs" };
  if (job.isPublished) return { label: "Live", tone: "done" };
  return { label: "Draft", tone: "neutral" };
}

const FILTERS: ("All" | Status)[] = ["All", "Live", "Draft", "Expired"];

export function CareersJobsAdminClient({ jobs }: { jobs: JobRow[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [q, setQ] = useState("");

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return jobs.filter((job) => {
      if (filter !== "All" && statusFor(job).label !== filter) return false;
      if (!needle) return true;
      return `${job.title} ${job.department}`.toLowerCase().includes(needle);
    });
  }, [jobs, filter, q]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <CalmSearch value={q} onChange={setQ} placeholder="Role or department" label="Search roles" className="sm:w-72" />
        <CalmChipRow label="Filter roles">
          {FILTERS.map((f) => (
            <CalmChip
              key={f}
              active={filter === f}
              onClick={() => setFilter(f)}
              count={f === "All" ? jobs.length : jobs.filter((j) => statusFor(j).label === f).length}
            >
              {f}
            </CalmChip>
          ))}
        </CalmChipRow>
      </div>

      <div className="card-surface overflow-x-auto rounded-2xl px-2">
        <table className="pill-rows w-full min-w-[820px] text-left text-sm">
          <thead className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">
            <tr>
              <th className="p-3">Role</th>
              <th className="p-3">Department</th>
              <th className="p-3">Type</th>
              <th className="p-3">Closes</th>
              <th className="p-3 text-right">Applied</th>
              <th className="p-3">Status</th>
              <th className="p-3">
                <span className="sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center font-sans text-sm text-text-mid">
                  {jobs.length === 0 ? "No job postings yet." : "Nothing here with this filter."}
                </td>
              </tr>
            ) : (
              rows.map((job) => {
                const status = statusFor(job);
                return (
                  <tr key={job.id} className="pill-clickable relative">
                    <td className="p-3 font-sans">
                      <Link
                        href={`/admin/careers/${job.id}/edit`}
                        className="font-medium text-ink after:absolute after:inset-0 after:rounded-full focus-visible:outline-none"
                      >
                        {job.title}
                      </Link>
                    </td>
                    <td className="p-3 font-sans text-text-mid">{job.department}</td>
                    <td className="p-3 font-sans text-text-mid">{JOB_TYPE_LABELS[job.type]}</td>
                    <td className="whitespace-nowrap p-3 font-sans text-text-mid">
                      {job.deadline ? format(new Date(job.deadline), "d MMM yyyy") : "—"}
                    </td>
                    <td className="p-3 text-right font-sans tabular-nums">
                      <Link
                        href={`/admin/careers/applications?job=${job.id}`}
                        className="relative z-[1] rounded-full px-2 py-1 hover:bg-sand/30 hover:underline"
                        aria-label={`${job._count.applications} applications for ${job.title}`}
                      >
                        {job._count.applications}
                      </Link>
                    </td>
                    <td className="p-3">
                      <span className="calm-chip" data-tone={status.tone}>
                        {status.label}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <span className="pill-chevron" aria-hidden>
                        <ChevronRight className="h-4 w-4" />
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
