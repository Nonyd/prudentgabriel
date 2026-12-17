import { logError } from "@/lib/logger";
import { getRollapayPopupKey } from "@/lib/payments/config";
import {
  initiateBankTransfer,
  popupTransaction,
  type RollapayCharge,
  type RollapayPopupTransaction,
  type RollapayTransferAccount,
} from "@/lib/payments/rollapay";

/** transfer: a one-off account shown on our page (naira). popup: Rolla's card window over our page. */
export type RollaPayMode = "transfer" | "popup";

export type RollaPayStart =
  | { mode: "transfer"; reference: string; account: RollapayTransferAccount }
  | { mode: "popup"; reference: string; popup: RollapayPopupTransaction };

export class RollaStartError extends Error {}

/**
 * Starts a Rolla payment that stays on our own page. Rolla's hosted page is
 * never used for clients: after a card payment there it replaces our return
 * address with its own and leaves the client on its success screen.
 * Throws RollaStartError with a message for the client.
 */
export async function startRollaOnPage(params: {
  mode: RollaPayMode;
  reference: string;
  charge: RollapayCharge;
  customer: { email: string; name: string; phone?: string | null };
  description: string;
}): Promise<RollaPayStart> {
  const { mode, ...start } = params;
  if (mode === "transfer") {
    if (start.charge.currency !== "NGN") throw new RollaStartError("Bank transfer is only available in naira");
    const account = await initiateBankTransfer(start);
    return { mode, reference: account.reference, account };
  }
  const publicKey = await getRollapayPopupKey();
  if (!publicKey) {
    await logError({
      severity: "WARNING",
      errorType: "ROLLAPAY_PUBLIC_KEY",
      message:
        "A client chose card, but Rolla Pay does not recognise the public key in Developer settings. Copy the public key again from the Rolla dashboard (test and live differ).",
      orderId: start.charge.entityId,
    });
    throw new RollaStartError(
      start.charge.currency === "NGN"
        ? "Card payment is not available right now. Please pay by bank transfer."
        : "Card payment is not available right now. Please choose another payment method.",
    );
  }
  const popup = popupTransaction({ ...start, publicKey });
  return { mode, reference: popup.ref, popup };
}
