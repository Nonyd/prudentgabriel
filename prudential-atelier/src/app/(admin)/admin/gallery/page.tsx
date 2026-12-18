import Link from "next/link";
import { GalleryManager } from "@/components/admin/GalleryManager";
import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";

export default function AdminGalleryPage() {
  return (
    <div className="space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/content", label: "Content" }}
        title="Gallery"
        subtitle={
          <>
            Stills and film for Atelier, Bridal and Kids. Drag to set the public order; videos are labelled so they do
            not hide among photographs. Page headlines live in{" "}
            <Link href="/admin/content/pages" className="text-choc underline underline-offset-2 hover:text-ink">
              Pages
            </Link>
            .
          </>
        }
      />
      <GalleryManager />
    </div>
  );
}
