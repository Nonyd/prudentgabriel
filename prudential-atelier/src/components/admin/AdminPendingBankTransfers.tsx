"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import toast from "react-hot-toast";
import { FileText } from "lucide-react";
import { adminReceiptSrc } from "@/lib/media/admin-receipt-src";

type PendingItem = {
  id: string;
  kind: "ORDER" | "CONSULTATION" | "BESPOKE";
  ref: string;
  clientName: string;
  clientEmail: string;
  amountNGN: number;
  currency?: string;
  businessLine?: "RTW" | "ATELIER";
  account?: {
    bankName: string;
    accountNumber: string;
    accountName: string;
    currency: string;
    businessLine: string;
    isActive?: boolean;
  } | null;
  receiptUrl: string;
  submittedAt: string;
  href?: string;
};

export function AdminPendingBankTransfers() {
  const [items, setItems] = useState<PendingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [arrivedById, setArrivedById] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/payments/pending");
      const data = (await res.json()) as { items?: PendingItem[] };
      setItems(data.items ?? []);
    } catch {
      toast.error("Could not load pending transfers");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function confirm(id: string) {
    setBusyId(id);
    try {
      const raw = arrivedById[id]?.trim();
      const arrivedAmount = raw ? Number(raw) : undefined;
      const res = await fetch(`/api/admin/payments/${id}/confirm`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(arrivedAmount != null && Number.isFinite(arrivedAmount) ? { arrivedAmount } : {}),
      });
      if (!res.ok) {
        const j = (await res.json()) as { error?: string };
        throw new Error(j.error ?? "Confirm failed");
      }
      toast.success("Payment confirmed");
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Confirm failed");
    } finally {
      setBusyId(null);
    }
  }

  async function reject(id: string) {
    if (!rejectReason.trim()) {
      toast.error("Enter a rejection reason");
      return;
    }
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/payments/${id}/reject`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: rejectReason.trim() }),
      });
      if (!res.ok) {
        const j = (await res.json()) as { error?: string };
        throw new Error(j.error ?? "Reject failed");
      }
      toast.success("Payment rejected");
      setRejectId(null);
      setRejectReason("");
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Reject failed");
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <section id="transfers" className="calm-ops-card scroll-mt-8">
        <h2 className="calm-ops-h2">Transfers to confirm</h2>
        <p className="mt-3 font-sans text-sm text-text-mid">Loading pending bank transfers…</p>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section id="transfers" className="calm-ops-card scroll-mt-8">
        <h2 className="calm-ops-h2">Transfers to confirm</h2>
        <p className="mt-6 pb-4 text-center font-display text-22px text-success">
          Nothing waiting. Every transfer is confirmed.
        </p>
        <p className="text-center font-sans text-sm text-text-mid">
          When a customer uploads proof, it appears here and on the order page.
        </p>
      </section>
    );
  }

  return (
    <>
      <section id="transfers" className="calm-ops-card scroll-mt-8" data-accent="gold">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="calm-ops-h2">Transfers to confirm</h2>
          <span className="calm-chip" data-tone="needs">
            {items.length} waiting
          </span>
        </div>
        <ul className="mt-4 space-y-3">
          {items.map((item) => {
            const amount =
              item.currency && item.currency !== "NGN"
                ? `${item.currency} ${Math.round(item.amountNGN).toLocaleString("en-NG")}`
                : `₦${Math.round(item.amountNGN).toLocaleString("en-NG")}`;
            const kindLabel = item.kind === "ORDER" ? "Shop order" : item.kind === "CONSULTATION" ? "Consultation" : "Bespoke";
            return (
              <li
                key={item.id}
                className="calm-ops-row flex-nowrap items-stretch gap-4 !rounded-2xl p-3 sm:p-4"
                data-shape="card"
              >
                <button
                  type="button"
                  className="flex w-20 shrink-0 flex-col items-center justify-center gap-1.5 rounded-xl bg-[#f1e8de] font-sans text-xs text-text-mid transition-colors hover:bg-[#eadccf] dark:bg-white/10 dark:hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-choc sm:w-24"
                  onClick={() => setLightbox(adminReceiptSrc(item.receiptUrl))}
                  aria-label={`View receipt for ${item.ref}`}
                >
                  <FileText className="h-6 w-6 text-[#98755b]" aria-hidden />
                  Receipt
                </button>
                <div className="flex min-w-0 flex-1 flex-col gap-1 font-sans text-sm">
                  <p className="font-display text-24px font-semibold leading-none text-ink">{amount}</p>
                  <p className="text-ink">
                    {item.clientName}
                    <span className="text-text-light"> · {item.clientEmail}</span>
                  </p>
                  <p className="text-13px text-text-mid">
                    {kindLabel}
                    {item.businessLine ? ` · ${item.businessLine}` : ""} ·{" "}
                    {item.href ? (
                      <a href={item.href} className="text-ink underline underline-offset-2">
                        {item.ref}
                      </a>
                    ) : (
                      item.ref
                    )}{" "}
                    · sent{" "}
                    {new Date(item.submittedAt).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}
                  </p>
                  {item.account?.accountNumber ? (
                    <p className="text-xs text-text-light">
                      To {item.currency ?? item.account.currency} · {item.account.bankName} · {item.account.accountNumber} ·{" "}
                      {item.account.accountName}
                      {item.account.isActive === false ? <span className="ml-1 text-warning">(retired account)</span> : null}
                    </p>
                  ) : (
                    <p className="text-xs text-text-light">{item.currency ?? "NGN"}</p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Amount arrived"
                      value={arrivedById[item.id] ?? ""}
                      onChange={(e) => setArrivedById((prev) => ({ ...prev, [item.id]: e.target.value }))}
                      className="calm-ops-field w-36"
                      aria-label="Amount received"
                    />
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      className="calm-ops-btn"
                      data-variant="ok"
                      onClick={() => void confirm(item.id)}
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      className="calm-ops-btn"
                      data-variant="danger"
                      onClick={() => {
                        setRejectId(item.id);
                        setRejectReason("");
                      }}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {lightbox ? (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-4"
          onClick={() => setLightbox(null)}
          role="dialog"
          aria-modal
        >
          <div className="relative max-h-[90vh] max-w-4xl rounded-2xl bg-white p-3" onClick={(e) => e.stopPropagation()}>
            <Image
              src={lightbox}
              alt="Payment receipt"
              width={900}
              height={1200}
              className="max-h-[85vh] w-auto object-contain"
              unoptimized
            />
            <button
              type="button"
              className="calm-ops-btn absolute right-3 top-3"
              data-variant="ghost"
              data-size="sm"
              onClick={() => setLightbox(null)}
            >
              Close
            </button>
          </div>
        </div>
      ) : null}

      {rejectId ? (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-3xl border border-sand bg-bg-card p-6 shadow-xl">
            <p className="calm-ops-h2">Reject payment</p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={4}
              placeholder="Reason for rejection…"
              className="mt-4 w-full rounded-2xl border border-sand bg-bg-card p-3 font-sans text-sm text-ink"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="calm-ops-btn" data-variant="ghost" onClick={() => setRejectId(null)}>
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === rejectId}
                className="calm-ops-btn !border-wine !bg-wine !text-white"
                onClick={() => void reject(rejectId)}
              >
                Reject payment
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
