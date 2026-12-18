/** Wallet rules with no server imports: used by the form, the route and the tests. */

export const WALLET_KINDS = ["REFUND", "GOODWILL", "USED", "CORRECTION"] as const;
export type WalletKind = (typeof WALLET_KINDS)[number];

/** A typing slip guard, not a policy: one entry may not exceed this. */
export const MAX_WALLET_ENTRY_NGN = 20_000_000;

export const WALLET_KIND_LABEL: Record<WalletKind, string> = {
  REFUND: "Refund kept as credit",
  GOODWILL: "Gift from the house",
  USED: "Used on an order",
  CORRECTION: "Correction",
};

/** USED always takes money out; a refund or gift always adds; a correction keeps its sign. */
export function signedWalletAmount(kind: WalletKind, amountNGN: number): number {
  const rounded = Math.round(amountNGN * 100) / 100;
  if (kind === "CORRECTION") return rounded;
  return kind === "USED" ? -Math.abs(rounded) : Math.abs(rounded);
}

/** Null when the entry is fine; otherwise what to tell the person filling it in. */
export function walletEntryProblem(e: { kind: WalletKind; amountNGN: number; description: string; orderRef?: string | null }): string | null {
  if (!Number.isFinite(e.amountNGN) || Math.round(e.amountNGN * 100) === 0) return "Enter an amount in naira.";
  if (e.kind !== "CORRECTION" && e.amountNGN < 0) return "Enter the amount without a minus sign.";
  if (Math.abs(e.amountNGN) > MAX_WALLET_ENTRY_NGN) return "That amount is too large for one entry.";
  if (!e.description.trim()) return "Say what it is for. She will see this.";
  if (e.kind === "USED" && !e.orderRef?.trim()) return "Enter the order number it was used on.";
  return null;
}
