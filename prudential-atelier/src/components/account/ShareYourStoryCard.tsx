"use client";

import Link from "next/link";
import { Check } from "lucide-react";

export function ShareYourStoryCard({ status }: { status: "write" | "pending" }) {
  if (status === "pending") {
    return (
      <section className="calm-account-card flex items-center gap-4 px-6 py-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6efe8] text-[#2f5e3d]" aria-hidden>
          <Check className="h-5 w-5" strokeWidth={2.5} />
        </span>
        <div>
          <p className="font-display text-[22px] font-semibold leading-tight text-choc dark:text-cream">
            Testimonial submitted
          </p>
          <p className="mt-0.5 font-sans text-sm text-text-mid">Your testimonial is awaiting approval.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="calm-account-dark flex flex-col gap-5 px-6 py-7 md:flex-row md:items-center md:px-8">
      <div className="min-w-0 flex-1">
        <p className="font-sans text-[14px] text-[#e2d1c2]">Share your story</p>
        <p className="mt-2 max-w-xl font-display text-[22px] italic leading-snug text-[#f7f2ec]">
          Your experience matters. Share it and inspire other women to begin their Prudential journey.
        </p>
      </div>
      <Link
        href="/account/testimonial/new"
        className="inline-flex min-h-[44px] shrink-0 items-center justify-center self-start rounded-full bg-[#f7f2ec] px-5 font-sans text-[15px] font-medium text-[#442913] transition-colors hover:bg-[#e2d1c2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9a84c] md:self-auto"
      >
        Write a testimonial
      </Link>
    </section>
  );
}
