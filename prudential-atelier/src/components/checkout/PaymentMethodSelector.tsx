"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import clsx from "clsx";
import { Building2, CreditCard, Landmark, Upload } from "lucide-react";
import toast from "react-hot-toast";
import type { PaymentCurrency, PaymentGatewayType } from "@/lib/payments/index";
import { formatPrice } from "@/lib/currency";
import type { BusinessLineCode, PublicBankAccount } from "@/lib/payments/bank-account";
import { BankTransferDetails } from "@/components/payment/BankTransferDetails";
import { GatewayPaymentMarks } from "@/components/icons/PaymentMarks";
import { paystackFeeCopy } from "@/lib/payments/paystack-fee";
import { xhrPostFormData } from "@/lib/admin-upload-xhr";
import { RECEIPT_MAX_BYTES, shrinkReceiptImage } from "@/lib/shrink-receipt-image";
import { UploadProgressBar } from "@/components/ui/UploadProgressBar";
type Props = {
  currency: PaymentCurrency;
  businessLine: BusinessLineCode;
  amount: number;
  selected: PaymentGatewayType | null;
  onSelect: (gateway: PaymentGatewayType) => void;
  receiptUrl?: string | null;
  onReceiptUploaded?: (url: string) => void;
  guestEmail?: string | null;
  paymentReference?: string | null;
  amountNGN?: number | null;
  receiptUploadUrl?: string | null;
  /** Rolla in naira: a one-off account on this page (the default), or its card/other-methods popup. */
  rollaMode?: RollaMode;
  onRollaMode?: (mode: RollaMode) => void;
  /** Whether Rolla's card window is set up (it needs the public key). */
  onRollaCardAvailable?: (available: boolean) => void;
};

export type RollaMode = "transfer" | "popup";

const GATEWAY_META: Record<
  Exclude<PaymentGatewayType, "BANK_TRANSFER">,
  { title: string; subtitle: string; badge?: string }
> = {
  PAYSTACK: {
    title: "Card",
    subtitle: "Visa, Mastercard, Verve",
  },
  FLUTTERWAVE: {
    title: "Card, bank, or mobile money",
    subtitle: "Visa, Mastercard, Verve, PayPal",
  },
  STRIPE: {
    title: "International card",
    subtitle: "Visa, Mastercard, PayPal",
    badge: "USD/£",
  },
  MONNIFY: {
    title: "Bank transfer / USSD",
    subtitle: "Pay from your Nigerian bank",
    badge: "NGN",
  },
  // Drawn by rollaOption below.
  ROLLAPAY: { title: "Bank transfer", subtitle: "" },
};

