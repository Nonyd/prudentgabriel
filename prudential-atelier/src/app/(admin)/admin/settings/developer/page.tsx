import { auth } from "@/auth";
import { DeveloperSettingsClient } from "@/components/admin/DeveloperSettingsClient";
import { SignOutEveryoneCard } from "@/components/admin/settings/SignOutEveryoneCard";
import { isSuperAdmin } from "@/lib/roles";
import { getSessionsRevokedAt } from "@/lib/session-revocation";
import { SettingsFrame } from "@/components/admin/calm-house/SettingsFrame";

export default async function DeveloperSettingsPage() {
  const session = await auth();
  const superAdmin = isSuperAdmin(session?.user?.role, session?.user?.email);
  const lastRevokedAt = superAdmin ? await getSessionsRevokedAt() : null;
  return (
    <SettingsFrame active="developer" title="Developer" subtitle="Keys and credentials. Super Admin only.">
      <DeveloperSettingsClient />
      {superAdmin ? <SignOutEveryoneCard lastRevokedAt={lastRevokedAt?.toISOString() ?? null} /> : null}
    </SettingsFrame>
  );
}
