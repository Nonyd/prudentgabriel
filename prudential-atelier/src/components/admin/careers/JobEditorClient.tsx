"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { JobPosting, JobType } from "@prisma/client";
import toast from "react-hot-toast";
import { CmsRichTextEditor } from "@/components/admin/content/CmsRichTextEditor";
import { Toggle } from "@/components/ui/Toggle";
import { CustomFieldBuilder } from "@/components/admin/careers/CustomFieldBuilder";
import { parseCustomFields, type CustomField } from "@/lib/job-custom-fields";
import { cn, slugifyText } from "@/lib/utils";
import { apiErrorMessage, focusField, isEmptyRichText, plainTextFromHtml } from "@/lib/form-errors";
import { jobTakesDeadline } from "@/lib/job-deadline";

const JOB_TYPES: JobType[] = ["FULL_TIME", "PART_TIME", "FREELANCE", "INTERNSHIP", "IT_PLACEMENT"];

type FieldKey = "title" | "department" | "location" | "description" | "requirements";

export function JobEditorClient({ job }: { job?: JobPosting }) {
  const router = useRouter();
  const isEdit = Boolean(job);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState(job?.title ?? "");
  const [department, setDepartment] = useState(job?.department ?? "");
  const [type, setType] = useState<JobType>(job?.type ?? "FULL_TIME");
  const [location, setLocation] = useState(job?.location ?? "Lagos, Nigeria");
  const [salaryRange, setSalaryRange] = useState(job?.salaryRange ?? "");
  const [deadline, setDeadline] = useState(
    job?.deadline ? new Date(job.deadline).toISOString().slice(0, 10) : "",
  );
  const [isPFAPosition, setIsPFAPosition] = useState(job?.isPFAPosition ?? false);
  const [description, setDescription] = useState(job?.description ?? "<p></p>");
  const [requirements, setRequirements] = useState(job?.requirements ?? "<p></p>");
  const [benefits, setBenefits] = useState(job?.benefits ?? "");
  const [customFields, setCustomFields] = useState<CustomField[]>(parseCustomFields(job?.customFields));
  const [isPublished, setIsPublished] = useState(job?.isPublished ?? false);
  const [slug, setSlug] = useState(job?.slug ?? "");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});

  function clearError(key: FieldKey) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function validate(): FieldKey | null {
    const next: Partial<Record<FieldKey, string>> = {};
    if (!title.trim()) next.title = "Add a job title";
    if (!department.trim()) next.department = "Add a department";
    if (!location.trim()) next.location = "Add a location";
    if (isEmptyRichText(description) || plainTextFromHtml(description).length < 10) {
      next.description = "Write a short description of the role (at least a sentence)";
    }
    if (isEmptyRichText(requirements) || plainTextFromHtml(requirements).length < 10) {
      next.requirements = "List what the role needs (at least a sentence)";
    }
    setFieldErrors(next);
    const order: FieldKey[] = ["title", "department", "location", "description", "requirements"];
    return order.find((k) => next[k]) ?? null;
  }

  async function save(publish: boolean) {
    const first = validate();
    if (first) {
      toast.error("Please complete the highlighted fields");
      focusField(`job-${first}`);
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        department: department.trim(),
        type,
        location: location.trim(),
        description,
        requirements,
        benefits: benefits || null,
        salaryRange: salaryRange.trim() || null,
        deadline: jobTakesDeadline(type) ? deadline || null : null,
        isPFAPosition,
        customFields,
        isPublished: publish ? true : isPublished,
        slug: slug.trim() || slugifyText(title),
      };
      const res = await fetch(isEdit ? `/api/admin/careers/jobs/${job!.id}` : "/api/admin/careers/jobs", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as unknown;
      if (!res.ok) {
        toast.error(apiErrorMessage(data, "Could not save job posting"));
        return;
      }
      toast.success(publish ? "Job published" : "Job saved");
      router.push("/admin/careers");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "mt-1 w-full min-h-[44px] rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-sans text-sm outline-none focus:border-lightbr focus-visible:ring-2 focus-visible:ring-gold/40";
  const errorInput = "border-[var(--error)] focus:border-[var(--error)]";

  return (
    <div className="max-w-3xl space-y-4">
      <section className="card-surface space-y-5 rounded-2xl p-5 sm:p-6">
        <h2 className="font-display text-2xl font-semibold leading-tight text-choc">The role</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2" data-field="job-title">
          <label htmlFor="job-title" className="font-sans text-xs text-text-mid">
            Job Title
          </label>
          <input
            id="job-title"
            className={cn(inputClass, fieldErrors.title && errorInput)}
            value={title}
            aria-invalid={fieldErrors.title ? true : undefined}
            onChange={(e) => {
              setTitle(e.target.value);
              clearError("title");
              if (!isEdit && !slug) setSlug(slugifyText(e.target.value));
            }}
          />
          {fieldErrors.title ? (
            <p role="alert" className="mt-1 font-sans text-xs text-[var(--error)]">
              {fieldErrors.title}
            </p>
          ) : null}
        </div>
        <div data-field="job-department">
          <label htmlFor="job-department" className="font-sans text-xs text-text-mid">
            Department
          </label>
          <input
            id="job-department"
            className={cn(inputClass, fieldErrors.department && errorInput)}
            value={department}
            aria-invalid={fieldErrors.department ? true : undefined}
            onChange={(e) => {
              setDepartment(e.target.value);
              clearError("department");
            }}
          />
          {fieldErrors.department ? (
            <p role="alert" className="mt-1 font-sans text-xs text-[var(--error)]">
              {fieldErrors.department}
            </p>
          ) : null}
        </div>
        <div>
          <label htmlFor="job-type" className="font-sans text-xs text-text-mid">
            Job Type
          </label>
          <select
            id="job-type"
            className={inputClass}
            value={type}
            onChange={(e) => setType(e.target.value as JobType)}
          >
            {JOB_TYPES.map((t) => (
              <option key={t} value={t}>
                {t.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </div>
        <div data-field="job-location">
          <label htmlFor="job-location" className="font-sans text-xs text-text-mid">
            Location
          </label>
          <input
            id="job-location"
            className={cn(inputClass, fieldErrors.location && errorInput)}
            value={location}
            aria-invalid={fieldErrors.location ? true : undefined}
            onChange={(e) => {
              setLocation(e.target.value);
              clearError("location");
            }}
          />
          {fieldErrors.location ? (
            <p role="alert" className="mt-1 font-sans text-xs text-[var(--error)]">
              {fieldErrors.location}
            </p>
          ) : null}
        </div>
        <div>
          <label htmlFor="job-salary" className="font-sans text-xs text-text-mid">
            Salary Range (optional)
          </label>
          <input
            id="job-salary"
            className={inputClass}
            value={salaryRange}
            onChange={(e) => setSalaryRange(e.target.value)}
          />
        </div>
        {jobTakesDeadline(type) ? (
          <div>
            <label htmlFor="job-deadline" className="font-sans text-xs text-text-mid">
              Application Deadline
            </label>
            <input
              id="job-deadline"
              type="date"
              className={inputClass}
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
            />
          </div>
        ) : (
          <div>
            <p className="font-sans text-xs text-text-mid">Application Deadline</p>
            <p className="mt-2 font-sans text-sm text-ink">
              None. IT placements take applications all year round.
            </p>
          </div>
        )}
        <div className="sm:col-span-2">
          <label htmlFor="job-slug" className="font-sans text-xs text-text-mid">
            Slug
          </label>
          <input id="job-slug" className={inputClass} value={slug} onChange={(e) => setSlug(e.target.value)} />
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-xl border border-sand/60 p-4">
        <div>
          <p className="font-sans text-sm text-ink">PFA Position</p>
          <p className="font-sans text-xs text-text-mid">Enable for IT/internship roles open to PFA students</p>
        </div>
        <Toggle checked={isPFAPosition} srLabel="PFA position" onChange={setIsPFAPosition} />
      </div>

      </section>

      <section className="card-surface space-y-5 rounded-2xl p-5 sm:p-6">
        <h2 className="font-display text-2xl font-semibold leading-tight text-choc">The words</h2>
      <div data-field="job-description" id="job-description">
        <p className="font-sans text-xs text-text-mid">Description</p>
        <div
          className={cn(
            "mt-1 rounded-xl",
            fieldErrors.description && "ring-2 ring-[var(--error)]/60",
          )}
        >
          <CmsRichTextEditor
            value={description}
            onChange={(v) => {
              setDescription(v);
              clearError("description");
            }}
          />
        </div>
        {fieldErrors.description ? (
          <p role="alert" className="mt-1 font-sans text-xs text-[var(--error)]">
            {fieldErrors.description}
          </p>
        ) : null}
      </div>
      <div data-field="job-requirements" id="job-requirements">
        <p className="font-sans text-xs text-text-mid">Requirements</p>
        <div
          className={cn(
            "mt-1 rounded-xl",
            fieldErrors.requirements && "ring-2 ring-[var(--error)]/60",
          )}
        >
          <CmsRichTextEditor
            value={requirements}
            onChange={(v) => {
              setRequirements(v);
              clearError("requirements");
            }}
          />
        </div>
        {fieldErrors.requirements ? (
          <p role="alert" className="mt-1 font-sans text-xs text-[var(--error)]">
            {fieldErrors.requirements}
          </p>
        ) : null}
      </div>
      <div>
        <p className="font-sans text-xs text-text-mid">Benefits</p>
        <div className="mt-1">
          <CmsRichTextEditor value={benefits || "<p></p>"} onChange={setBenefits} />
        </div>
      </div>

      </section>

      <section className="card-surface space-y-5 rounded-2xl p-5 sm:p-6">
        <h2 className="font-display text-2xl font-semibold leading-tight text-choc">Questions for applicants</h2>
      <div>
        <div>
          <CustomFieldBuilder fields={customFields} onChange={setCustomFields} />
        </div>
      </div>

      </section>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-[28px] border border-sand/70 bg-bg-card px-4 py-3 shadow-[0_10px_24px_rgba(68,41,19,0.10)]">
        <label className="flex items-center gap-3 font-sans text-sm text-ink">
          <Toggle checked={isPublished} srLabel="Published" onChange={setIsPublished} />
          Published
        </label>
        <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={() => void save(false)}
          className="min-h-[44px] rounded-full border border-sand/70 bg-bg-card px-5 py-2 font-sans text-sm text-ink transition-colors hover:border-lightbr disabled:opacity-50"
        >
          Save as draft
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void save(true)}
          className="min-h-[44px] rounded-full bg-choc px-5 py-2 font-sans text-sm font-medium text-ivory transition-colors hover:bg-nut"
        >
          Publish job
        </button>
        </div>
      </div>
    </div>
  );
}
