import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isGeneralAdminRole, resolveSessionAccess } from "@/lib/admin-auth";
import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";
import { UnsubscribesClient } from "@/components/admin/content/UnsubscribesClient";

export default async function AdminUnsubscribesPage() {
  const session = await auth();
  // The viewed-as role while the Super Admin views as someone, so she sees what they see.
  const access = session?.user ? await resolveSessionAccess(session) : null;
  if (!session?.user || !access || !isGeneralAdminRole(access.role)) {
    redirect("/admin");
  }

  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Unsubscribes"
        subtitle="People who opted out of marketing email. They still receive order and account messages."
      />
      <UnsubscribesClient />
    </div>
  );
}
