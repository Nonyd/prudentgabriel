import { Navbar } from "@/components/public/Navbar";
import { Footer } from "@/components/public/Footer";
import { CartDrawer } from "@/components/layout/CartDrawer";
import { ProductionTimeProvider } from "@/components/layout/ProductionTimeContext";
import { SearchModal } from "@/components/layout/SearchModal";
import { RecentActivityToast } from "@/components/layout/RecentActivityToast";
import { PageBeacon } from "@/components/analytics/PageBeacon";
import { JsonLd } from "@/components/seo/JsonLd";
import { ANNOUNCEMENT_SPEED_MS, cmsBool, cmsGet, cmsJson } from "@/lib/cms";
import { getLogoSettingsSafe } from "@/lib/logos";
import { getProductionCopy, productionLeadRangeFromCopy } from "@/lib/production-time";
import { getFabricPromiseHours } from "@/lib/fabric-promise";
import { organizationJsonLd, storeJsonLd, websiteJsonLd } from "@/lib/seo-jsonld";
import { getSetting } from "@/lib/settings";
import { Suspense } from "react";
import { ChatWidgetLazy } from "@/components/chat/ChatWidgetLazy";
import { isChatOpen } from "@/lib/chat";
import {
  STOREFRONT_CACHE_TAGS,
  getCachedCMSContent,
  getNavCollections,
} from "@/lib/storefront-cache";

const ANNOUNCEMENT_KEYS = ["announcement_bar_enabled", "announcement_bar_messages", "announcement_bar_speed"] as const;

const FOOTER_KEYS = [
  "footer_tagline",
  "footer_house_links",
  "footer_shop_links",
  "footer_client_links",
  "footer_newsletter_headline",
  "footer_newsletter_placeholder",
  "footer_copyright",
] as const;

export default async function StorefrontLayout({ children }: { children: React.ReactNode }) {
  const [announcementCms, footerCms, collections, productionCopy, org, fabricPromiseHours, chatOpen] = await Promise.all([
    getCachedCMSContent([...ANNOUNCEMENT_KEYS], STOREFRONT_CACHE_TAGS.cmsChrome),
    getCachedCMSContent([...FOOTER_KEYS], STOREFRONT_CACHE_TAGS.cmsChrome),
    getNavCollections(),
    getProductionCopy(),
    Promise.all([
      getLogoSettingsSafe(),
      getSetting("social_instagram"),
      getSetting("social_tiktok"),
      getSetting("social_facebook"),
      getProductionCopy(),
    ]).then(([logos, instagram, tiktok, facebook, copy]) => [
      organizationJsonLd({
        logo: logos.logoDark || logos.logoWhite,
        instagram,
        tiktok,
        facebook,
        handlingDays: productionLeadRangeFromCopy(copy),
      }),
      storeJsonLd({ logo: logos.logoDark || logos.logoWhite }),
      websiteJsonLd(),
    ]),
    getFabricPromiseHours(),
    // BA5: only when switched on with a retention period set.
    isChatOpen().catch(() => false),
  ]);

  const showAnnouncement = cmsBool(announcementCms, "announcement_bar_enabled", true);
  const messages = cmsJson<string[]>(announcementCms, "announcement_bar_messages", [
    "WORLDWIDE SHIPPING · ₦ · $ · £",
    "COMPLIMENTARY STYLING CONSULTATION WITH EVERY ATELIER COMMISSION",
  ]);
  const speedKey = cmsGet(announcementCms, "announcement_bar_speed", "medium");
  const intervalMs = ANNOUNCEMENT_SPEED_MS[speedKey] ?? 3000;

  return (
    <ProductionTimeProvider copy={productionCopy} fabricPromiseHours={fabricPromiseHours}>
      <div className="storefront-shell" data-announcement={showAnnouncement ? "on" : "off"}>
        <div className="storefront-field" aria-hidden="true" />
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        <Navbar
          collections={collections}
          showAnnouncement={showAnnouncement}
          announcementMessages={messages}
          announcementIntervalMs={intervalMs}
        />
        <main id="main-content" tabIndex={-1} className="storefront-main min-h-screen">
          <JsonLd data={org} />
          {children}
        </main>
        <div className="storefront-foot relative z-[1]">
          <Footer cms={footerCms} />
        </div>
        <CartDrawer />
        <SearchModal />
        <PageBeacon />
        <RecentActivityToast />
        {chatOpen ? (
          <Suspense fallback={null}>
            <ChatWidgetLazy />
          </Suspense>
        ) : null}
      </div>
    </ProductionTimeProvider>
  );
}
