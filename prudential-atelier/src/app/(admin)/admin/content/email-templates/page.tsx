import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, PenLine } from "lucide-react";
import { auth } from "@/lib/auth";
import { isGeneralAdminRole, resolveSessionAccess } from "@/lib/admin-auth";
import { EMAIL_TEMPLATE_BY_KEY, type EmailTemplateKey } from "@/lib/admin-email-catalog";
import { getAllEmailTemplates } from "@/lib/admin-email-template-store";
import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";
import { AdminEmailTemplatesClient } from "@/components/admin/content/AdminEmailTemplatesClient";
import { EMAIL_SENT_WHEN, emailGroupOf } from "@/components/admin/content/email-template-when";

type Props = { searchParams: Promise<{ template?: string; key?: string }> };

export default async function AdminEmailTemplatesPage({ searchParams }: Props) {
  const session = await auth();
  // The viewed-as role while the Super Admin views as someone, so she sees what they see.
  const access = session?.user ? await resolveSessionAccess(session) : null;
  if (!session?.user || !access || !isGeneralAdminRole(access.role)) {
    redirect("/admin");
  }

  // A link that names a template opens its page.
  const asked = await searchParams;
  const wanted = asked.template ?? asked.key;
  if (wanted && Object.hasOwn(EMAIL_TEMPLATE_BY_KEY, wanted)) {
    redirect(`/admin/content/email-templates/${wanted}`);
  }

  const templates = await getAllEmailTemplates();
  const rows = Object.values(templates).map((t) => ({
    key: t.key as EmailTemplateKey,
    label: t.label,
    subject: t.subject,
    group: emailGroupOf(t),
    when: EMAIL_SENT_WHEN[t.key],
    lastEdited: t.lastEdited,
  }));

  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Email templates"
        subtitle="The emails the house sends, in our voice. Saving a template changes what people actually receive."
      />
      {access.role === "SUPER_ADMIN" ? (
        <div className="calm-card card-surface relative flex items-center gap-4 rounded-2xl px-5 py-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sand/30 text-choc" aria-hidden>
            <PenLine className="h-5 w-5" strokeWidth={1.5} />
          </span>
          <div className="min-w-0 flex-1">
            <Link
              href="/admin/content/email-templates/founder-note"
              className="font-display text-xl font-semibold text-choc after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none"
            >
              Founder&apos;s note
            </Link>
            <p className="font-sans text-13px text-text-mid">
              The personal letter from Mrs Prudent Gabriel-Okopi, sent ten minutes after a client joins. Edit the words.
            </p>
          </div>
          <span className="pill-chevron shrink-0" aria-hidden>
            <ChevronRight className="h-4 w-4" />
          </span>
        </div>
      ) : null}
      <AdminEmailTemplatesClient rows={rows} />
    </div>
  );
}
