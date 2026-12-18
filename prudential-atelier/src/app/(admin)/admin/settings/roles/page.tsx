import { JobRolesClient } from "@/components/admin/settings/JobRolesClient";
import { SettingsFrame } from "@/components/admin/calm-house/SettingsFrame";

export default function JobRolesPage() {
  return (
    <SettingsFrame active="roles" title="Job roles" subtitle="Flexible permissions for staff and admin users">
      <JobRolesClient />
    </SettingsFrame>
  );
}
