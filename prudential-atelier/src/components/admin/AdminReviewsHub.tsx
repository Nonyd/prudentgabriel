"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { ReviewsAdminClient, type ReviewAdminRow } from "@/components/admin/ReviewsAdminClient";
import { CalmPageHeader, CalmStat } from "@/components/admin/calm-house/CalmHouse";
import { TestimonialsAdminClient, type TestimonialAdminRow } from "@/components/admin/TestimonialsAdminClient";

type MainTab = "product" | "consultation" | "testimonials";

export function AdminReviewsHub({
  productReviews,
  consultationReviews,
  testimonials,
  pendingCount,
}: {
  productReviews: ReviewAdminRow[];
  consultationReviews: ReviewAdminRow[];
  testimonials: TestimonialAdminRow[];
  pendingCount: number;
}) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const tabParam = searchParams.get("tab");
  const tab: MainTab =
    tabParam === "consultation" || tabParam === "testimonials" ? tabParam : "product";

  function setTab(next: MainTab) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "product") params.delete("tab");
    else params.set("tab", next);
    const q = params.toString();
    router.replace(q ? `/admin/reviews?${q}` : "/admin/reviews");
  }

  const tabs: { id: MainTab; label: string }[] = [
    { id: "product", label: "Product reviews" },
    { id: "consultation", label: "Consultation reviews" },
    { id: "testimonials", label: "Testimonials" },
  ];

  const all = [...productReviews, ...consultationReviews, ...testimonials];
  const shownCount = all.filter((r) => r.isApproved).length;
  const average = all.length ? all.reduce((sum, r) => sum + r.rating, 0) / all.length : null;

  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Reviews"
        subtitle="What clients wrote. Approve to show them on the site."
        status={
          pendingCount > 0 ? (
            <span className="calm-chip" data-tone="needs">
              {pendingCount} to review
            </span>
          ) : (
            <span className="calm-chip" data-tone="done">
              All moderated
            </span>
          )
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <CalmStat label="To review" value={pendingCount} />
        <CalmStat label="On the site" value={shownCount} />
        <CalmStat label="Average rating" value={average == null ? "—" : average.toFixed(1)} />
      </div>

      <div className="calm-tabs flex gap-1 overflow-x-auto" role="tablist" aria-label="Kind of review">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-current={tab === t.id ? "true" : undefined}
            onClick={() => setTab(t.id)}
            className={`calm-tab inline-flex min-h-[40px] shrink-0 items-center rounded-full px-4 font-sans text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold ${
              tab === t.id ? "bg-choc text-ivory" : "text-text-mid"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="calm-tabpanel" key={tab}>
        {tab === "product" ? <ReviewsAdminClient reviews={productReviews} variant="product" /> : null}
        {tab === "consultation" ? <ReviewsAdminClient reviews={consultationReviews} variant="consultation" /> : null}
        {tab === "testimonials" ? <TestimonialsAdminClient testimonials={testimonials} /> : null}
      </div>
    </div>
  );
}
