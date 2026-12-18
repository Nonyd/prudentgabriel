"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import toast from "react-hot-toast";
import { PaymentMethodSelector, type RollaMode } from "@/components/checkout/PaymentMethodSelector";
import { useRollaPayment } from "@/components/payment/useRollaPayment";
import type { RollaPayStart } from "@/lib/payments/rollapay-start";
import { StripePayBlock } from "@/components/checkout/StripePayBlock";
import type { PaymentCurrency, PaymentGatewayType } from "@/lib/payments/index";
import { convertAtLockedRate } from "@/lib/fx";
import { asShopPayCurrency, formatBespokeBook, lockedFxFromAtelier } from "@/lib/atelier-fx";
import { formatInvoiceCurrency } from "@/lib/invoice";
import type { InvoiceCurrency } from "@/types/invoice";
import { roundToKobo } from "@/lib/money";
import { currenciesWithMethods, defaultPayCurrency } from "@/lib/invoice-pay-options";

const MIN_PARTIAL = 10_000;

type PayOption = "deposit" | "full" | "custom";

export type BespokePayView = {
  id: string;
  orderRef: string;
  outfitDescription: string | null;
  totalAmount: number;
  amountPaid: number;
  balance: number;
  currency: string;
  fxRateLocked: number | null;
  fxGbpRateLocked: number | null;
  fxRateSource: string | null;
  fxRateFetchedAt: Date | string | null;
  fxRateStale: boolean;
  fxUsdAmountLocked: number | null;
  fxGbpAmountLocked: number | null;
  remainingDepositNGN: number;
  depositRequiredNGN: number;
};

function asFormatCur(c: PaymentCurrency): InvoiceCurrency {
  if (c === "USD" || c === "GBP") return c;
  return "NGN";
}

