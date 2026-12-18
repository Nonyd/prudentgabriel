"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { ArrowLeft, Check, Upload } from "lucide-react";
import { StarRating } from "@/components/ui/StarRating";
import { UploadProgressBar } from "@/components/ui/UploadProgressBar";
import { xhrPostFormData } from "@/lib/admin-upload-xhr";

export function TestimonialSubmitClient({ firstName }: { firstName: string }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [clientImage, setClientImage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  async function handleUpload(file: File) {
    setUploading(true);
    setProgress(0);
    try {
      const form = new FormData();
      form.append("file", file);
      const data = (await xhrPostFormData("/api/account/upload", form, {
        onProgress: setProgress,
        credentials: true,
      })) as { url?: string; error?: string };
      if (!data.url) {
        toast.error(data.error ?? "Upload failed");
        return;
      }
      setClientImage(data.url);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      setProgress(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (rating < 1) {
      toast.error("Please select a rating");
      return;
    }
    if (body.trim().length < 30) {
      toast.error("Please write at least 30 characters");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/account/testimonials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, body: body.trim(), clientImage }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(typeof data.error === "string" ? data.error : "Could not submit");
        return;
      }
      setDone(true);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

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
        <h1 className="mt-4 font-display text-[30px] font-semibold text-[#2f5e3d] dark:text-cream">
          Thank you, {firstName}!
        </h1>
        <p className="mt-2 font-sans text-[15px] text-text-mid">
          Your testimonial has been submitted and will appear after approval.
        </p>
        <Link href="/account" className="calm-account-btn mt-7">
          Back to your account
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="mx-auto flex max-w-3xl flex-col gap-5">
      <Link href="/account" className="calm-account-back self-start">
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        Overview
      </Link>

      <header>
        <h1 className="calm-account-title">Share your experience</h1>
        <p className="calm-account-lede">Your story, in your own words.</p>
      </header>

      <section className="calm-account-card flex flex-col gap-5 px-5 py-6 sm:px-7">
        <h2 className="calm-account-h2">How was it?</h2>

        <div>
          <p id="testimonial-rating-label" className="font-sans text-[14px] font-medium text-ink">
            Your rating
          </p>
          <div role="group" aria-labelledby="testimonial-rating-label">
            <StarRating rating={rating} size="lg" variant="gold" interactive onChange={setRating} className="mt-2" />
          </div>
        </div>

        <div>
          <label htmlFor="testimonial-body" className="font-sans text-[14px] font-medium text-ink">
            Your testimonial
          </label>
          <textarea
            id="testimonial-body"
            value={body}
            onChange={(e) => setBody(e.target.value.slice(0, 600))}
            rows={5}
            className={fieldClass}
            placeholder="Tell us about your Prudential experience…"
          />
          <p className="mt-1 font-sans text-xs text-text-light">{body.length} / 600 · at least 30 characters</p>
        </div>

        <div>
          <p className="font-sans text-[14px] font-medium text-ink">
            A picture of you <span className="font-normal text-text-mid">(optional)</span>
          </p>
          <label className="mt-2 flex cursor-pointer flex-col items-center gap-2 rounded-[14px] border border-dashed border-sand px-4 py-6 text-center transition-colors hover:border-lightbr focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#c9a84c]">
            <Upload className="h-6 w-6 text-lightbr" strokeWidth={1.75} aria-hidden />
            <span className="font-sans text-[14px] text-ink">{clientImage ? "Choose another picture" : "Choose a picture"}</span>
            <span className="font-sans text-xs text-text-light">
              JPG, PNG or WebP · up to 5MB. Your photo helps other women connect with your story.
            </span>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUpload(f);
              }}
            />
          </label>
          <UploadProgressBar value={progress} label="Photo" tone="storefront" className="mt-2 max-w-xs" />
          {clientImage ? (
            <div className="relative mt-3 h-[120px] w-[120px] overflow-hidden rounded-[12px]">
              <Image src={clientImage} alt="Your photo" fill className="object-cover" sizes="120px" />
            </div>
          ) : null}
        </div>

        <div>
          <button type="submit" disabled={submitting || uploading} className="calm-account-btn">
            {submitting ? "Sending…" : "Send testimonial"}
          </button>
        </div>
      </section>
    </form>
  );
}
