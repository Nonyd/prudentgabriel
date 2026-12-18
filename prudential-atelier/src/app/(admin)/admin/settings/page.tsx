import Link from "next/link";
import { ChevronRight, Image as ImageIcon, Images, Layout, Newspaper } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { GeneralSettingsClient } from "@/components/admin/GeneralSettingsClient";
import { SettingsFrame } from "@/components/admin/calm-house/SettingsFrame";
import { CalmSection } from "@/components/admin/calm-house/CalmHouse";

/** Website content is edited under Content; these links point there from Settings. */
const CONTENT_LINKS: {
  title: string;
  description: string;
  icon: LucideIcon;
  href: string;
  countKind?: "images" | "media";
}[] = [
  {
    title: "Page content",
    description: "Primary editor for all public page copy and section images",
    icon: Layout,
    href: "/admin/content/pages",
  },
  { title: "Blog / Journal", description: "Articles and editorial posts", icon: Newspaper, href: "/admin/content/blog" },
  {
    title: "Portfolio gallery",
    description: "Atelier, Bridal, and Kids stills and film",
    icon: Images,
    href: "/admin/gallery",
    countKind: "images",
  },
  {
    title: "Media library",
    description: "Uploaded files from CMS and admin tools",
    icon: ImageIcon,
    href: "/admin/content/media",
    countKind: "media",
  },
];

export default async function AdminSettingsOverviewPage() {
  const [galleryCount, mediaCount] = await Promise.all([
    prisma.galleryImage.count(),
    prisma.mediaItem.count(),
  ]);

  return (
    <SettingsFrame
      active="general"
      title="General"
      subtitle="The basics about the house. Website copy is edited under Content."
    >
      <GeneralSettingsClient />

      <CalmSection
        title="Website content"
        description="Live site copy, the journal, galleries and uploads are managed in Content, not here."
      >
        <ul className="grid gap-3 sm:grid-cols-2" role="list">
          {CONTENT_LINKS.map((card) => {
            const Icon = card.icon;
            const count =
              card.countKind === "images" ? galleryCount : card.countKind === "media" ? mediaCount : null;
            return (
              <li key={card.href} className="calm-card relative flex items-center gap-4 rounded-2xl border border-sand/60 bg-bg-card px-4 py-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sand/30 text-choc" aria-hidden>
                  <Icon className="h-5 w-5" strokeWidth={1.5} />
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    href={card.href}
                    className="font-sans text-sm font-medium text-ink after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none"
                  >
                    {card.title}
                  </Link>
                  <p className="mt-0.5 font-sans text-13px leading-snug text-text-mid">{card.description}</p>
                </div>
                {count != null && count > 0 ? (
                  <span className="shrink-0 font-sans text-xs text-text-light">
                    {count} {card.countKind === "images" ? "images" : "files"}
                  </span>
                ) : null}
                <span className="pill-chevron shrink-0" aria-hidden>
                  <ChevronRight className="h-4 w-4" />
                </span>
              </li>
            );
          })}
        </ul>
      </CalmSection>
    </SettingsFrame>
  );
}
