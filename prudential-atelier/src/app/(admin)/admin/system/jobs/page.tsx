import { CronJobsClient } from "@/components/admin/CronJobsClient";
import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";

export default function AdminSystemJobsPage() {
  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Jobs"
        subtitle="Work the site does on its own, on a schedule (Lagos time): queued emails, reminders, clearing old data and backups. A failed or overdue job shows first; Run now starts it immediately."
      />
      <CronJobsClient />
    </div>
  );
}
