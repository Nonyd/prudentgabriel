import { MediaLibraryTab } from "@/components/admin/settings/MediaLibraryTab";
import { CalmPageHeader } from "@/components/admin/calm/CalmKit";

export default function AdminContentMediaPage() {
  return (
    <div className="space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/content", label: "Content" }}
        title="Media"
        sub="Pictures added to the media library. Pictures added on a product, collection or gallery page stay on that page."
      />
      <MediaLibraryTab />
    </div>
  );
}
