"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { adminReceiptSrc } from "@/lib/media/admin-receipt-src";

function isPdfUrl(url: string) {
  return /\.pdf(\?|#|$)/i.test(url);
}

export function AdminBankTransferProof({
  orderId,
  orderNumber,
  paymentStatus,
  paymentGateway,
  receiptUrl,
  amountNGN,
  currency,
}: {
  orderId: string;
  orderNumber: string;
  paymentStatus: string;
  paymentGateway: string | null;
  receiptUrl: string | null;
  amountNGN: number;
  currency: string;
}) {
  const router = useRouter();
  const [arrived, setArrived] = useState("");
  const [busy, setBusy] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [lightbox, setLightbox] = useState(false);

  const proofSrc = adminReceiptSrc(receiptUrl);

  if (paymentGateway !== "BANK_TRANSFER") return null;

  const pending = paymentStatus === "PENDING";
  const paid = paymentStatus === "PAID";
  const failed = paymentStatus === "FAILED" || paymentStatus === "REJECTED";
  const amountLabel =
    currency && currency !== "NGN"
      ? `${currency} ${Math.round(amountNGN).toLocaleString("en-NG")}`
      : `₦${Math.round(amountNGN).toLocaleString("en-NG")}`;

  async function confirm() {
    setBusy(true);
    try {
      const raw = arrived.trim();
      const arrivedAmount = raw ? Number(raw) : undefined;
      const res = await fetch(`/api/admin/payments/order-${orderId}/confirm`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(arrivedAmount != null && Number.isFinite(arrivedAmount) ? { arrivedAmount } : {}),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(typeof j.error === "string" ? j.error : "Could not approve payment");
      toast.success("Bank transfer approved");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not approve payment");
    } finally {
      setBusy(false);
    }
  }

  async function reject() {
    if (!reason.trim()) {
      toast.error("Enter a reason so the customer knows what to send next");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/payments/order-${orderId}/reject`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(typeof j.error === "string" ? j.error : "Could not reject payment");
      toast.success("Receipt rejected");
      setRejectOpen(false);
      setReason("");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not reject payment");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="calm-ops-card calm-now" data-accent="gold">
      <p className="calm-ops-label">
        Bank transfer
      </p>
      <h2 className="calm-ops-h2 mt-1">Proof of payment</h2>
      <p className="mt-2 font-body text-base leading-6 text-charcoal">
        Expected {amountLabel} for {orderNumber}. Open the receipt, check it against the bank, then approve or
        reject.
      </p>

      {pending && !receiptUrl ? (
        <p className="mt-4 rounded-2xl border border-sand bg-bg-card px-4 py-3 font-sans text-sm text-warning">
          The customer has not uploaded a receipt yet. This order stays unpaid until they do.
        </p>
      ) : null}

      {failed ? (
        <p className="mt-4 rounded-2xl border border-error/30 bg-bg-card px-4 py-3 font-sans text-sm text-error">
          This receipt was rejected. The customer needs to pay again or upload a new proof.
        </p>
      ) : null}

      {paid ? (
        <p className="mt-4 rounded-2xl border border-success/20 bg-bg-card px-4 py-3 font-sans text-sm text-success">
          Payment is approved. Keep the receipt on file below.
        </p>
      ) : null}

      {receiptUrl ? (
        <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_240px]">
          <div className="overflow-hidden rounded-2xl border border-sand bg-white">
            {isPdfUrl(proofSrc) ? (
              <iframe title="Payment receipt" src={proofSrc} className="h-[420px] w-full" />
            ) : (
              <button
                type="button"
                className="block w-full"
                onClick={() => setLightbox(true)}
                aria-label="Enlarge receipt"
              >
                <Image
                  src={proofSrc}
                  alt="Payment receipt"
                  width={900}
                  height={1200}
                  className="max-h-[420px] w-full object-contain"
                  unoptimized
                />
              </button>
            )}
          </div>
          <div className="space-y-3">
            <a
              href={proofSrc}
              target="_blank"
              rel="noreferrer"
              className="calm-ops-btn w-full"
              data-variant="ghost"
            >
              Open receipt in a new tab
            </a>
            {pending ? (
              <>
                <label className="block font-body text-sm text-charcoal">
                  Amount that arrived
                  <input
                    type="text"
                    inputMode="decimal"
                    value={arrived}
                    onChange={(e) => setArrived(e.target.value)}
                    placeholder={String(Math.round(amountNGN))}
                    className="calm-ops-field mt-1 w-full"
                  />
                </label>
                <p className="font-body text-sm text-charcoal-mid">
                  Leave blank if the full amount landed. Enter a shortfall only if the bank credited less.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void confirm()}
                  className="calm-ops-btn w-full"
                  data-variant="ok"
                >
                  {busy ? "Saving…" : "Approve payment"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setRejectOpen(true)}
                  className="calm-ops-btn w-full"
                  data-variant="danger"
                >
                  Reject receipt
                </button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      {lightbox && receiptUrl ? (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-4"
          onClick={() => setLightbox(false)}
          role="dialog"
          aria-modal
        >
          <div className="relative max-h-[90vh] max-w-4xl rounded-2xl bg-white p-3" onClick={(e) => e.stopPropagation()}>
            <Image
              src={proofSrc}
              alt="Payment receipt"
              width={1200}
              height={1600}
              className="max-h-[85vh] w-auto object-contain"
              unoptimized
            />
            <button
              type="button"
              className="calm-ops-btn absolute right-3 top-3"
              data-variant="ghost"
              data-size="sm"
              onClick={() => setLightbox(false)}
            >
              Close
            </button>
          </div>
        </div>
      ) : null}

      {rejectOpen ? (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-3xl border border-sand bg-bg-card p-6 shadow-xl">
            <p className="calm-ops-h2">Reject this receipt</p>
            <p className="mt-2 font-sans text-sm text-text-mid">
              The customer will be emailed this reason.
            </p>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={4}
              placeholder="Blurry image, wrong amount, name does not match…"
              className="mt-4 w-full rounded-2xl border border-sand bg-bg-card p-3 font-sans text-sm text-ink"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="calm-ops-btn" data-variant="ghost" onClick={() => setRejectOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                className="calm-ops-btn !border-wine !bg-wine !text-white"
                onClick={() => void reject()}
              >
                Reject receipt
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
