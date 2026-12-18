import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isGeneralAdminRole, resolveSessionAccess } from "@/lib/admin-auth";
import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";
import { AdminMessagesClient } from "@/components/admin/content/AdminMessagesClient";

export default async function AdminMessagesPage() {
  const session = await auth();
  // The viewed-as role while the Super Admin views as someone, so she sees what they see.
  const access = session?.user ? await resolveSessionAccess(session) : null;
  if (!session?.user || !access || !isGeneralAdminRole(access.role)) {
    redirect("/admin");
  }

  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Messages"
        subtitle="Contact form and website messages"
      />
      <AdminMessagesClient />
    </div>
  );
}
