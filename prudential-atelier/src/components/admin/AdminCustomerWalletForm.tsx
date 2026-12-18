"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";
import { WALLET_KINDS, WALLET_KIND_LABEL, walletEntryProblem, type WalletKind } from "@/lib/wallet-rules";

const field =
  "w-full min-h-[44px] rounded-xl border border-sand bg-bg-card px-3.5 py-2.5 font-sans text-sm text-ink outline-none focus:border-nut";

const HINT: Record<WalletKind, string> = {
  REFUND: "Adds to her wallet. Use when a refund is kept as credit instead of sent to her bank.",
  GOODWILL: "Adds to her wallet.",
  USED: "Takes from her wallet. Record it when you put the credit towards an order.",
  CORRECTION: "Fixes a mistake. Start with a minus sign to take money out.",
};

/** Staff side of the client's naira wallet. Entries are never edited or deleted. */
export function AdminCustomerWalletForm({ userId, balanceNGN }: { userId: string; balanceNGN: number }) {
  const router = useRouter();
  const [kind, setKind] = useState<WalletKind>("REFUND");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [orderRef, setOrderRef] = useState("");
  const [saving, setSaving] = useState(false);
  // One key per entry: a double press or a retry after a lost connection writes one row.
  const [key, setKey] = useState(() => crypto.randomUUID());

  async function submit() {
    const entry = { kind, amountNGN: Number(amount.replace(/[,₦\s]/g, "") || NaN), description, orderRef };
    const problem = walletEntryProblem(entry);
    if (problem) {
      toast.error(problem);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/customers/${userId}/wallet`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...entry, orderRef: orderRef.trim() || undefined, idempotencyKey: key }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string; balanceNGN?: number };
      if (!res.ok) throw new Error(j.error ?? "Could not save this. Please try again.");
      toast.success(`Wallet is now ₦${(j.balanceNGN ?? 0).toLocaleString("en-NG")}`);
      setAmount("");
      setDescription("");
      setOrderRef("");
      setKey(crypto.randomUUID());
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save this. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card-surface rounded-2xl p-5 sm:p-6">
      <h2 className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">Wallet</h2>
      <p className="mt-1 font-sans text-13px text-text-mid">
        Balance ₦{balanceNGN.toLocaleString("en-NG")}. She sees every entry in her account.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block font-sans text-12px text-text-mid">What is it?</span>
          <select className={field} value={kind} onChange={(e) => setKind(e.target.value as WalletKind)}>
            {WALLET_KINDS.map((k) => (
              <option key={k} value={k}>
                {WALLET_KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block font-sans text-12px text-text-mid">Amount in naira</span>
          <input className={field} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="25,000" />
        </label>
        <label className="block">
          <span className="mb-1 block font-sans text-12px text-text-mid">What it is for</span>
          <input className={field} value={description} maxLength={200} onChange={(e) => setDescription(e.target.value)} placeholder="Size exchange" />
        </label>
        <label className="block">
          <span className="mb-1 block font-sans text-12px text-text-mid">
            Order number{kind === "USED" ? "" : " (optional)"}
          </span>
          <input className={field} value={orderRef} maxLength={60} onChange={(e) => setOrderRef(e.target.value)} placeholder="PA-RTW-1980" />
        </label>
      </div>
      <p className="mt-3 font-sans text-12px text-text-mid">{HINT[kind]}</p>
      <button
        type="button"
        disabled={saving}
        onClick={() => void submit()}
        className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-choc px-5 font-sans text-sm font-medium text-cream transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lightbr focus-visible:ring-offset-2 disabled:opacity-50"
      >
        {saving ? "Saving" : "Save to her wallet"}
      </button>
    </div>
  );
}
