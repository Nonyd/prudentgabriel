"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";

export function AdminCustomerPointsForm({ userId, currentBalance }: { userId: string; currentBalance: number }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit() {
    const n = Number.parseInt(amount, 10);
    if (!Number.isFinite(n) || n === 0) {
      toast.error("Enter a non-zero point amount (negative to deduct)");
      return;
    }
    if (!reason.trim()) {
      toast.error("A reason is required");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/customers/${userId}/points`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: n, description: reason.trim() }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((j as { error?: string }).error ?? "Could not adjust points");
      toast.success(`Balance is now ${(j as { pointsBalance?: number }).pointsBalance ?? n}`);
      setAmount("");
      setReason("");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card-surface rounded-2xl p-5 sm:p-6">
      <h2 className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">Adjust points</h2>
      <p className="mt-1 font-sans text-13px text-text-mid">
        Balance {currentBalance.toLocaleString()} points. The reason is kept on the ledger.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <input
          type="number"
          aria-label="Points (positive to grant, negative to deduct)"
          placeholder="Points (+ grant / − deduct)"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-full rounded-xl border border-sand bg-bg-card px-3.5 py-2.5 font-sans text-sm text-ink outline-none focus:border-nut"
        />
        <input
          type="text"
          aria-label="Reason"
          placeholder="Reason (required)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="w-full rounded-xl border border-sand bg-bg-card px-3.5 py-2.5 font-sans text-sm text-ink outline-none focus:border-nut"
        />
      </div>
      <button
        type="button"
        disabled={saving}
        onClick={() => void submit()}
        className="mt-4 inline-flex min-h-[40px] items-center rounded-full bg-choc px-5 font-sans text-sm font-medium text-cream transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lightbr focus-visible:ring-offset-2 disabled:opacity-50"
      >
        {saving ? "Saving…" : "Record adjustment"}
      </button>
    </div>
  );
}
