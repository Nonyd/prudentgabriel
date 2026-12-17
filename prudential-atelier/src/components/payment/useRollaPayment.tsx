"use client";

import { useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import { RollaPayTransfer, type RollaState } from "@/components/payment/RollaPayTransfer";
import { openRollaPopup } from "@/lib/rollapay-popup";
import { readJsonBody, jsonErrorMessage } from "@/lib/http/read-json";
import type { RollaMode } from "@/components/checkout/PaymentMethodSelector";
import type { RollaPayStart } from "@/lib/payments/rollapay-start";

type Options = {
  /** Asks our server to start the payment (its own route per kind of payment). */
  start: (mode: RollaMode) => Promise<RollaPayStart>;
  /** Extra fields the status check needs (a shop order sends its id and guest email). Read at call time. */
  statusFields?: () => Record<string, string | undefined>;
  onPaid: (reference: string) => void;
  /** The pending page's `type`: order, consultation or bespoke. */
  pendingType: "order" | "consultation" | "bespoke";
  /** Whether Rolla's card window is set up, to offer it from the transfer panel. */
  cardAvailable: boolean;
};

async function askStatus(reference: string, fields?: Record<string, string | undefined>): Promise<RollaState> {
  const r = await fetch("/api/payment/rollapay/status", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...fields, reference }),
  });
  const j = await readJsonBody(r);
  if (!r.ok) throw new Error(jsonErrorMessage(j.error, "Could not check the payment"));
  const state = j.state as RollaState | undefined;
  return state === "paid" || state === "failed" || state === "review" ? state : "pending";
}

/**
 * Rolla on our own page: the one-off account (naira) shown and watched here, or
 * Rolla's card window opened over the page. The popup's word is never proof:
 * every outcome comes from our server, which asks Rolla.
 */
export function useRollaPayment(opts: Options): {
  /** Starts (or restarts) a payment. Throws with a message for the client. */
  begin: (mode: RollaMode) => Promise<void>;
  /** The transfer panel while an account is open, else null. */
  panel: ReactNode;
  active: boolean;
  reset: () => void;
} {
  const [start, setStart] = useState<Extract<RollaPayStart, { mode: "transfer" }> | null>(null);
  const [renewing, setRenewing] = useState(false);

  const check = (reference: string) => askStatus(reference, opts.statusFields?.());
  const pendingPage = (reference: string) => {
    window.location.href = `/payment/pending?via=online&type=${opts.pendingType}&reference=${encodeURIComponent(reference)}`;
  };

  async function begin(mode: RollaMode) {
    const s = await opts.start(mode);
    if (s.mode === "transfer") {
      setStart(s);
      return;
    }
    setStart(null);
    const reference = await openRollaPopup(s.popup);
    if (!reference) {
      toast("Payment not completed. Nothing was charged; you can try again.");
      return;
    }
    for (let i = 0; i < 10; i++) {
      const state = await check(reference).catch(() => "pending" as const);
      if (state === "paid") return opts.onPaid(reference);
      if (state === "failed") {
        toast.error("The payment did not go through. Please try again or choose another method.");
        return;
      }
      if (state === "review") break;
      await new Promise((r) => setTimeout(r, 3000));
    }
    pendingPage(reference);
  }

  async function again(mode: RollaMode) {
    setRenewing(true);
    try {
      await begin(mode);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not start payment");
    } finally {
      setRenewing(false);
    }
  }

  const panel = start ? (
    <RollaPayTransfer
      account={start.account}
      checkStatus={check}
      onPaid={() => opts.onPaid(start.reference)}
      onReview={() => pendingPage(start.reference)}
      onRenew={() => void again("transfer")}
      onUseCard={opts.cardAvailable ? () => void again("popup") : undefined}
      renewing={renewing}
    />
  ) : null;

  return { begin, panel, active: Boolean(start), reset: () => setStart(null) };
}
