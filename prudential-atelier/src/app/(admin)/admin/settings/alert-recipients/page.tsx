import { AlertRecipientsClient } from "@/components/admin/AlertRecipientsClient";
import { SettingsFrame } from "@/components/admin/calm-house/SettingsFrame";

export const metadata = { title: "Who is told" };

export default function AdminAlertRecipientsPage() {
  return (
    <SettingsFrame
      active="alerts"
      title="Who is told"
      subtitle="Choose who receives each kind of alert, by email and on the bell."
    >
      <AlertRecipientsClient />
    </SettingsFrame>
  );
}
