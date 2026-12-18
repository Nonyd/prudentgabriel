"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Landmark, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import type { RollapayTransferAccount } from "@/lib/payments/rollapay";

export type RollaState = "pending" | "paid" | "failed" | "review";

type Props = {
  account: RollapayTransferAccount;
  /** Asks the server, which asks Rolla. */
  checkStatus: (reference: string) => Promise<RollaState>;
  onPaid: () => void;
  onReview: () => void;
  /** A fresh account after this one expired. */
  onRenew: () => void;
  /** Card and the other methods, when the popup is set up. */
  onUseCard?: () => void;
  renewing?: boolean;
};

const POLL_MS = 5_000;

function formatNaira(n: number): string {
  return `₦${n.toLocaleString("en-NG", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

function CopyRow({ label, value, display }: { label: string; value: string; display?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 border-b border-sand/70 py-3 last:border-b-0">
      <div className="min-w-0">
        <p className="font-sans text-[10px] uppercase tracking-wider text-text-light">{label}</p>
        <p className="mt-0.5 break-words font-body text-base text-choc">{display ?? value}</p>
      </div>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(value).then(
            () => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            },
            () => toast.error("Could not copy. Please copy it by hand."),
          );
        }}
        className="rolla-copy inline-flex min-h-[44px] shrink-0 items-center gap-1.5 border border-sand px-3 font-sans text-[10px] uppercase tracking-wider text-choc hover:border-choc"
        aria-label={`Copy ${label.toLowerCase()}`}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

function useCountdown(expiresAt: string | null): number | null {
  const end = expiresAt ? Date.parse(expiresAt) : NaN;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!Number.isFinite(end)) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [end]);
  return Number.isFinite(end) ? Math.max(0, end - now) : null;
}

/** The one-off Rolla account, on our own page, watched until the transfer lands. */
export function RollaPayTransfer({ account, checkStatus, onPaid, onReview, onRenew, onUseCard, renewing }: Props) {
  const [state, setState] = useState<RollaState>("pending");
  const left = useCountdown(account.expiresAt);
  const expired = state === "failed" || left === 0;
  const done = useRef(false);

  const check = useCallback(async () => {
    if (done.current) return;
    const s = await checkStatus(account.reference).catch(() => "pending" as const);
    if (done.current) return;
    setState(s);
    if (s === "paid") {
      done.current = true;
      onPaid();
    } else if (s === "review") {
      done.current = true;
      onReview();
    }
  }, [account.reference, checkStatus, onPaid, onReview]);

  useEffect(() => {
    done.current = false;
    setState("pending");
  }, [account.reference]);

  useEffect(() => {
    if (state !== "pending") return;
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") void check();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [check, state]);

  const mins = left === null ? null : Math.floor(left / 60_000);
  const secs = left === null ? null : Math.floor((left % 60_000) / 1000);

  if (expired && state !== "paid") {
    return (
      <div className="rolla-box border border-sand bg-[#FAF7F2] p-5" role="status">
        <p className="font-display text-lg text-choc">This account number has expired</p>
        <p className="mt-2 font-body text-sm leading-6 text-text-mid">
          Don&apos;t send money to it now. If you already sent the transfer, don&apos;t send it again: it will
          still be credited, and we will email you when it is. Otherwise, get a new account number.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={renewing}
            onClick={onRenew}
            className="rolla-go inline-flex min-h-[44px] items-center gap-2 bg-choc px-5 font-sans text-[11px] uppercase tracking-wider text-cream disabled:opacity-60"
          >
            {renewing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Get a new account number
          </button>
          {onUseCard ? (
            <button
              type="button"
              onClick={onUseCard}
              className="min-h-[44px] font-body text-sm text-charcoal-mid underline underline-offset-4 hover:text-choc"
            >
              Pay by card or another method
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="rolla-box border border-sand bg-[#FAF7F2] p-5">
      <div className="flex items-start gap-3">
        <Landmark className="mt-1 h-5 w-5 shrink-0 text-choc" strokeWidth={1.25} />
        <div>
          <p className="font-display text-lg text-choc">Transfer {formatNaira(account.amount)}</p>
          <p className="mt-1 font-body text-sm leading-6 text-text-mid">
            Send exactly this amount from your bank app to the account below. It is for this payment only.
          </p>
        </div>
      </div>
      <div className="rolla-rows mt-4 bg-bg-card px-4">
        <CopyRow label="Amount" value={String(account.amount)} display={formatNaira(account.amount)} />
        <CopyRow label="Account number" value={account.accountNumber} />
        <CopyRow label="Bank" value={account.bankName} />
        {account.accountName ? <CopyRow label="Account name" value={account.accountName} /> : null}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="inline-flex items-center gap-2 font-body text-sm text-choc" role="status" aria-live="polite">
          <Loader2 className="h-4 w-4 animate-spin text-nut" />
          Waiting for your transfer. This page updates by itself.
        </p>
        {mins !== null && secs !== null ? (
          <p className="font-sans text-xs text-text-light">
            Expires in {mins}:{String(secs).padStart(2, "0")}
          </p>
        ) : null}
      </div>
      <p className="mt-3 font-body text-xs leading-5 text-text-light">
        Send a different amount and the transfer may be refused. No receipt needed: we confirm it with the bank
        automatically. You can leave this page once you have sent it; we email you when it lands.
      </p>
      {onUseCard ? (
        <button
          type="button"
          onClick={onUseCard}
          className="mt-3 min-h-[44px] font-body text-sm text-charcoal-mid underline underline-offset-4 hover:text-choc"
        >
          Pay by card or another method instead
        </button>
      ) : null}
    </div>
  );
}
