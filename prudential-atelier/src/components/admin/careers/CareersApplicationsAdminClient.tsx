"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { format } from "date-fns";
import { ChevronRight } from "lucide-react";
import type { ApplicationStatus, JobApplication, JobPosting } from "@prisma/client";
import { avatarTone, getInitials } from "@/lib/utils";
import { CalmChip, CalmChipRow, CalmSearch } from "@/components/admin/calm-house/CalmHouse";

type AppRow = JobApplication & { job: { title: string; slug: string } };

const STATUSES: ApplicationStatus[] = [
  "NEW",
  "REVIEWED",
  "SHORTLISTED",
  "INTERVIEWED",
  "REJECTED",
  "HIRED",
];

const STATUS_LABEL: Record<ApplicationStatus, string> = {
  NEW: "New",
  REVIEWED: "Reviewed",
  SHORTLISTED: "Shortlisted",
  INTERVIEWED: "Interviewed",
  REJECTED: "Declined",
  HIRED: "Hired",
};

const STATUS_TONE: Record<ApplicationStatus, "done" | "needs" | "wine" | "neutral"> = {
  NEW: "needs",
  REVIEWED: "neutral",
  SHORTLISTED: "needs",
  INTERVIEWED: "neutral",
  REJECTED: "wine",
  HIRED: "done",
};

export function CareersApplicationsAdminClient({
  applications,
  jobs,
  initialJobId = "",
}: {
  applications: AppRow[];
  jobs: Pick<JobPosting, "id" | "title">[];
  initialJobId?: string;
}) {
  const [jobId, setJobId] = useState(initialJobId);
  const [status, setStatus] = useState<ApplicationStatus | "">("");
  const [pfaOnly, setPfaOnly] = useState(false);
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return applications.filter((a) => {
      if (jobId && a.jobId !== jobId) return false;
      if (status && a.status !== status) return false;
      if (pfaOnly && !a.isPFAApplication) return false;
      if (needle && !`${a.fullName} ${a.email}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [applications, jobId, status, pfaOnly, q]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <CalmSearch value={q} onChange={setQ} placeholder="Name or email" label="Search applicants" className="lg:w-64" />
        <label className="sr-only" htmlFor="applications-job">
          Role
        </label>
        <select
          id="applications-job"
          value={jobId}
          onChange={(e) => setJobId(e.target.value)}
          className="h-11 rounded-full border border-sand/70 bg-bg-card px-4 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
        >
          <option value="">All roles</option>
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.title}
            </option>
          ))}
        </select>
        <label className="inline-flex min-h-[40px] items-center gap-2 font-sans text-sm text-ink">
          <input
            type="checkbox"
            checked={pfaOnly}
            onChange={(e) => setPfaOnly(e.target.checked)}
            className="h-4 w-4 accent-[#442913]"
          />
          PFA only
        </label>
      </div>
      <CalmChipRow label="Filter by status">
        <CalmChip active={status === ""} onClick={() => setStatus("")} count={applications.length}>
          All
        </CalmChip>
        {STATUSES.map((s) => (
          <CalmChip
            key={s}
            active={status === s}
            onClick={() => setStatus(s)}
            count={applications.filter((a) => a.status === s).length}
          >
            {STATUS_LABEL[s]}
          </CalmChip>
        ))}
      </CalmChipRow>

      <div className="card-surface overflow-x-auto rounded-2xl px-2">
        <table className="pill-rows w-full min-w-[860px] text-left text-sm">
          <thead className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">
            <tr>
              <th className="p-3">Applicant</th>
              <th className="p-3">Role</th>
              <th className="p-3">Applied</th>
              <th className="p-3">Status</th>
              <th className="p-3">PFA</th>
              <th className="p-3">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center font-sans text-sm text-text-mid">
                  {applications.length === 0 ? "No applications yet." : "Nothing here with this filter."}
                </td>
              </tr>
            ) : null}
            {filtered.map((a) => (
              <tr key={a.id} className="pill-clickable relative">
                <td className="p-3">
                  <span className="flex items-center gap-3">
                    <span className="calm-avatar" data-tone={avatarTone(a.fullName)} aria-hidden>
                      {getInitials(a.fullName)}
                    </span>
                    <span className="min-w-0">
                      <Link
                        href={`/admin/careers/applications/${a.id}`}
                        className="block font-sans font-medium text-ink after:absolute after:inset-0 after:rounded-full focus-visible:outline-none"
                      >
                        {a.fullName}
                      </Link>
                      <span className="block truncate font-sans text-xs text-text-mid">{a.email}</span>
                    </span>
                  </span>
                </td>
                <td className="p-3 font-sans text-text-mid">{a.job.title}</td>
                <td className="whitespace-nowrap p-3 font-sans text-text-mid">
                  {format(new Date(a.createdAt), "d MMM yyyy")}
                </td>
                <td className="p-3">
                  <span className="calm-chip" data-tone={STATUS_TONE[a.status]}>
                    {STATUS_LABEL[a.status]}
                  </span>
                </td>
                <td className="p-3 font-sans text-text-mid">
                  {a.isPFAApplication && a.pfaVerified ? (
                    <span className="calm-chip" data-tone="done">
                      Verified
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="p-3">
                  <span className="flex items-center justify-end gap-2">
                    {a.cvUrl ? (
                      <a
                        href={a.cvUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="relative z-[1] inline-flex min-h-[36px] items-center rounded-full border border-sand/70 bg-bg-card px-3 font-sans text-xs text-choc hover:border-lightbr"
                      >
                        CV
                      </a>
                    ) : null}
                    <span className="pill-chevron" aria-hidden>
                      <ChevronRight className="h-4 w-4" />
                    </span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
