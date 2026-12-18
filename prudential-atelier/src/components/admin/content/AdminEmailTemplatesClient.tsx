"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { CalmEmpty, CalmFilters, CalmSearch } from "@/components/admin/calm/CalmKit";
import type { EmailTemplateKey } from "@/lib/admin-email-catalog";
import { EMAIL_GROUPS, type EmailGroupId } from "@/components/admin/content/email-template-when";
import { cn, formatDate } from "@/lib/utils";

export type EmailTemplateRow = {
  key: EmailTemplateKey;
  label: string;
  subject: string;
  group: EmailGroupId;
  /** null: no automatic email uses it. */
  when: string | null;
  lastEdited: string | null;
};

const groupLabel = (id: EmailGroupId) => EMAIL_GROUPS.find((g) => g.id === id)?.label ?? id;

/** Every template as a pill row; the row opens its own page. */
export function AdminEmailTemplatesClient({ rows }: { rows: EmailTemplateRow[] }) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<EmailGroupId | "all">("all");

  const sorted = useMemo(() => {
    const order = new Map(EMAIL_GROUPS.map((g, i) => [g.id, i] as const));
    return [...rows].sort((a, b) => (order.get(a.group)! - order.get(b.group)!) || a.label.localeCompare(b.label));
  }, [rows]);

  const q = query.trim().toLowerCase();
  const shown = sorted.filter(
    (r) =>
      (group === "all" || r.group === group) &&
      (!q || `${r.label} ${r.subject} ${r.when ?? ""}`.toLowerCase().includes(q)),
  );

  const options: { id: EmailGroupId | "all"; label: string; count: number }[] = [
    { id: "all", label: "All", count: rows.length },
    ...EMAIL_GROUPS.map((g) => ({ id: g.id, label: g.label, count: rows.filter((r) => r.group === g.id).length })).filter(
      (g) => g.count > 0,
    ),
  ];

  return (
    <div className="space-y-5">
      <div className="calm-mail-tools flex flex-wrap items-center gap-3">
        <CalmSearch value={query} onChange={setQuery} placeholder="Find a template" className="min-h-[44px]" />
        <CalmFilters label="Kind of email" options={options} value={group} onChange={setGroup} />
      </div>
      <p className="sr-only" role="status">
        {shown.length} template{shown.length === 1 ? "" : "s"} shown
      </p>

      {shown.length === 0 ? (
        <CalmEmpty>No template matches that.</CalmEmpty>
      ) : (
        <div>
          <div className="calm-mail-cols calm-mail-head pb-2 font-sans text-13px text-text-mid" aria-hidden>
            <span>Template</span>
            <span>Sent when</span>
            <span>Last edited</span>
            <span>Status</span>
            <span />
          </div>
          <ul className="space-y-2.5">
            {shown.map((r, i) => (
              <li key={r.key} className="calm-mail-item" style={{ animationDelay: `${Math.min(i, 8) * 0.03}s` }}>
                <Link href={`/admin/content/email-templates/${r.key}`} className="calm-mail-cols calm-mail-row font-sans text-sm">
                  <span className="min-w-0">
                    <span className="block text-15px font-medium text-ink">{r.label}</span>
                    <span className="block font-sans text-13px text-text-mid">{groupLabel(r.group)}</span>
                  </span>
                  <span className="text-text-mid sm:text-ink">{r.when ?? "Not sent by itself"}</span>
                  {/* On a phone only what differs is said: an edit, or a template nothing sends. */}
                  <span className={cn("text-13px text-text-mid", !r.lastEdited && "max-lg:hidden")} suppressHydrationWarning>
                    <span className="lg:sr-only">Last edited </span>
                    {r.lastEdited ? formatDate(r.lastEdited, "d MMM yyyy") : "never"}
                  </span>
                  <span className={cn(r.when && "max-lg:hidden")}>
                    <span className="calm-chip whitespace-nowrap" data-tone={r.when ? "done" : "neutral"}>
                      {r.when ? "In use" : "Not in use"}
                    </span>
                  </span>
                  <span className="pill-chevron calm-mail-chevron" aria-hidden>
                    <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 font-sans text-13px text-text-mid">
            “Not in use” means nothing in the system sends that template by itself. You can still start from its words on{" "}
            <Link href="/admin/content/send-email" className="text-nut underline underline-offset-2">
              Send email
            </Link>
            .
          </p>
        </div>
      )}
    </div>
  );
}
