"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { ArrowLeft, Check } from "lucide-react";
import { StarRating } from "@/components/ui/StarRating";

type ProductContext = {
  kind: "product";
  productId: string;
  orderId: string;
  productName: string;
  productImage: string | null;
};

type ConsultationContext = {
  kind: "consultation";
  consultationId: string;
  label: string;
  dateLabel: string;
};

export function ReviewSubmitClient({ context }: { context: ProductContext | ConsultationContext }) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const maxBody = context.kind === "consultation" ? 400 : 500;
  const minBody = 20;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (rating < 1) {
      toast.error("Please select a rating");
      return;
    }
    if (body.trim().length < minBody) {
      toast.error(`Please write at least ${minBody} characters`);
      return;
    }
    setSubmitting(true);
    try {
      const payload =
        context.kind === "product"
          ? {
              kind: "product" as const,
              productId: context.productId,
              orderId: context.orderId,
              rating,
              title: title.trim() || undefined,
              body: body.trim(),
            }
          : {
              kind: "consultation" as const,
              consultationId: context.consultationId,
              rating,
              body: body.trim(),
            };

      const res = await fetch("/api/account/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string; pointsAwarded?: number };
      if (!res.ok) {
        toast.error(typeof data.error === "string" ? data.error : "Could not submit");
        return;
      }
      if (data.pointsAwarded && data.pointsAwarded > 0) {
        toast.success(`Review submitted — +${data.pointsAwarded} points!`);
      }
      setDone(true);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  const isProduct = context.kind === "product";
  const fieldClass =
    "mt-2 w-full rounded-[12px] border border-sand bg-input-bg px-4 py-3 font-sans text-[15px] text-ink outline-none focus:border-nut";

  if (done) {
    return (
      <div className="calm-account-card mx-auto flex max-w-xl flex-col items-center px-8 py-12 text-center">
        <span
          className="calm-account-pop flex h-14 w-14 items-center justify-center rounded-full bg-[#2f5e3d] text-white"
          aria-hidden
        >
          <Check className="h-7 w-7" strokeWidth={3} />
        </span>
        <h1 className="mt-4 font-display text-[30px] font-semibold text-[#2f5e3d] dark:text-cream">Thank you!</h1>
        <p className="mt-2 font-sans text-[15px] text-text-mid">
          Your review has been submitted and will appear after approval.
        </p>
        <Link href="/account" className="calm-account-btn mt-7">
          Back to your account
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="mx-auto flex max-w-6xl flex-col gap-5">
      <Link
        href={isProduct ? "/account/orders?tab=rtw" : "/account/consultations"}
        className="calm-account-back self-start"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        {isProduct ? "Orders" : "Consultations"}
      </Link>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <h1 className="calm-account-title">
            {isProduct ? `Review your ${context.productName}` : "Share your experience"}
          </h1>
          <p className="calm-account-lede">
            {isProduct ? "Your words help the next client choose." : "How was your consultation?"}
          </p>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <section className="calm-account-card flex flex-col gap-5 px-5 py-6 sm:px-7">
          <h2 className="calm-account-h2">How was it?</h2>

          <div>
            <p id="review-rating-label" className="font-sans text-[14px] font-medium text-ink">
              Your rating
            </p>
            <div role="group" aria-labelledby="review-rating-label">
              <StarRating rating={rating} size="lg" variant="gold" interactive onChange={setRating} className="mt-2" />
            </div>
          </div>

          {isProduct ? (
            <div>
              <label htmlFor="review-title" className="font-sans text-[14px] font-medium text-ink">
                Title <span className="font-normal text-text-mid">(optional)</span>
              </label>
              <input
                id="review-title"
                value={title}
                onChange={(e) => setTitle(e.target.value.slice(0, 80))}
                className={fieldClass}
              />
            </div>
          ) : null}

          <div>
            <label htmlFor="review-body" className="font-sans text-[14px] font-medium text-ink">
              {isProduct ? "Your review" : "Your experience"}
            </label>
            <textarea
              id="review-body"
              value={body}
              onChange={(e) => setBody(e.target.value.slice(0, maxBody))}
              rows={isProduct ? 5 : 4}
              className={fieldClass}
            />
            <p className="mt-1 font-sans text-xs text-text-light">
              {body.length} / {maxBody} · at least {minBody} characters
            </p>
          </div>

          <div>
            <button type="submit" disabled={submitting} className="calm-account-btn">
              {submitting ? "Sending…" : isProduct ? "Send review" : "Send"}
            </button>
          </div>
        </section>

        <aside className="calm-account-card flex flex-col gap-3 px-5 py-5">
          <h2 className="calm-account-h2">{isProduct ? "The piece" : "Your consultation"}</h2>
          {context.kind === "product" ? (
            <>
              {context.productImage ? (
                <div className="relative aspect-[3/4] overflow-hidden rounded-[12px]">
                  <Image src={context.productImage} alt={context.productName} fill className="object-cover" sizes="300px" />
                </div>
              ) : (
                <div className="calm-account-swatch aspect-[3/4] rounded-[12px]" aria-hidden />
              )}
              <p className="font-sans text-[15px] text-ink">{context.productName}</p>
            </>
          ) : (
            <div className="calm-account-inset px-4 py-3">
              <p className="font-sans text-[15px] text-ink">{context.label}</p>
              <p className="mt-0.5 font-sans text-[13px] text-text-mid">{context.dateLabel}</p>
            </div>
          )}
        </aside>
      </div>
    </form>
  );
}
