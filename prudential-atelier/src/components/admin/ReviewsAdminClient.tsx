"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { format } from "date-fns";
import toast from "react-hot-toast";
import { Toggle } from "@/components/ui/Toggle";
import { StarRating } from "@/components/ui/StarRating";
import { getDeliveryModeLabel } from "@/lib/consultation";
import { avatarTone, getInitials } from "@/lib/utils";

export type ReviewAdminRow = Prisma.ReviewGetPayload<{
  include: {
    user: { select: { name: true } };
    product: { select: { name: true; slug: true } };
    consultation: {
      select: {
        offering: { select: { deliveryMode: true } };
      };
    };
  };
}>;

type FilterTab = "all" | "approved" | "pending";

function excerpt(text: string | null | undefined, max = 80): string {
  const t = (text ?? "").trim();
  if (!t) return "—";
  return t.length <= max ? t : `${t.slice(0, max)}…`;
}

type ReviewsAdminClientProps = {
  reviews: ReviewAdminRow[];
  variant: "product" | "consultation";
};

export function ReviewsAdminClient({ reviews, variant }: ReviewsAdminClientProps) {
  const router = useRouter();
  const [filter, setFilter] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter((r) => {
      if (filter === "approved" && !r.isApproved) return false;
      if (filter === "pending" && r.isApproved) return false;
      if (!q) return true;
      const productName = r.product?.name ?? "";
      const hay = `${r.user.name ?? ""} ${productName} ${r.title ?? ""} ${r.body ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [reviews, filter, search]);

  async function patchReview(
    id: string,
    data: { isApproved?: boolean; showOnHomepage?: boolean; showOnConsultationPage?: boolean },
  ) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/reviews/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        toast.error("Could not save review");
        return;
      }
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function deleteReview(id: string) {
    if (!window.confirm("Delete this review?")) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/reviews/${id}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) {
        toast.error("Could not delete review");
        return;
      }
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  const tabs: { id: FilterTab; label: string }[] = [
    { id: "all", label: "All" },
    { id: "approved", label: "Approved" },
    { id: "pending", label: "Pending" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[40px] rounded-full border px-4 font-sans text-sm transition-colors ${
                filter === tab.id ? "border-choc bg-choc text-ivory" : "border-sand/70 bg-bg-card text-choc hover:border-lightbr"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={variant === "product" ? "Search client or product…" : "Search client…"}
          className="min-w-[200px] flex-1 h-11 rounded-full border border-sand/70 bg-bg-card px-4 font-sans text-sm text-ink outline-none focus:border-lightbr focus-visible:ring-2 focus-visible:ring-gold/40"
        />
      </div>

      <div className="card-surface -mx-4 overflow-x-auto rounded-2xl px-4 md:mx-0 md:px-2">
        <table className="pill-rows w-full min-w-[960px] text-left text-sm text-ink">
          <thead className="border-b border-sand font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">
            <tr>
              <th className="p-3">Client</th>
              {variant === "product" ? <th className="p-3">Product</th> : <th className="p-3">Consultation type</th>}
              <th className="p-3">Rating</th>
              <th className="p-3">Excerpt</th>
              <th className="p-3">Approved</th>
              {variant === "product" ? <th className="p-3">Homepage</th> : <th className="p-3">Consultation page</th>}
              <th className="p-3">Date</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-8 text-center font-sans text-sm text-text-mid">
                  No reviews match this filter.
                </td>
              </tr>
            ) : (
              filtered.map((r) => {
                const disabled = busyId === r.id;
                const consultationType = r.consultation?.offering
                  ? getDeliveryModeLabel(r.consultation.offering.deliveryMode)
                  : "—";
                return (
                  <tr key={r.id} className="border-b border-border hover:bg-bg-page">
                    <td className="p-3 font-sans text-sm">
                      <span className="flex items-center gap-3">
                        <span className="calm-avatar" data-tone={avatarTone(r.user.name ?? r.id)} aria-hidden>
                          {getInitials(r.user.name ?? "?")}
                        </span>
                        <span className="font-medium text-ink">{r.user.name ?? "—"}</span>
                      </span>
                    </td>
                    <td className="p-3">
                      {variant === "product" && r.product ? (
                        <a href={`/shop/${r.product.slug}`} className="font-sans text-sm text-choc hover:underline">
                          {r.product.name}
                        </a>
                      ) : (
                        <span className="font-sans text-sm">{consultationType}</span>
                      )}
                    </td>
                    <td className="p-3">
                      <StarRating rating={r.rating} size="sm" variant="gold" />
                    </td>
                    <td className="max-w-[240px] p-3 font-sans text-xs text-text-mid">
                      {excerpt(r.body ?? r.title)}
                    </td>
                    <td className="p-3">
                      <Toggle
                        checked={r.isApproved}
                        disabled={disabled}
                        srLabel={`Approved — ${r.user.name}`}
                        onChange={(v) => void patchReview(r.id, { isApproved: v })}
                      />
                    </td>
                    <td className="p-3">
                      {variant === "product" ? (
                        <Toggle
                          checked={r.showOnHomepage}
                          disabled={disabled || !r.isApproved}
                          srLabel={`Show on homepage — ${r.user.name}`}
                          onChange={(v) => void patchReview(r.id, { showOnHomepage: v })}
                        />
                      ) : (
                        <Toggle
                          checked={r.showOnConsultationPage}
                          disabled={disabled || !r.isApproved}
                          srLabel={`Show on consultation page — ${r.user.name}`}
                          onChange={(v) => void patchReview(r.id, { showOnConsultationPage: v })}
                        />
                      )}
                    </td>
                    <td className="whitespace-nowrap p-3 font-sans text-xs text-text-mid">
                      {format(new Date(r.createdAt), "MMM d, yyyy")}
                    </td>
                    <td className="p-3">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => void deleteReview(r.id)}
                        className="inline-flex min-h-[36px] items-center rounded-full px-3 font-sans text-xs text-wine hover:bg-wine/10 disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <p className="font-sans text-xs text-text-mid">
        {filtered.length} of {reviews.length} review{reviews.length === 1 ? "" : "s"}
      </p>
    </div>
  );
}