export function BespokePayClient({ order }: { order: BespokePayView }) {
  const fx = lockedFxFromAtelier(order);
  const shopCurrency = asShopPayCurrency(order.currency) as PaymentCurrency;
  const [payCurrency, setPayCurrency] = useState<PaymentCurrency>(shopCurrency);

  const remainingDeposit = order.remainingDepositNGN;
  const showDeposit = remainingDeposit > 0.01;
  const fullAmount = roundToKobo(order.balance);
  const [availableCurrencies, setAvailableCurrencies] = useState<PaymentCurrency[] | null>(null);

  const [payOption, setPayOption] = useState<PayOption>(showDeposit ? "deposit" : "full");
  const [customAmountNGN, setCustomAmountNGN] = useState(
    Math.min(fullAmount, Math.max(MIN_PARTIAL, showDeposit ? remainingDeposit : fullAmount)),
  );
  const [gateway, setGateway] = useState<PaymentGatewayType | null>(null);
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const paymentRef = useMemo(
    () => `PA-BESPOKE-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    [],
  );
  const [stripeClientSecret, setStripeClientSecret] = useState<string | null>(null);
  const [stripePk, setStripePk] = useState("");
  const [rollaMode, setRollaMode] = useState<RollaMode>("transfer");
  const [rollaCard, setRollaCard] = useState(false);
  const rolla = useRollaPayment({
    pendingType: "bespoke",
    cardAvailable: rollaCard,
    start: async (mode) => {
      const res = await fetch(`/api/bespoke/${order.id}/initialize-payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: amountNGN, currency: payCurrency, gateway: "ROLLAPAY", rollaMode: mode }),
      });
      const data = (await res.json()) as { rolla?: RollaPayStart; error?: string };
      const started = data.rolla;
      if (!res.ok || !started) throw new Error(data.error ?? "Could not start payment");
      return started;
    },
    onPaid: (reference) => {
      window.location.href = `/payment/success?type=bespoke&orderId=${encodeURIComponent(order.id)}&reference=${encodeURIComponent(reference)}`;
    },
  });

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/payments/public-config?line=ATELIER")
      .then((r) => r.json())
      .then((data: { gateways?: Record<PaymentCurrency, PaymentGatewayType[]> }) => {
        if (cancelled) return;
        const available = currenciesWithMethods(data.gateways ?? { NGN: [], USD: [], GBP: [] });
        setAvailableCurrencies(available);
        const next = defaultPayCurrency(order.currency, available);
        if (next) setPayCurrency(next);
      })
      .catch(() => {
        if (!cancelled) setAvailableCurrencies(["NGN"]);
      });
    return () => {
      cancelled = true;
    };
  }, [order.currency]);

  const amountNGN = useMemo(() => {
    if (payOption === "deposit" && showDeposit) return remainingDeposit;
    if (payOption === "full") return fullAmount;
    return customAmountNGN;
  }, [customAmountNGN, fullAmount, payOption, remainingDeposit, showDeposit]);

  const displayAmount =
    payCurrency === "NGN" ? amountNGN : convertAtLockedRate(amountNGN, payCurrency, fx);

  const stripeReturnUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    return `${window.location.origin}/api/bespoke/${order.id}/verify-payment?gateway=STRIPE`;
  }, [order.id]);

  async function pay() {
    if (!gateway) {
      toast.error("Choose a payment method");
      return;
    }
    if (amountNGN < MIN_PARTIAL && amountNGN < order.balance) {
      toast.error(`Minimum partial payment is ₦${MIN_PARTIAL.toLocaleString("en-NG")}`);
      return;
    }
    if (amountNGN > order.balance) {
      toast.error("Amount cannot exceed your balance");
      return;
    }

    setBusy(true);
    try {
      if (gateway === "BANK_TRANSFER") {
        if (!receiptUrl) {
          toast.error("Upload your payment receipt");
          setBusy(false);
          return;
        }
        const res = await fetch(`/api/bespoke/${order.id}/bank-transfer`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount: amountNGN, receiptUrl, currency: payCurrency }),
        });
        const data = (await res.json()) as { redirectUrl?: string; error?: string };
        if (!res.ok) throw new Error(data.error ?? "Could not submit receipt");
        window.location.href = data.redirectUrl!;
        return;
      }

      if (gateway === "ROLLAPAY") {
        await rolla.begin(payCurrency === "NGN" ? rollaMode : "popup");
        setBusy(false);
        return;
      }

      const res = await fetch(`/api/bespoke/${order.id}/initialize-payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: amountNGN, currency: payCurrency, gateway }),
      });
      const data = (await res.json()) as {
        paymentUrl?: string;
        clientSecret?: string;
        publishableKey?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Could not start payment");

      if (gateway === "STRIPE" && data.clientSecret) {
        setStripeClientSecret(data.clientSecret);
        setStripePk(data.publishableKey ?? "");
        setBusy(false);
        return;
      }

      if (data.paymentUrl) {
        window.location.href = data.paymentUrl;
        return;
      }
      throw new Error("No payment URL returned");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Payment failed");
      setBusy(false);
    }
  }

  const money = (ngn: number) =>
    formatInvoiceCurrency(
      payCurrency === "NGN" ? ngn : convertAtLockedRate(ngn, payCurrency, fx),
      asFormatCur(payCurrency),
    );

  const optionClass = (on: boolean) =>
    `block cursor-pointer rounded-[14px] border p-4 transition-colors ${
      on
        ? "border-choc bg-[rgba(68,41,19,0.04)] shadow-[0_0_0_1px_var(--choc)] dark:border-cream dark:shadow-[0_0_0_1px_var(--cream)]"
        : "border-sand hover:border-lightbr"
    }`;
  const title = order.outfitDescription?.slice(0, 80) || "Your commission";

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <Link href={`/account/orders/bespoke/${order.id}`} className="calm-account-back">
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        {title}
      </Link>
      <header className="calm-account-rise" style={{ "--d": "0.03s" } as React.CSSProperties}>
        <h1 className="calm-account-title">Pay your balance</h1>
        <p className="calm-account-lede">
          {order.orderRef} · {formatBespokeBook(order.balance, order)} to pay
        </p>
      </header>

      <div
        className="calm-account-rise flex flex-col gap-5 lg:flex-row lg:items-start"
        style={{ "--d": "0.1s" } as React.CSSProperties}
      >
        <div className="min-w-0 flex-1 space-y-4">
          <section className="calm-account-card space-y-4 p-5 sm:px-6">
            <h2 className="calm-account-h2">How much would you like to pay?</h2>
            <div className="space-y-3">
              {showDeposit ? (
                <label className={optionClass(payOption === "deposit")}>
                  <div className="flex items-start gap-3">
                    <input
                      type="radio"
                      name="pay-option"
                      checked={payOption === "deposit"}
                      onChange={() => setPayOption("deposit")}
                      className="mt-1 accent-[#442913]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-sans text-[15px] font-medium text-choc dark:text-cream">
                        Pay remaining deposit
                      </p>
                      <p className="mt-1 font-display text-[30px] font-semibold leading-none text-choc dark:text-cream">
                        {money(remainingDeposit)}
                      </p>
                      <p className="mt-2 font-sans text-[13px] text-text-mid">
                        The figure on your invoice, less anything already confirmed.
                      </p>
                    </div>
                  </div>
                </label>
              ) : null}

              <label className={optionClass(payOption === "full")}>
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="pay-option"
                    checked={payOption === "full"}
                    onChange={() => setPayOption("full")}
                    className="mt-1 accent-[#442913]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-sans text-[15px] font-medium text-choc dark:text-cream">
                      Pay outstanding balance
                    </p>
                    <p className="mt-1 font-display text-[30px] font-semibold leading-none text-choc dark:text-cream">
                      {money(fullAmount)}
                    </p>
                  </div>
                </div>
              </label>

              <label className={optionClass(payOption === "custom")}>
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="pay-option"
                    checked={payOption === "custom"}
                    onChange={() => setPayOption("custom")}
                    className="mt-1 accent-[#442913]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-sans text-[15px] font-medium text-choc dark:text-cream">Custom amount</p>
                    <p className="mt-1 font-sans text-[13px] text-text-mid">
                      Minimum partial payment ₦{MIN_PARTIAL.toLocaleString("en-NG")}.
                    </p>
                    {payOption === "custom" ? (
                      <input
                        type="number"
                        min={order.balance <= MIN_PARTIAL ? order.balance : MIN_PARTIAL}
                        max={Math.round(order.balance)}
                        value={customAmountNGN}
                        onChange={(e) => setCustomAmountNGN(Number(e.target.value))}
                        aria-label="Amount in naira"
                        className="mt-3 min-h-[44px] w-full border border-sand bg-transparent px-3 font-sans text-[15px] text-ink"
                      />
                    ) : null}
                  </div>
                </div>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="calm-account-label mr-1">Pay in</span>
              {(availableCurrencies ?? [payCurrency]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setPayCurrency(c)}
                  aria-pressed={payCurrency === c}
                  className="calm-account-chip"
                >
                  {c}
                </button>
              ))}
              <span className="ml-auto font-display text-[24px] font-semibold text-choc dark:text-cream">
                {money(amountNGN)}
              </span>
            </div>
          </section>

          <section className="calm-account-card p-5 sm:px-6">
            <h2 className="calm-account-h2 mb-4">How you will pay</h2>
            <PaymentMethodSelector
              currency={payCurrency}
              businessLine="ATELIER"
              amount={displayAmount}
              amountNGN={amountNGN}
              paymentReference={paymentRef}
              selected={gateway}
              onSelect={(g) => {
                setGateway(g);
                if (g !== "ROLLAPAY") rolla.reset();
              }}
              rollaMode={rollaMode}
              onRollaMode={(m) => {
                setRollaMode(m);
                rolla.reset();
              }}
              onRollaCardAvailable={setRollaCard}
              receiptUrl={receiptUrl}
              onReceiptUploaded={setReceiptUrl}
            />

            {rolla.panel ? <div className="mt-6">{rolla.panel}</div> : null}

            {rolla.active ? null : stripeClientSecret && stripePk ? (
              <StripePayBlock
                clientSecret={stripeClientSecret}
                publishableKey={stripePk}
                returnUrl={stripeReturnUrl}
              />
            ) : (
              <button
                type="button"
                disabled={busy || !gateway}
                onClick={() => void pay()}
                className="calm-account-btn mt-6 w-full"
              >
                {busy ? "Processing…" : `Pay ${money(amountNGN)}`}
              </button>
            )}
          </section>
        </div>

        <aside className="w-full shrink-0 space-y-4 lg:w-[320px]">
          <section className="calm-account-card space-y-3 p-5">
            <h2 className="calm-account-h2">{title}</h2>
            <dl className="grid grid-cols-2 gap-x-5 gap-y-3.5">
              <div>
                <dt className="font-sans text-[13px] text-text-mid">Total</dt>
                <dd className="mt-0.5 font-sans text-[15px] text-ink">{formatBespokeBook(order.totalAmount, order)}</dd>
              </div>
              <div>
                <dt className="font-sans text-[13px] text-text-mid">Paid</dt>
                <dd className="mt-0.5 font-sans text-[15px] text-ink">{formatBespokeBook(order.amountPaid, order)}</dd>
              </div>
              <div className="col-span-2">
                <dt className="font-sans text-[13px] text-text-mid">Balance</dt>
                <dd className="mt-0.5 font-display text-[30px] font-semibold leading-none text-wine dark:text-cream">
                  {formatBespokeBook(order.balance, order)}
                </dd>
              </div>
            </dl>
          </section>
          <section className="calm-account-card space-y-2 p-5">
            <h2 className="calm-account-h2 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-success" strokeWidth={1.75} aria-hidden />
              Good to know
            </h2>
            <p className="font-sans text-[14px] leading-relaxed text-text-mid">
              Your payment is recorded against {order.orderRef} once it is confirmed. You can pay in parts;
              come back here any time until the balance is cleared.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
