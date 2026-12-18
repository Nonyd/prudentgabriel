import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isGeneralAdminRole, resolveSessionAccess } from "@/lib/admin-auth";
import { EMAIL_TEMPLATE_BY_KEY, type EmailTemplateKey } from "@/lib/admin-email-catalog";
import { getEmailTemplate } from "@/lib/admin-email-template-store";
import { EmailTemplateEditorClient } from "@/components/admin/content/EmailTemplateEditorClient";
import { EMAIL_SENT_WHEN } from "@/components/admin/content/email-template-when";

type Props = { params: Promise<{ key: string }> };

/** One email template: the words, a test, and how it looks. (founder-note has its own page.) */
export default async function AdminEmailTemplatePage({ params }: Props) {
  const session = await auth();
  // Same gate as the list: the viewed-as role counts.
  const access = session?.user ? await resolveSessionAccess(session) : null;
  if (!session?.user || !access || !isGeneralAdminRole(access.role)) {
    redirect("/admin");
  }

  const { key } = await params;
  if (!Object.hasOwn(EMAIL_TEMPLATE_BY_KEY, key)) notFound();
  const template = await getEmailTemplate(key as EmailTemplateKey);
  if (!template) notFound();

  return (
    <EmailTemplateEditorClient
      key={template.key}
      template={template}
      when={EMAIL_SENT_WHEN[template.key]}
      adminEmail={session.user.email ?? ""}
    />
  );
}
