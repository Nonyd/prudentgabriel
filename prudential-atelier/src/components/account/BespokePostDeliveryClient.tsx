"use client";

import { useState } from "react";
import { AlterationReason } from "@prisma/client";
import { Button } from "@/components/ui/Button";
import toast from "react-hot-toast";

const REASONS: { value: AlterationReason; label: string }[] = [
  { value: "FIT", label: "Fit" },
  { value: "WORKMANSHIP", label: "Workmanship" },
  { value: "DAMAGE", label: "Damage" },
  { value: "CHANGE_REQUESTED", label: "Change requested" },
  { value: "OTHER", label: "Other" },
];

export function BespokePostDeliveryClient({
  orderId,
  canConfirmReceipt,
  receiptConfirmedAt,
  isArchived,
  windowOpen,
  warrantyEndsAt,
}: {
  orderId: string;
  canConfirmReceipt: boolean;
  receiptConfirmedAt: string | null;
  isArchived: boolean;
  windowOpen: boolean;
  warrantyEndsAt: string | null;
}) {
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState<AlterationReason>("FIT");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function confirmReceipt() {
    setConfirming(true);
    try {
      const res = await fetch(`/api/bespoke/${orderId}/confirm-receipt`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not confirm");
      toast.success("Receipt confirmed — your alteration window is open");
      window.location.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setConfirming(false);
    }
  }

  async function submitAlteration(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch(`/api/bespoke/${orderId}/alterations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, description }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not submit");
      toast.success("Alteration request submitted");
      setDescription("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setSubmitting(false);
    }
  }

  if (isArchived) {
    return (
      <p className="calm-account-inset px-4 py-3 font-sans text-[14px] text-text-mid">
        This commission is archived and read-only.
        {receiptConfirmedAt ? " Receipt was confirmed." : null}
      </p>
    );
  }

  const endsLabel = warrantyEndsAt
    ? new Date(warrantyEndsAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  return (
    <div className="space-y-4 empty:hidden">
      {canConfirmReceipt ? (
        <section className="calm-account-card border-l-[3px] border-l-gold p-5 sm:px-6">
          <h2 className="calm-account-h2">Confirm receipt</h2>
          <p className="mt-2 font-sans text-[15px] leading-relaxed text-text-mid">
            Let us know your garment has arrived safely. Confirming opens a window to request a
            fit or workmanship alteration — it does not close your file.
          </p>
          <Button className="mt-4" onClick={confirmReceipt} disabled={confirming}>
            {confirming ? "Confirming…" : "I have received my garment"}
          </Button>
        </section>
      ) : receiptConfirmedAt ? (
        <p className="calm-account-inset px-4 py-3 font-sans text-[14px] text-success">
          Receipt confirmed {new Date(receiptConfirmedAt).toLocaleDateString("en-GB")}.
          {endsLabel ? ` Alteration window open until ${endsLabel}.` : null}
        </p>
      ) : null}

      {windowOpen ? (
        <section className="calm-account-card p-5 sm:px-6">
          <h2 className="calm-account-h2">Request an alteration</h2>
          <p className="mt-2 font-sans text-[15px] leading-relaxed text-text-mid">
            Post-delivery changes are handled separately from your original commission pipeline.
            {endsLabel ? ` You have until ${endsLabel}.` : null}
          </p>
          <form onSubmit={submitAlteration} className="mt-4 space-y-3">
            <label className="block font-sans text-[13px] text-text-mid">
              Reason
              <select
                className="mt-1 min-h-[44px] w-full border border-sand bg-transparent px-3 py-2 font-sans text-[15px] text-ink"
                value={reason}
                onChange={(e) => setReason(e.target.value as AlterationReason)}
              >
                {REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block font-sans text-[13px] text-text-mid">
              Description
              <textarea
                required
                minLength={10}
                rows={4}
                className="mt-1 min-h-[44px] w-full border border-sand bg-transparent px-3 py-2 font-sans text-[15px] text-ink"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Submitting…" : "Submit request"}
            </Button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