export function PaymentMethodSelector({
  currency,
  businessLine,
  amount,
  selected,
  onSelect,
  receiptUrl,
  onReceiptUploaded,
  guestEmail,
  paymentReference,
  amountNGN,
  receiptUploadUrl,
  rollaMode = "transfer",
  onRollaMode,
  onRollaCardAvailable,
}: Props) {
  const { status } = useSession();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [gateways, setGateways] = useState<PaymentGatewayType[]>([]);
  const [bank, setBank] = useState<PublicBankAccount | null>(null);
  const [paystackChargesIn, setPaystackChargesIn] = useState<PaymentCurrency>(currency);
  const [rollaPopup, setRollaPopup] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    void fetch(`/api/payments/public-config?line=${encodeURIComponent(businessLine)}`)
      .then((r) => r.json())
      .then((data: {
        accounts?: Partial<Record<PaymentCurrency, PublicBankAccount>>;
        gateways?: Record<PaymentCurrency, PaymentGatewayType[]>;
        paystackChargesIn?: Record<PaymentCurrency, PaymentCurrency>;
        publicKeys?: { rollapay?: string };
      }) => {
        if (cancelled) return;
        setBank(data.accounts?.[currency] ?? null);
        // Rolla first: it is the house's own way to pay.
        const list = data.gateways?.[currency] ?? [];
        setGateways(list.includes("ROLLAPAY") ? ["ROLLAPAY", ...list.filter((g) => g !== "ROLLAPAY")] : list);
        setRollaPopup(Boolean(data.publicKeys?.rollapay));
        setPaystackChargesIn(data.paystackChargesIn?.[currency] ?? currency);
        setLoaded(true);
      })
      .catch(() => {
        if (!cancelled) {
          setGateways([]);
          setBank(null);
          setLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [currency, businessLine]);

  const paystackInNaira = currency !== "NGN" && paystackChargesIn === "NGN";

  useEffect(() => {
    onRollaCardAvailable?.(rollaPopup);
  }, [rollaPopup, onRollaCardAvailable]);

  // Bank transfer through Rolla is the default whenever it is offered.
  useEffect(() => {
    if (!loaded || selected || !gateways.includes("ROLLAPAY")) return;
    onSelect("ROLLAPAY");
    onRollaMode?.(currency === "NGN" ? "transfer" : "popup");
  }, [loaded, selected, gateways, currency, onSelect, onRollaMode]);

  // A method chosen in one currency may not exist in the next one: move to the first that does.
  useEffect(() => {
    if (!loaded || !selected || gateways.length === 0 || gateways.includes(selected)) return;
    onSelect(gateways[0]);
    if (gateways[0] === "ROLLAPAY") onRollaMode?.(currency === "NGN" ? "transfer" : "popup");
  }, [loaded, selected, gateways, currency, onSelect, onRollaMode]);

  function rollaOption(mode: RollaMode, title: string, subtitle: string, icon: "bank" | "card") {
    const isSelected = selected === "ROLLAPAY" && (currency !== "NGN" || rollaMode === mode);
    return (
      <button
        key={`ROLLAPAY-${mode}`}
        type="button"
        aria-pressed={isSelected}
        onClick={() => {
          onSelect("ROLLAPAY");
          onRollaMode?.(mode);
        }}
        className={clsx(
          "pay-opt flex w-full items-start gap-3 rounded-none border p-4 text-left transition-colors",
          isSelected ? "border-[1.5px] border-choc bg-[rgba(68,41,19,0.04)]" : "border-[0.5px] border-sand bg-bg-card",
        )}
      >
        <span
          className={clsx(
            "pay-radio mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
            isSelected ? "border-nut bg-nut" : "border-sand",
          )}
        >
          {isSelected ? <span className="h-1.5 w-1.5 rounded-full bg-cream" /> : null}
        </span>
        {icon === "bank" ? (
          <Landmark className="pay-icon mt-0.5 h-5 w-5 shrink-0 text-choc" strokeWidth={1.25} />
        ) : (
          <CreditCard className="pay-icon mt-0.5 h-5 w-5 shrink-0 text-choc" strokeWidth={1.25} />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="font-body text-base text-choc">{title}</p>
            <span className="font-sans text-[10px] uppercase text-text-light">{currency}</span>
          </div>
          <p className="mt-0.5 font-body text-sm text-text-light">{subtitle}</p>
          {icon === "card" ? (
            <GatewayPaymentMarks
              gateway="ROLLAPAY"
              currency={currency}
              className="mt-2.5 flex flex-wrap items-center gap-1 text-choc"
            />
          ) : null}
        </div>
      </button>
    );
  }

  async function uploadReceipt(file: File) {
    if (!onReceiptUploaded) return;
    setUploading(true);
    try {
      const upload = await shrinkReceiptImage(file);
      if (upload.size > RECEIPT_MAX_BYTES) {
        throw new Error(
          upload.type === "application/pdf"
            ? "This PDF is over 5MB. Please upload a screenshot of the transfer instead."
            : "This file is over 5MB. Please upload a screenshot of the transfer instead.",
        );
      }
      const fd = new FormData();
      fd.set("file", upload);
      if (receiptUploadUrl) {
        setProgress(0);
        const j = (await xhrPostFormData(receiptUploadUrl, fd, { onProgress: setProgress, credentials: true })) as {
          url?: string;
          error?: string;
        };
        if (!j.url) throw new Error(j.error ?? "Upload failed");
        onReceiptUploaded(j.url);
        toast.success("Receipt uploaded");
        return;
      }
      if (status !== "authenticated") {
        const email = guestEmail?.trim();
        if (!email) throw new Error("Enter your email before uploading a receipt");
        const tr = await fetch("/api/upload/receipt/ticket", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const tj = (await tr.json()) as { ticket?: string; exp?: number; error?: string };
        if (!tr.ok || !tj.ticket || !tj.exp) throw new Error(tj.error ?? "Could not start upload");
        fd.set("email", email);
        fd.set("ticket", tj.ticket);
        fd.set("exp", String(tj.exp));
      }
      setProgress(0);
      const j = (await xhrPostFormData("/api/upload/receipt", fd, { onProgress: setProgress, credentials: true })) as {
        url?: string;
        error?: string;
      };
      if (!j.url) throw new Error(j.error ?? "Upload failed");
      onReceiptUploaded(j.url);
      toast.success("Receipt uploaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      setProgress(null);
    }
  }

  return (
    <div>
      <p className="pay-title font-display text-lg text-choc">How you&apos;ll pay</p>
      <div className="mt-4 space-y-3">
        {loaded && gateways.length === 0 ? (
          <p className="font-body text-sm text-text-mid">
            No payment methods are available for this currency. Choose another currency if one is offered, or
            contact the atelier.
          </p>
        ) : null}
        {!loaded ? (
          <div className="space-y-2" aria-busy="true" aria-label="Loading payment methods">
            <div className="h-[4.5rem] animate-pulse rounded-sm bg-sand/70" />
            <div className="h-[4.5rem] animate-pulse rounded-sm bg-sand/50" />
          </div>
        ) : null}
        {gateways.map((gw) => {
          if (gw === "BANK_TRANSFER") {
            const isSelected = selected === "BANK_TRANSFER";
            return (
              <div key={gw}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelect("BANK_TRANSFER")}
                  className={clsx(
                    "pay-opt flex w-full items-start gap-3 rounded-none border p-4 text-left transition-colors",
                    isSelected
                      ? "border-[1.5px] border-choc bg-[rgba(68,41,19,0.04)]"
                      : "border-[0.5px] border-sand bg-bg-card",
                  )}
                >
                  <span
                    className={clsx(
                      "pay-radio mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                      isSelected ? "border-nut bg-nut" : "border-sand",
                    )}
                  >
                    {isSelected ? <span className="h-1.5 w-1.5 rounded-full bg-cream" /> : null}
                  </span>
                  <Building2 className="pay-icon mt-0.5 h-5 w-5 shrink-0 text-choc" strokeWidth={1.25} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-body text-base text-choc">Direct Bank Transfer</p>
                      <span className="font-sans text-[10px] uppercase text-text-light">{currency}</span>
                    </div>
                    <p className="mt-0.5 font-body text-sm text-text-light">Upload proof of payment</p>
                  </div>
                </button>
                {isSelected && bank ? (
                  <div className="pay-bank mt-2 rounded-none border border-sand bg-[#FAF7F2] p-4">
                    <BankTransferDetails bank={bank} paymentReference={paymentReference} />
                    <p className="mt-2 font-serif text-lg text-choc">{formatPrice(amount, currency)}</p>
                    {currency !== "NGN" && amountNGN != null ? (
                      <p className="mt-1 font-body text-xs text-text-light">
                        Equivalent ₦{Math.round(amountNGN).toLocaleString("en-NG")} at the rate locked on this order.
                      </p>
                    ) : null}
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void uploadReceipt(f);
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileRef.current?.click()}
                      className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-none border border-choc bg-bg-card px-4 py-2 font-sans text-[10px] uppercase tracking-wider text-choc"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {uploading ? "Uploading…" : receiptUrl ? "Replace receipt" : "Upload payment receipt"}
                    </button>
                    <UploadProgressBar value={progress} label="Receipt" tone="storefront" className="mt-3 max-w-xs" />
                    <p className="mt-2 font-sans text-[10px] text-text-light">
                      A photo from your phone is fine, including iPhone photos. PDF also works.
                    </p>
                    {receiptUrl ? (
                      <p className="mt-2 font-sans text-xs text-nut">Receipt attached ✓</p>
                    ) : null}
                    <p className="mt-3 font-body text-xs text-text-light">
                      Click confirm to place the order. You can upload your receipt before or after — we attach it
                      once the order exists. Our team will verify within 2–4 hours.
                    </p>
                  </div>
                ) : null}
              </div>
            );
          }

          if (gw === "ROLLAPAY") {
            if (currency !== "NGN") {
              return rollaOption("popup", "Card", "Visa, Mastercard · secure Rolla Pay window, on this page", "card");
            }
            return (
              <div key={gw} className="space-y-3">
                {rollaOption(
                  "transfer",
                  "Bank transfer",
                  "Pay into an account made just for this payment. Confirmed automatically, no receipt needed.",
                  "bank",
                )}
                {rollaPopup
                  ? rollaOption("popup", "Card, PalmPay and more", "Secure Rolla Pay window, on this page", "card")
                  : null}
              </div>
            );
          }

          const meta = GATEWAY_META[gw];
          const isSelected = selected === gw;
          const badge =
            gw === "STRIPE"
              ? currency === "GBP"
                ? "GBP"
                : "USD"
              : gw === "PAYSTACK"
                ? paystackChargesIn
                : gw === "FLUTTERWAVE"
                  ? currency
                  : meta.badge;
          const bankStyle = gw === "MONNIFY";
          const title = meta.title;
          const subtitle =
            gw === "PAYSTACK" && currency !== "NGN"
              ? paystackInNaira
                ? "Visa, Mastercard · charged in naira"
                : "Visa, Mastercard"
              : meta.subtitle;

          return (
            <button
              key={gw}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(gw)}
              className={clsx(
                "pay-opt flex w-full items-start gap-3 rounded-none border p-4 text-left transition-colors",
                isSelected
                  ? "border-[1.5px] border-choc bg-[rgba(68,41,19,0.04)]"
                  : "border-[0.5px] border-sand bg-bg-card",
              )}
            >
              <span
                className={clsx(
                  "pay-radio mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                  isSelected ? "border-nut bg-nut" : "border-sand",
                )}
              >
                {isSelected ? <span className="h-1.5 w-1.5 rounded-full bg-cream" /> : null}
              </span>
              {bankStyle ? (
                <Landmark className="pay-icon mt-0.5 h-5 w-5 shrink-0 text-choc" strokeWidth={1.25} />
              ) : null}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-body text-base text-choc">{title}</p>
                  {badge ? (
                    <span className="font-sans text-[10px] uppercase text-text-light">{badge}</span>
                  ) : null}
                </div>
                <p className="mt-0.5 font-body text-sm text-text-light">{subtitle}</p>
                {!bankStyle ? (
                  <GatewayPaymentMarks
                    gateway={gw}
                    currency={currency}
                    className="mt-2.5 flex flex-wrap items-center gap-1 text-choc"
                  />
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
      {gateways.includes("PAYSTACK") ? (
        <p className="mt-4 font-body text-sm leading-6 text-charcoal-mid">
          {currency === "NGN"
            ? paystackFeeCopy(amountNGN ?? amount).sentence
            : paystackInNaira
              ? `Card payments go through in naira: your card is charged ${
                  amountNGN != null ? `₦${Math.round(amountNGN).toLocaleString("en-NG")}` : "the naira equivalent"
                } at the rate locked on this order, and your bank converts it. Your bank may add a foreign transaction fee, and Paystack may add its card fee on the next screen. We do not add a house fee.`
              : "Paystack may add its card fee on the next screen. We do not add a house fee."}
        </p>
      ) : null}
    </div>
  );
}
