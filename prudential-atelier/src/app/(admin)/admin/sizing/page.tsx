import { CalmPageHeader } from "@/components/admin/calm/CalmKit";
import { SizingAdminClient } from "@/components/admin/SizingAdminClient";

export default function AdminSizingPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <CalmPageHeader
        title="Sizing"
        sub="The Prudent Gabriel size chart and the measurement questions used on custom orders."
      />
      <SizingAdminClient />
    </div>
  );
}
