import { notFound, redirect } from "next/navigation";
import {
  AdminSettingsGroupClient,
  type AdminSettingsGroupSlug,
} from "@/components/admin/AdminSettingsGroupClient";
import { SettingsFrame, type SettingsNavKey } from "@/components/admin/calm-house/SettingsFrame";

const VALID = new Set<string>([
  "store",
  "payments",
  "email",
  "appearance",
  "content",
  "social",
  "loyalty",
  "notifications",
  "seo",
  "media",
]);

const TITLES: Record<AdminSettingsGroupSlug, string> = {
  store: "Store",
  payments: "Payments",
  email: "Email & SMS",
  appearance: "Appearance & brand",
  content: "Content",
  social: "Social media",
  loyalty: "Loyalty",
  notifications: "Notifications",
  seo: "SEO",
};

const DESCRIPTIONS: Partial<Record<AdminSettingsGroupSlug, string>> = {
  store: "Store name, contact, currency and shipping thresholds",
  payments: "Gateways, deposit and currencies. Keys are in Developer.",
  email: "From-name and reply-to. API keys are in Developer.",
  appearance: "Global logos, favicon, and fallback images. Page-specific copy lives in Page content.",
  social: "Instagram, TikTok, Facebook and WhatsApp",
  loyalty: "Points and referral rewards",
  notifications: "Admin alerts. The Slack webhook is in Developer.",
  seo: "Default meta tags and Open Graph image for search and social sharing.",
};

export default async function AdminSettingsGroupPage({ params }: { params: Promise<{ group: string }> }) {
  const { group } = await params;
  const g = group.toLowerCase();
  if (!VALID.has(g)) notFound();
  if (g === "content") {
    redirect("/admin/content/pages");
  }
  if (g === "media") {
    redirect("/admin/content/media");
  }

  const slug = g as AdminSettingsGroupSlug;
  const title = TITLES[slug] ?? group;

  return (
    <SettingsFrame active={slug as SettingsNavKey} title={title} subtitle={DESCRIPTIONS[slug]}>
      <AdminSettingsGroupClient groupSlug={slug} />
    </SettingsFrame>
  );
}
