"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Invoice } from "@prisma/client";
import toast from "react-hot-toast";
import { formatInvoiceCurrency, parseInvoiceLineItems, parseInvoicePaymentHistory } from "@/lib/invoice";
import { getPublicAppUrl } from "@/lib/app-url";
import type { InvoiceCurrency } from "@/types/invoice";
import {
  CalmChip,
  CalmPageHeader,
  calmBtnPrimary,
  calmBtnSecondary,
  calmCard,
  calmLabel,
  type CalmTone,
} from "@/components/admin/calm/CalmKit";

const STATUS_TONE: Record<string, CalmTone> = {
  DRAFT: "neutral",
  SENT: "needs",
  VIEWED: "needs",
  PARTIALLY_PAID: "needs",
  PAID: "done",
  OVERDUE: "wine",
  CANCELLED: "neutral",
};

function statusLabel(s: string): string {
  if (s === "PARTIALLY_PAID") return "Part paid";
  const t = s.replace(/_/g, " ").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function day(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

function asCurrency(c: string): InvoiceCurrency {
  if (c === "USD" || c === "GBP" || c === "EUR") return c;
  return "NGN";
}

export type InvoiceDetailInitial = Invoice & {
  bespokeRequest: { id: string; requestNumber: string; occasion: string; status: string } | null;
  bespokeOrder: { id: string; orderRef: string } | null;
};

export function InvoiceDetailAdmin({ initial }: { initial: InvoiceDetailInitial }) {
  const router = useRouter();
  const [inv, setInv] = useState(initial);
  const cur = asCurrency(inv.currency);
  const base = getPublicAppUrl().replace(/\/+$/, "");
  const history = parseInvoicePaymentHistory(inv.paymentHistory);

  const send = async () => {
    const res = await fetch(`/api/admin/invoices/${inv.id}/send`, { method: "POST" });
    if (!res.ok) return toast.error("Send failed");
    toast.success("Sent");
    router.refresh();
  };

  const markPaid = async () => {
    const amount = Number(prompt("Amount received?", String(inv.balanceDue)));
    if (!Number.isFinite(amount) || amount <= 0) return;
    const method = prompt("Method (e.g. Bank Transfer)", "Bank Transfer") ?? "Bank Transfer";
    const reference = prompt("Reference (optional)") ?? undefined;
    const full = confirm("Mark as fully paid? (Cancel = partial payment)");
    const res = await fetch(`/api/admin/invoices/${inv.id}/mark-paid`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount, method, reference, fullPayment: full }),
    });
    if (!res.ok) return toast.error("Update failed");
    const updated = (await res.json()) as InvoiceDetailInitial;
    setInv((prev) => ({ ...updated, bespokeOrder: updated.bespokeOrder ?? prev.bespokeOrder }));
    toast.success("Payment recorded");
  };

  const cancelInv = async () => {
    if (!confirm("Cancel this invoice?")) return;
    const res = await fetch(`/api/admin/invoices/${inv.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "CANCELLED" }),
    });
    if (!res.ok) return toast.error("Could not cancel");
    const updated = (await res.json()) as InvoiceDetailInitial;
    setInv((prev) => ({ ...updated, bespokeOrder: updated.bespokeOrder ?? prev.bespokeOrder }));
  };

  const lines = parseInvoiceLineItems(inv.lineItems);
  const paid = Math.max(0, inv.total - inv.balanceDue);
  const paidPct = inv.total > 0 ? Math.min(100, Math.round((paid / inv.total) * 100)) : 0;
  const address = [inv.clientAddress, inv.clientCity, inv.clientCountry].filter(Boolean).join(", ");

  return (
    <div className="space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/invoices", label: "Invoices" }}
        title={`Invoice ${inv.invoiceNumber}`}
        sub={
          <>
            {inv.clientName}
            {inv.bespokeRequest?.occasion ? ` · ${inv.bespokeRequest.occasion}` : ""}
          </>
        }
        tags={<CalmChip tone={STATUS_TONE[inv.status] ?? "neutral"}>{statusLabel(inv.status)}</CalmChip>}
        actions={
          <>
            {inv.status === "DRAFT" || inv.status === "SENT" || inv.status === "VIEWED" ? (
              <button
                type="button"
                className="inline-flex min-h-[40px] items-center rounded-full px-3 font-sans text-sm text-wine hover:underline"
                onClick={() => void cancelInv()}
              >
                Cancel invoice
              </button>
            ) : null}
            <Link href={`/admin/invoices/${inv.id}/edit`} className={calmBtnSecondary}>
              Edit
            </Link>
            <a href={`${base}/invoice/${inv.publicToken}`} target="_blank" rel="noreferrer" className={calmBtnSecondary}>
              Public link
            </a>
            <a className={calmBtnSecondary} href={`/api/admin/invoices/${inv.id}/pdf`} target="_blank" rel="noreferrer">
              PDF
            </a>
            <button type="button" className={calmBtnSecondary} onClick={() => void send()}>
              Send
            </button>
            {inv.status !== "PAID" && inv.status !== "CANCELLED" ? (
              <button type="button" className={calmBtnPrimary} onClick={() => void markPaid()}>
                Record payment
              </button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className={`${calmCard} calm-catalogue-paper min-w-0 p-6 font-sans text-sm sm:p-10`}>
          <div className="flex flex-wrap items-start justify-between gap-6">
            <p className="font-display text-[28px] font-semibold leading-tight text-ink">Prudential Atelier</p>
            <div className="text-right">
              <p className={calmLabel}>Invoice</p>
              <p className="mt-1 text-lg font-semibold text-ink">{inv.invoiceNumber}</p>
              <p className="text-13px text-text-mid">{day(inv.createdAt)}</p>
            </div>
          </div>

          <div className="mt-8 grid gap-6 sm:grid-cols-2">
            <div>
              <p className="text-13px text-text-mid">For</p>
              <p className="mt-1 text-ink">{inv.clientName}</p>
              <p className="text-ink">{inv.clientEmail}</p>
              {inv.clientPhone ? <p className="text-ink">{inv.clientPhone}</p> : null}
              {address ? <p className="text-ink">{address}</p> : null}
            </div>
            <div>
              <p className="text-13px text-text-mid">Pay by</p>
              <p className="mt-1 text-ink">{day(inv.dueDate) ?? "No date set"}</p>
              {inv.paymentTerms ? <p className="mt-1 whitespace-pre-line text-text-mid">{inv.paymentTerms}</p> : null}
            </div>
          </div>

          {lines.length > 0 ? (
            <div className="mt-8 overflow-x-auto">
              <table className="w-full min-w-[480px] text-left">
                <thead>
                  <tr className="border-b border-sand text-13px text-text-mid">
                    <th className="py-2 pr-3 font-normal">Item</th>
                    <th className="py-2 pr-3 font-normal">Qty</th>
                    <th className="py-2 pr-3 text-right font-normal">Price</th>
                    <th className="py-2 text-right font-normal">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => (
                    <tr key={l.id} className="border-b border-sand/60">
                      <td className="py-3 pr-3 text-ink">
                        {l.description}
                        {l.details ? <span className="block text-xs text-text-light">{l.details}</span> : null}
                      </td>
                      <td className="py-3 pr-3 tabular-nums text-ink">{l.quantity}</td>
                      <td className="py-3 pr-3 text-right tabular-nums text-ink">{formatInvoiceCurrency(l.unitPrice, cur)}</td>
                      <td className="py-3 text-right tabular-nums text-ink">{formatInvoiceCurrency(l.amount, cur)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          <dl className="ml-auto mt-8 max-w-sm space-y-2">
            <div className="flex justify-between gap-4">
              <dt className="text-text-mid">Subtotal</dt>
              <dd className="tabular-nums text-ink">{formatInvoiceCurrency(inv.subtotal, cur)}</dd>
            </div>
            {inv.discountAmount ? (
              <div className="flex justify-between gap-4">
                <dt className="text-text-mid">Discount</dt>
                <dd className="tabular-nums text-ink">−{formatInvoiceCurrency(inv.discountAmount, cur)}</dd>
              </div>
            ) : null}
            {inv.vatEnabled && inv.vatAmount ? (
              <div className="flex justify-between gap-4">
                <dt className="text-text-mid">VAT ({inv.vatPercent}%)</dt>
                <dd className="tabular-nums text-ink">{formatInvoiceCurrency(inv.vatAmount, cur)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-4 border-t border-sand pt-3">
              <dt className="font-semibold text-ink">Total</dt>
              <dd className="font-display text-[24px] font-semibold leading-none tabular-nums text-ink">
                {formatInvoiceCurrency(inv.total, cur)}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-text-mid">Paid</dt>
              <dd className="tabular-nums text-ink">{formatInvoiceCurrency(paid, cur)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="font-semibold text-ink">Balance due</dt>
              <dd className={`font-semibold tabular-nums ${inv.balanceDue > 0 ? "text-wine" : "text-success"}`}>
                {formatInvoiceCurrency(inv.balanceDue, cur)}
              </dd>
            </div>
          </dl>

          {inv.clientNote || inv.notes ? (
            <div className="mt-10 space-y-2 border-t border-sand/70 pt-5 text-13px text-text-mid">
              {inv.clientNote ? <p className="whitespace-pre-line">{inv.clientNote}</p> : null}
              {inv.notes ? (
                <p className="whitespace-pre-line">
                  <span className="font-medium text-ink">Team note: </span>
                  {inv.notes}
                </p>
              ) : null}
            </div>
          ) : null}
        </article>

        <aside className="space-y-4">
          <section className={`${calmCard} p-5`}>
            <h2 className="font-display text-[22px] font-semibold text-ink">Paid so far</h2>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-sand/40" aria-hidden>
              <div className="calm-progress h-full rounded-full bg-[#2f5e3d]" style={{ width: `${paidPct}%` }} />
            </div>
            <div className="mt-3 flex justify-between gap-3 font-sans text-sm">
              <span className="text-ink">{formatInvoiceCurrency(paid, cur)} paid</span>
              <span className={inv.balanceDue > 0 ? "text-wine" : "text-text-mid"}>
                {formatInvoiceCurrency(inv.balanceDue, cur)} due
              </span>
            </div>
          </section>

          <section className={`${calmCard} p-5`}>
            <h2 className="font-display text-[22px] font-semibold text-ink">Payments</h2>
            <ol className="mt-3 space-y-3 font-sans text-sm">
              {history.length === 0 ? <li className="text-text-mid">No payments recorded.</li> : null}
              {history.map((h, i) => (
                <li key={`${h.recordedAt}-${i}`} className="flex gap-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-success" aria-hidden />
                  <div>
                    <p className="text-ink">
                      {formatInvoiceCurrency(h.amount, cur)} by {h.method}
                      {h.reference ? ` (${h.reference})` : ""}
                    </p>
                    <p className="text-xs text-text-light">{new Date(h.recordedAt).toLocaleString("en-GB")}</p>
                  </div>
                </li>
              ))}
              {inv.sentAt ? (
                <li className="flex gap-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gold" aria-hidden />
                  <div>
                    <p className="text-ink">Invoice sent</p>
                    <p className="text-xs text-text-light">{day(inv.sentAt)}</p>
                  </div>
                </li>
              ) : null}
            </ol>
          </section>

          {inv.bespokeRequest ? (
            <section className={`${calmCard} p-5`}>
              <h2 className={calmLabel}>Order</h2>
              {inv.bespokeOrder ? (
                <Link className="mt-2 inline-block font-sans text-sm text-nut hover:underline" href={`/admin/bespoke/${inv.bespokeOrder.id}`}>
                  {inv.bespokeOrder.orderRef} · {inv.bespokeRequest.occasion}
                </Link>
              ) : (
                <Link
                  className="mt-2 inline-block font-sans text-sm text-nut hover:underline"
                  href={`/admin/bespoke/intake/${inv.bespokeRequest.id}`}
                >
                  {inv.bespokeRequest.requestNumber} · {inv.bespokeRequest.occasion}
                </Link>
              )}
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
