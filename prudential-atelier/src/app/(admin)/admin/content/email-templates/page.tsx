import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isGeneralAdminRole, resolveSessionAccess } from "@/lib/admin-auth";
import { AdminEmailTemplatesClient } from "@/components/admin/content/AdminEmailTemplatesClient";
import { getAllEmailTemplates } from "@/lib/admin-email-template-store";
import Link from "next/link";
import { ChevronRight, PenLine } from "lucide-react";
import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";

export default async function AdminEmailTemplatesPage() {
  const session = await auth();
  // The viewed-as role while the Super Admin views as someone, so she sees what they see.
  const access = session?.user ? await resolveSessionAccess(session) : null;
  if (!session?.user || !access || !isGeneralAdminRole(access.role)) {
    redirect("/admin");
  }

  const templates = await getAllEmailTemplates();

  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Email templates"
        subtitle="Every email the house sends, in our voice. Saving a template changes what customers actually receive."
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
      <AdminEmailTemplatesClient
        templates={templates}
        adminEmail={session.user.email ?? ""}
      />
    </div>
  );
}
