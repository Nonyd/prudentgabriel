"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import type { BespokeStage, StageApprovalStatus } from "@prisma/client";
import { Button } from "@/components/ui/Button";
type Approval = {
  id: string;
  stage: BespokeStage;
  status: StageApprovalStatus;
  requestedAt: Date | string;
  clientComment: string | null;
};

type Media = { id: string; url: string; kind: "IMAGE" | "VIDEO" };

export function BespokeApprovalClient({
  orderId,
  orderRef,
  stageLabel,
  notes,
  media,
  approvals,
}: {
  orderId: string;
  orderRef: string;
  /** The step waiting on her, by its name on this order. */
  stageLabel: string;
  notes: string | null;
  media: Media[];
  /** The approvals of the step waiting on her (any step under way, not only the first). */
  approvals: Approval[];
}) {
  const router = useRouter();
  const pending = approvals.find((a) => a.status === "PENDING");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState<"APPROVED" | "CHANGES_REQUESTED" | null>(null);

  if (!pending) {
    return (
      <p className="calm-account-inset px-4 py-3 font-sans text-[14px] text-text-mid">
        No approval is waiting on this commission right now.
      </p>
    );
  }

  const respond = async (decision: "APPROVED" | "CHANGES_REQUESTED") => {
    if (decision === "CHANGES_REQUESTED" && !comment.trim()) {
      toast.error("Please describe the changes you would like.");
      return;
    }
    setSubmitting(decision);
    try {
      const res = await fetch(`/api/account/bespoke/${orderId}/approvals/${pending.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, comment }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error ?? "Failed");
      }
      toast.success(decision === "APPROVED" ? "Approved — thank you" : "Change request sent");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not submit");
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <section className="calm-account-card border-l-[3px] border-l-gold p-5 sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="calm-chip" data-tone="needs">
          Needs you
        </span>
        <span className="calm-account-label">{orderRef}</span>
      </div>
      <h2 className="calm-account-h2 mt-2">Review {stageLabel}</h2>
      {notes ? (
        <p className="mt-3 whitespace-pre-wrap font-sans text-[15px] leading-relaxed text-text-mid">{notes}</p>
      ) : null}
      {media.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-3">
          {media.map((m) =>
            m.kind === "IMAGE" ? (
              <div key={m.id} className="relative h-36 w-32 overflow-hidden rounded-[10px] border border-sand">
                <Image src={m.url} alt="" fill className="object-cover" unoptimized />
              </div>
            ) : (
              <a key={m.id} href={m.url} target="_blank" rel="noreferrer" className="calm-account-btn-ghost">
                Watch the video
              </a>
            ),
          )}
        </div>
      ) : null}
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Optional comment — required if you request changes"
        rows={3}
        aria-label="Your comment"
        className="mt-5 w-full border border-sand bg-transparent px-3 py-2.5 font-sans text-[15px] text-ink"
      />
      <div className="mt-4 flex flex-wrap gap-2">
        <Button loading={submitting === "APPROVED"} onClick={() => void respond("APPROVED")}>
          Approve
        </Button>
        <Button
          variant="secondary"
          loading={submitting === "CHANGES_REQUESTED"}
          onClick={() => void respond("CHANGES_REQUESTED")}
        >
          Request changes
        </Button>
      </div>
    </section>
  );
}
