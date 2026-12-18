"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { DEPARTMENT_GROUPS, departmentLabel } from "@/lib/staff-departments";
import toast from "react-hot-toast";
import {
  CalmPageHeader,
  calmBtnPrimary,
  calmBtnSecondary,
  calmCard,
  calmInput,
  calmLabel,
} from "@/components/admin/calm/CalmKit";

const EMPTY_FORM = {
  name: "",
  email: "",
  phone: "",
  department: "TAILOR",
  employmentType: "EMPLOYEE",
  skillTags: "",
  isActive: true,
};

/**
 * Invite a staff member. Open to anyone with "Invite staff" (or Staff). It only
 * ever creates a Staff account, and the person sets their own password from
 * the emailed link.
 */
export function StaffFormClient() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [invited, setInvited] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          phone: form.phone || undefined,
          department: form.department,
          employmentType: form.employmentType,
          skillTags: form.skillTags
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          isActive: form.isActive,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        item?: { id: string };
        invitedEmail?: string;
        canOpenProfile?: boolean;
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error ?? "Could not invite this staff member");
        return;
      }
      toast.success(`Invitation sent to ${data.invitedEmail ?? form.email}`);
      if (data.canOpenProfile && data.item?.id) {
        router.push(`/admin/staff/${data.item.id}`);
        return;
      }
      setInvited(data.invitedEmail ?? form.email);
      setForm(EMPTY_FORM);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/staff", label: "Staff" }}
        title="Invite staff"
        sub="They get an email with a link to set their password."
      />

      {invited ? (
        <p className={`${calmCard} calm-now p-4 font-sans text-sm text-ink`} role="status">
          Invitation sent to {invited}. The link works once, for seven days.
        </p>
      ) : null}

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
        <section className={`${calmCard} p-5 sm:p-6`}>
        <h2 className={`${calmLabel} mb-4`}>Who</h2>
        <div className="grid gap-4 sm:grid-cols-2">
        {(
          [
            ["name", "Full name", "text", true],
            ["email", "Email", "email", true],
            ["phone", "Phone", "tel", false],
          ] as const
        ).map(([key, label, type, required]) => (
          <label key={key} className={key === "name" ? "block sm:col-span-2" : "block"}>
            <span className="mb-1 block font-sans text-xs font-medium text-text-mid">{label}</span>
            <input
              type={type}
              required={required}
              value={form[key]}
              onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
              className={calmInput}
            />
          </label>
        ))}
        </div>
        </section>

        <section className={`${calmCard} p-5 sm:p-6`}>
        <h2 className={`${calmLabel} mb-4`}>Their role</h2>
        <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block font-sans text-xs font-medium text-text-mid">Department</span>
          <select
            value={form.department}
            onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
            className={calmInput}
          >
            {DEPARTMENT_GROUPS.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.items.map((d) => (
                  <option key={d} value={d}>
                    {departmentLabel(d)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block font-sans text-xs font-medium text-text-mid">
            Employment type
          </span>
          <select
            value={form.employmentType}
            onChange={(e) => setForm((f) => ({ ...f, employmentType: e.target.value }))}
            className={calmInput}
          >
            <option value="EMPLOYEE">Employee</option>
            <option value="FREELANCER">Freelancer</option>
          </select>
        </label>

        <label className="block sm:col-span-2">
          <span className="mb-1 block font-sans text-xs font-medium text-text-mid">
            Skill tags (comma-separated)
          </span>
          <input
            type="text"
            value={form.skillTags}
            onChange={(e) => setForm((f) => ({ ...f, skillTags: e.target.value }))}
            placeholder="beading, bridal, menswear"
            className={calmInput}
          />
        </label>

        <label className="flex items-center gap-2 font-sans text-sm text-text-mid sm:col-span-2">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
          />
          Active staff member
        </label>
        </div>
        </section>
        </div>

        <aside className="h-fit lg:sticky lg:top-24">
          <section className={`${calmCard} p-5`}>
            <h2 className="font-display text-[22px] font-semibold text-ink">What happens next</h2>
            <ul className="mt-3 space-y-2 font-sans text-sm text-text-mid">
              <li>They get a staff account, never an admin one.</li>
              <li>The email link works once, for seven days.</li>
              <li>Admins are added by the Super Admin in Users and Roles.</li>
            </ul>
            <div className="mt-5 flex flex-col gap-2">
              <button type="submit" className={calmBtnPrimary} disabled={saving} aria-busy={saving || undefined}>
                {saving ? "Sending…" : "Send invitation"}
              </button>
              <Link href="/admin/staff" className={calmBtnSecondary}>
                Cancel
              </Link>
            </div>
          </section>
        </aside>
      </form>
    </div>
  );
}
