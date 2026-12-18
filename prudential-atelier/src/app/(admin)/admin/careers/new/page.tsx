import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";
import { JobEditorClient } from "@/components/admin/careers/JobEditorClient";

export default function AdminCareersNewPage() {
  return (
    <div className="space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/careers", label: "Careers" }}
        title="New role"
        subtitle="Shown on the careers page once published"
      />
      <JobEditorClient />
    </div>
  );
}
