"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Clock3 } from "lucide-react";
import type { PublicBankAccount } from "@/lib/payments/bank-account";
import { BankTransferDetails } from "@/components/payment/BankTransferDetails";
import { ConsultationPrepNotes } from "@/components/consultation/ConsultationPrepNotes";
import type { PublicConsultationDto } from "@/lib/public-pii-dtos";

export function PaymentPendingClient() {
  const searchParams = useSearchParams();
  const reference = searchParams.get("reference") ?? "";
  const type = searchParams.get("type") ?? "order";
  const orderId = searchParams.get("orderId");
  // Paid on a gateway page (no receipt to check, no account of ours to pay into).
  const online = searchParams.get("via") === "online";
  const line = type === "order" ? "RTW" : "ATELIER";
  const [bank, setBank] = useState<PublicBankAccount | null>(null);
  const [consultation, setConsultation] = useState<PublicConsultationDto | null>(null);

  useEffect(() => {
    if (online || type !== "consultation" || !reference) return;
    void fetch(`/api/account/consultations/${encodeURIComponent(reference)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { booking?: PublicConsultationDto } | null) => setConsultation(data?.booking ?? null))
      .catch(() => undefined);
  }, [online, type, reference]);

  useEffect(() => {
    if (online) return;
    void fetch(`/api/payments/public-config?line=${line}`)
      .then((r) => r.json())
      .then((data: { accounts?: Partial<Record<string, PublicBankAccount>>; bank?: PublicBankAccount }) => {
        const match = data.accounts?.NGN ?? data.bank ?? null;
        if (match) setBank(match);
      })
      .catch(() => undefined);
  }, [line, online]);

  return (
    <div className={`mx-auto ${type === "consultation" ? "max-w-xl" : "max-w-lg"} px-4 py-20`}>
      <div className="text-center">
        <Clock3 className="mx-auto h-14 w-14 text-[var(--gold)]" strokeWidth={1.25} />
        <h1 className="mt-6 font-display text-3xl text-[var(--chocolate)]">
          {online
            ? "We are confirming your payment"
            : type === "consultation"
              ? "Thank you — we have your receipt"
              : "Payment pending"}
        </h1>
        <p className="mt-3 font-body text-base leading-7 text-[var(--text-mid)]">
          {online
            ? "If you have paid, there is nothing more to do: we will email you as soon as it is confirmed, usually within a few minutes. Please do not pay again."
            : `We received your bank transfer details${reference ? ` for ${reference}` : ""}. Confirmation usually takes 2–4 hours on business days.`}
        </p>
        {online && reference ? (
          <p className="mt-3 font-body text-sm text-[var(--text-light)]">Payment reference: {reference}</p>
        ) : null}
      </div>

      {bank ? (
        <div className="mt-8 glass-opaque p-5">
          <p className="text-[11px] uppercase tracking-wide text-[var(--text-light)]">Bank details</p>
          <div className="mt-2">
            <BankTransferDetails bank={bank} paymentReference={reference || null} />
          </div>
        </div>
      ) : null}

      {/* Only once her booking is known: a virtual consultation must never get the physical letter. */}
      {type === "consultation" && consultation ? (
        <ConsultationPrepNotes
          isVirtual={consultation.isVirtual}
          durationMinutes={consultation.durationMinutes}
          receiptOnly
        />
      ) : null}

      {!online && type === "bespoke" && orderId ? (
        <p className="mt-6 text-center">
          <Link
            href={`/account/orders/bespoke/${orderId}/pay`}
            className="font-body text-sm text-[var(--choc)] underline"
          >
            Return to payment page to upload receipt
          </Link>
        </p>
      ) : null}

      <div className="mt-8 text-center">
        {type === "consultation" ? (
          <Link href="/account/consultations" className="font-body text-sm text-[var(--choc)] underline">
            View my consultations
          </Link>
        ) : (
          <Link href="/account/orders" className="font-body text-sm text-[var(--choc)] underline">
            View my orders
          </Link>
        )}
      </div>
    </div>
  );
}
