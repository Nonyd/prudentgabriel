"use client";

import type { RollapayPopupTransaction } from "@/lib/payments/rollapay";

const WIDGET_SRC = "https://payment.rollapay.com/rolla-pay-widget.js";

type RollaPopInstance = {
  newTransaction(options: RollapayPopupTransaction & {
    onSuccess?: (tx: { reference: string; status: string }) => void;
    onCancel?: () => void;
  }): void;
  close(): void;
};

declare global {
  interface Window {
    RollaPayPop?: new () => RollaPopInstance;
  }
}

let loading: Promise<void> | null = null;

function loadWidget(): Promise<void> {
  if (window.RollaPayPop) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = WIDGET_SRC;
    s.async = true;
    s.onload = () => (window.RollaPayPop ? resolve() : reject(new Error("Rolla Pay did not load")));
    s.onerror = () => reject(new Error("Rolla Pay could not load. Check your connection and try again."));
    document.head.appendChild(s);
  }).catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}

/**
 * Opens Rolla's window over the page. Resolves with the reference when the
 * popup says it was paid (a claim the server still checks), or null when she
 * closed it without paying.
 */
export async function openRollaPopup(tx: RollapayPopupTransaction): Promise<string | null> {
  await loadWidget();
  return new Promise((resolve) => {
    const pop = new window.RollaPayPop!();
    pop.newTransaction({
      ...tx,
      onSuccess: (r) => resolve(r?.reference || tx.ref),
      onCancel: () => resolve(null),
    });
  });
}
