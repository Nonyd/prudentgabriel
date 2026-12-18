import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isGeneralAdminRole, resolveSessionAccess } from "@/lib/admin-auth";
import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";
import { AdminSendEmailClient } from "@/components/admin/content/AdminSendEmailClient";
import { getAllEmailTemplates } from "@/lib/admin-email-template-store";

export default async function AdminSendEmailPage() {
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
        title="Send email"
        subtitle="Write once, send to a list. Sending continues after you leave this page."
      />
      <AdminSendEmailClient templates={templates} />
    </div>
  );
}
