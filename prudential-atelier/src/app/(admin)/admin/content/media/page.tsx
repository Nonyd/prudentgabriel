import { MediaLibraryTab } from "@/components/admin/settings/MediaLibraryTab";
import { CalmPageHeader } from "@/components/admin/calm/CalmKit";

export default function AdminContentMediaPage() {
  return (
    <div className="space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/content", label: "Content" }}
        title="Media"
        sub="Every picture and file uploaded to the site, in one place. Delete what is not used to keep storage tidy."
      />
      <MediaLibraryTab />
    </div>
  );
}
