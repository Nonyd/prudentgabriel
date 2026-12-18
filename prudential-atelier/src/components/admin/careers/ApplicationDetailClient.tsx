"use client";

import { useState } from "react";
import { format } from "date-fns";
import { useRouter } from "next/navigation";
import type { ApplicationEmail, ApplicationStatus, JobApplication, JobPosting } from "@prisma/client";
import toast from "react-hot-toast";
import { FileText, Send } from "lucide-react";
import { CalmSection, calmPill } from "@/components/admin/calm-house/CalmHouse";
import { parseCustomFields, type CustomResponses } from "@/lib/job-custom-fields";

type ApplicationDetail = JobApplication & {
  job: JobPosting;
  emailsSent: ApplicationEmail[];
};

const STATUSES: ApplicationStatus[] = [
  "NEW",
  "REVIEWED",
  "SHORTLISTED",
  "INTERVIEWED",
  "REJECTED",
  "HIRED",
];

export function ApplicationDetailClient({ application }: { application: ApplicationDetail }) {
  const router = useRouter();
  const [status, setStatus] = useState(application.status);
  const [adminNotes, setAdminNotes] = useState(application.adminNotes ?? "");
  const [sendStatusEmail, setSendStatusEmail] = useState(true);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [busy, setBusy] = useState(false);

  const customFields = parseCustomFields(application.job.customFields);
  const responses = (application.customResponses ?? {}) as CustomResponses;

  async function saveStatus() {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/careers/applications/${application.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status, adminNotes, sendStatusEmail }),
      });
      if (!res.ok) {
        toast.error("Could not update application");
        return;
      }
      toast.success("Application updated");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function sendEmail() {
    if (!emailSubject.trim() || !emailBody.trim()) {
      toast.error("Subject and body are required");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/careers/applications/${application.id}/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ subject: emailSubject, body: emailBody }),
      });
      if (!res.ok) {
        toast.error("Could not send email");
        return;
      }
      toast.success("Email sent");
      setEmailSubject("");
      setEmailBody("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const docs = [
    { href: application.cvUrl, label: "CV" },
    { href: application.portfolioUrl, label: "Portfolio" },
    { href: application.schoolItLetter, label: "IT letter" },
    { href: application.schoolIdCard, label: "School ID" },
  ].filter((d): d is { href: string; label: string } => Boolean(d.href));

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <div className="min-w-0 space-y-4">
        <CalmSection title="Contact">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <div>
              <dt className="font-sans text-xs text-text-mid">Email</dt>
              <dd className="font-sans text-sm text-ink">
                <a href={`mailto:${application.email}`} className="hover:underline">
                  {application.email}
                </a>
              </dd>
            </div>
            <div>
              <dt className="font-sans text-xs text-text-mid">Phone</dt>
              <dd className="font-sans text-sm text-ink">{application.phone || "—"}</dd>
            </div>
            {application.yearsOfExp != null ? (
              <div>
                <dt className="font-sans text-xs text-text-mid">Experience</dt>
                <dd className="font-sans text-sm text-ink">{application.yearsOfExp}+ years</dd>
              </div>
            ) : null}
          </dl>
          {application.isPFAApplication && application.pfaVerified ? (
            <div className="mt-4 rounded-xl bg-success-soft p-3 font-sans text-sm text-success">
              <p className="font-medium">PFA verified</p>
              <p>{application.pfaRegNumber}</p>
              <p>
                {application.pfaStudentName} · {application.pfaCourse} · Y{application.pfaYear}
              </p>
              {application.universityName ? <p>University: {application.universityName}</p> : null}
            </div>
          ) : null}
        </CalmSection>

        {docs.length > 0 ? (
          <CalmSection title="Their work">
            <div className="flex flex-wrap gap-2">
              {docs.map((d) => (
                <a key={d.label} href={d.href} target="_blank" rel="noreferrer" className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-sand/70 bg-bg-card px-4 font-sans text-sm text-choc transition-colors hover:border-lightbr">
                  <FileText className="h-4 w-4" aria-hidden />
                  {d.label}
                </a>
              ))}
            </div>
          </CalmSection>
        ) : null}

        {application.coverLetter ? (
          <CalmSection title="Cover letter">
            <p className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink">{application.coverLetter}</p>
          </CalmSection>
        ) : null}

        {customFields.length > 0 ? (
          <CalmSection title="Answers">
            <dl>
              {customFields
                .filter((f) => f.type !== "section_heading")
                .map((f) => (
                  <div
                    key={f.id}
                    className="flex flex-col gap-1 border-t border-sand/50 py-3 first:border-t-0 sm:flex-row sm:justify-between sm:gap-6"
                  >
                    <dt className="font-sans text-sm text-text-mid">{f.label}</dt>
                    <dd className="font-sans text-sm text-ink sm:max-w-[60%] sm:text-right">
                      {Array.isArray(responses[f.id])
                        ? (responses[f.id] as string[]).join(", ")
                        : String(responses[f.id] ?? "—")}
                    </dd>
                  </div>
                ))}
            </dl>
          </CalmSection>
        ) : null}

        {application.emailsSent.length > 0 ? (
          <CalmSection title="History">
            <ul>
              {application.emailsSent.map((e) => (
                <li
                  key={e.id}
                  className="flex justify-between gap-4 border-t border-sand/50 py-3 font-sans text-sm first:border-t-0"
                >
                  <span className="text-ink">{e.subject}</span>
                  <span className="shrink-0 text-text-mid">{format(new Date(e.sentAt), "d MMM yyyy, HH:mm")}</span>
                </li>
              ))}
            </ul>
          </CalmSection>
        ) : null}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24">
        <CalmSection title="Decision">
          <label htmlFor="application-status" className="font-sans text-sm text-text-mid">
            Status
          </label>
          <select
            id="application-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
            className="mt-1 h-10 w-full rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0) + s.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
          <label className="mt-3 flex min-h-[32px] items-center gap-2 font-sans text-sm text-ink">
            <input
              type="checkbox"
              checked={sendStatusEmail}
              onChange={(e) => setSendStatusEmail(e.target.checked)}
              className="h-4 w-4 accent-[#442913]"
            />
            Email the applicant about the new status
          </label>
          <label htmlFor="application-notes" className="mt-4 block font-sans text-sm text-text-mid">
            Note
          </label>
          <textarea
            id="application-notes"
            value={adminNotes}
            onChange={(e) => setAdminNotes(e.target.value)}
            rows={4}
            className="mt-1 w-full rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void saveStatus()}
            className={calmPill("primary", "mt-3 w-full")}
          >
            Save
          </button>
        </CalmSection>

        <CalmSection title="Send an email">
          <label htmlFor="application-email-subject" className="sr-only">
            Subject
          </label>
          <input
            id="application-email-subject"
            value={emailSubject}
            onChange={(e) => setEmailSubject(e.target.value)}
            placeholder="Subject"
            className="h-10 w-full rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
          />
          <label htmlFor="application-email-body" className="sr-only">
            Message
          </label>
          <textarea
            id="application-email-body"
            value={emailBody}
            onChange={(e) => setEmailBody(e.target.value)}
            rows={4}
            placeholder="Message"
            className="mt-2 w-full rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void sendEmail()}
            className={calmPill("ghost", "mt-3 w-full")}
          >
            <Send className="h-4 w-4" aria-hidden />
            Send email
          </button>
        </CalmSection>
      </aside>
    </div>
  );
}
