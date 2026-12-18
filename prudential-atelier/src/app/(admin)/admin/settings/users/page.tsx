import { AccessManagementClient } from "@/components/admin/settings/AccessManagementClient";
import { SettingsFrame } from "@/components/admin/calm-house/SettingsFrame";

export default function UsersSettingsPage() {
  return (
    <SettingsFrame
      active="users"
      title="Users"
      subtitle="Role permissions are the default. User overrides are the exception."
    >
      <AccessManagementClient />
    </SettingsFrame>
  );
}
