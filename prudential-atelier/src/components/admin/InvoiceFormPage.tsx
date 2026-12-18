"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Invoice } from "@prisma/client";
import { nanoid } from "nanoid";
import toast from "react-hot-toast";
import {
  calculateInvoiceTotals,
  formatInvoiceCurrency,
  syncLineItemAmounts,
} from "@/lib/invoice";
import { formatDepositLabel } from "@/lib/invoice-deposit";
import { roundToKobo } from "@/lib/money";
import { getPublicAppUrl } from "@/lib/app-url";
import type { InvoiceCurrency, InvoiceLineItem } from "@/types/invoice";
import {
  CalmChip,
  CalmPageHeader,
  calmBtnPrimary,
  calmBtnSecondary,
  calmBtnSmall,
  calmCard,
  calmInput,
  calmLabel,
} from "@/components/admin/calm/CalmKit";

type Mode = "create" | "edit";
type TermsPreset = "70_30" | "full" | "custom";

function buildPaymentTermsText(
  preset: Exclude<TermsPreset, "custom">,
  total: number,
  cur: InvoiceCurrency,
  depositPercent = 70,
): string {
  if (preset === "full") {
    return `PAYMENT TERMS\n\nOption B: Full Payment\nPay ${formatInvoiceCurrency(total, cur)} in full.`;
  }
  const deposit = roundToKobo(total * (depositPercent / 100));
  const balance = roundToKobo(total - deposit);
  return `PAYMENT TERMS\n\nOption A: ${depositPercent}% Deposit\nPay ${formatInvoiceCurrency(deposit, cur)} now to begin production.\nRemaining ${formatInvoiceCurrency(balance, cur)} due before delivery.\n\nOption B: Full Payment\nPay ${formatInvoiceCurrency(total, cur)} in full.`;
}

function asCurrency(c: string): InvoiceCurrency {
  if (c === "USD" || c === "GBP" || c === "EUR") return c;
  return "NGN";
}

export function InvoiceFormPage({
  mode,
  invoiceId,
  consultationId: initialConsultationId,
}: {
  mode: Mode;
  invoiceId?: string;
  consultationId?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(mode === "edit");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [publicToken, setPublicToken] = useState("");
  const [status, setStatus] = useState<string>("DRAFT");
  const [bespokeRequestId, setBespokeRequestId] = useState<string | null>(null);
  const [consultationId, setConsultationId] = useState<string | null>(initialConsultationId ?? null);
  const [bespokeLabel, setBespokeLabel] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientAddress, setClientAddress] = useState("");
  const [clientCity, setClientCity] = useState("");
  const [clientCountry, setClientCountry] = useState("Nigeria");
  const [clientInstagram, setClientInstagram] = useState("");
  const [currency, setCurrency] = useState<InvoiceCurrency>("NGN");
  const [dueDate, setDueDate] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [termsPreset, setTermsPreset] = useState<TermsPreset>("70_30");
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([
    { id: nanoid(), description: "", quantity: 1, unitPrice: 0, amount: 0 },
  ]);
  const [discountOn, setDiscountOn] = useState(false);
  const [discountType, setDiscountType] = useState<"PERCENTAGE" | "FIXED">("PERCENTAGE");
  const [discountValue, setDiscountValue] = useState(0);
  const [vatOn, setVatOn] = useState(false);
  const [vatPercent, setVatPercent] = useState(0);
  const [depositPct, setDepositPct] = useState(70);
  const [cmsDepositPct, setCmsDepositPct] = useState(70);
  const [clientNote, setClientNote] = useState("");
  const [notes, setNotes] = useState("");
  const [showVat, setShowVat] = useState(false);
  const [showRc, setShowRc] = useState(false);
  const [bespokeHits, setBespokeHits] = useState<{ id: string; requestNumber: string; name: string; occasion: string }[]>([]);

  const cur = currency;

  const totals = useMemo(() => {
    const synced = syncLineItemAmounts(lineItems);
    return calculateInvoiceTotals({
      lineItems: synced,
      discountType: discountOn ? discountType : undefined,
      discountValue: discountOn ? discountValue : 0,
      vatEnabled: vatOn,
      vatPercent: vatOn ? vatPercent : 0,
      depositPercent: depositPct,
      depositPaid: 0,
    });
  }, [lineItems, discountOn, discountType, discountValue, vatOn, vatPercent, depositPct]);

  useEffect(() => {
    if (termsPreset === "custom") return;
    setPaymentTerms(buildPaymentTermsText(termsPreset, totals.total, cur, termsPreset === "full" ? 100 : depositPct));
  }, [termsPreset, totals.total, cur, depositPct]);

  useEffect(() => {
    if (!initialConsultationId || mode !== "create") return;
    void (async () => {
      const res = await fetch(`/api/admin/consultations/${initialConsultationId}`);
      if (!res.ok) return;
      const j = (await res.json()) as {
        booking: {
          id: string;
          bookingNumber: string;
          clientName: string;
          clientEmail: string;
          clientPhone: string;
          clientCountry: string;
          occasion: string;
          feeNGN: number;
        };
      };
      const b = j.booking;
      setConsultationId(b.id);
      setClientName(b.clientName);
      setClientEmail(b.clientEmail);
      setClientPhone(b.clientPhone);
      setClientCountry(b.clientCountry);
      setLineItems([
        {
          id: nanoid(),
          description: `Consultation fee — ${b.occasion}`,
          quantity: 1,
          unitPrice: b.feeNGN,
          amount: b.feeNGN,
        },
        {
          id: nanoid(),
          description: `Atelier commission — ${b.occasion}`,
          quantity: 1,
          unitPrice: 0,
          amount: 0,
        },
      ]);
    })();
  }, [initialConsultationId, mode]);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/admin/settings");
      if (!res.ok) return;
      const j = (await res.json()) as { settings: Record<string, { key: string; value: string }[]> };
      const inv = j.settings.INVOICE ?? [];
      const payments = j.settings.PAYMENTS ?? [];
      const pick = (rows: { key: string; value: string }[], k: string) =>
        rows.find((r) => r.key === k)?.value ?? "";
      setPaymentTerms(pick(inv, "invoice_deposit_terms"));
      setVatPercent(Number(pick(inv, "invoice_default_vat")) || 0);
      const cmsPct = Number(pick(payments, "bespoke_deposit_percent"));
      const pct = Number.isFinite(cmsPct) && cmsPct > 0 && cmsPct <= 100 ? cmsPct : 70;
      setCmsDepositPct(pct);
      if (mode === "create") setDepositPct(pct);
      const days = Number(pick(inv, "invoice_default_due_days")) || 7;
      const d = new Date();
      d.setDate(d.getDate() + days);
      if (mode === "create") setDueDate(d.toISOString().slice(0, 10));
      const validityDays = Number(pick(inv, "invoice_default_validity_days")) || 14;
      const v = new Date();
      v.setDate(v.getDate() + validityDays);
      if (mode === "create") setExpiresAt(v.toISOString().slice(0, 10));
    })();
  }, [mode]);

  const loadInvoice = useCallback(async () => {
    if (!invoiceId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/invoices/${invoiceId}`);
      if (!res.ok) throw new Error("fail");
      const inv = (await res.json()) as Invoice;
      setInvoiceNumber(inv.invoiceNumber);
      setPublicToken(inv.publicToken);
      setStatus(inv.status);
      setBespokeRequestId(inv.bespokeRequestId);
      setClientName(inv.clientName);
      setClientEmail(inv.clientEmail);
      setClientPhone(inv.clientPhone ?? "");
      setClientAddress(inv.clientAddress ?? "");
      setClientCity(inv.clientCity ?? "");
      setClientCountry(inv.clientCountry);
      setClientInstagram(inv.clientInstagram ?? "");
      setCurrency(asCurrency(inv.currency));
      setDueDate(
        inv.dueDate
          ? (() => {
              const d = new Date(inv.dueDate as Date | string);
              return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
            })()
          : "",
      );
      setExpiresAt(
        inv.expiresAt
          ? (() => {
              const d = new Date(inv.expiresAt as Date | string);
              return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
            })()
          : "",
      );
      setPaymentTerms(inv.paymentTerms ?? "");
      setTermsPreset("custom");
      const items = Array.isArray(inv.lineItems)
        ? (inv.lineItems as unknown as InvoiceLineItem[])
        : [{ id: nanoid(), description: "", quantity: 1, unitPrice: 0, amount: 0 }];
      setLineItems(items.length ? items : [{ id: nanoid(), description: "", quantity: 1, unitPrice: 0, amount: 0 }]);
      setDiscountOn(inv.discountAmount > 0);
      setDiscountType((inv.discountType as "PERCENTAGE" | "FIXED") || "PERCENTAGE");
      setDiscountValue(inv.discountValue);
      setVatOn(inv.vatEnabled);
      setVatPercent(inv.vatPercent);
      setDepositPct(
        typeof inv.depositPercent === "number"
          ? inv.depositPercent
          : inv.total > 0
            ? Math.round((inv.depositRequired / inv.total) * 100)
            : 0,
      );
      setClientNote(inv.clientNote ?? "");
      setNotes(inv.notes ?? "");
      setShowVat(inv.showVat);
      setShowRc(inv.showRcNumber);
    } catch {
      toast.error("Could not load invoice");
    } finally {
      setLoading(false);
    }
  }, [invoiceId]);

  useEffect(() => {
    if (mode === "edit") void loadInvoice();
  }, [mode, loadInvoice]);

  const searchBespoke = async (q: string) => {
    if (q.length < 2) {
      setBespokeHits([]);
      return;
    }
    const res = await fetch(`/api/admin/bespoke?search=${encodeURIComponent(q)}`);
    if (!res.ok) return;
    const j = (await res.json()) as {
      items: { id: string; requestNumber: string; name: string; occasion: string }[];
    };
    setBespokeHits(j.items.slice(0, 8));
  };

  const selectBespoke = async (id: string) => {
    const res = await fetch(`/api/admin/bespoke/${id}`);
    if (!res.ok) {
      toast.error("Could not load atelier request");
      return;
    }
    const bespoke = (await res.json()) as {
      id: string;
      requestNumber: string;
      name: string;
      email: string;
      phone: string;
      country: string | null;
      occasion: string;
    };
    setBespokeRequestId(bespoke.id);
    setBespokeLabel(`${bespoke.requestNumber} · ${bespoke.name}`);
    setClientName(bespoke.name);
    setClientEmail(bespoke.email);
    setClientPhone(bespoke.phone);
    setClientCountry(bespoke.country ?? "Nigeria");
    setBespokeHits([]);
  };

  const save = async (sendNow: boolean): Promise<boolean> => {
    const synced = syncLineItemAmounts(lineItems).filter((l) => l.description.trim().length > 0);
    if (!synced.length) {
      toast.error("Add at least one line item with a description");
      return false;
    }
    if (!clientName.trim() || !clientEmail.trim()) {
      toast.error("Client name and email are required");
      return false;
    }
    const body = {
      bespokeRequestId,
      consultationId,
      clientName: clientName.trim(),
      clientEmail: clientEmail.trim(),
      clientPhone: clientPhone || null,
      clientAddress: clientAddress || null,
      clientCity: clientCity || null,
      clientCountry,
      clientInstagram: clientInstagram || null,
      currency,
      lineItems: synced.map((l) => ({
        id: l.id,
        description: l.description,
        details: l.details,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
      })),
      discountType: discountOn ? discountType : null,
      discountValue: discountOn ? discountValue : 0,
      vatEnabled: vatOn,
      vatPercent: vatOn ? vatPercent : 0,
      paymentTerms: paymentTerms || null,
      dueDate: dueDate ? new Date(dueDate).toISOString() : null,
      expiresAt: expiresAt || null,
      clientNote: clientNote || null,
      notes: notes || null,
      showVat,
      showRcNumber: showRc,
      depositPercent: depositPct,
    };

    try {
      if (mode === "create") {
        const res = await fetch("/api/admin/invoices", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error("create failed");
        const created = (await res.json()) as { id: string };
        toast.success("Invoice created");
        if (sendNow) {
          await fetch(`/api/admin/invoices/${created.id}/send`, { method: "POST" });
          toast.success("Sent to client");
        }
        router.push(`/admin/invoices/${created.id}/edit`);
        return true;
      }
      const res = await fetch(`/api/admin/invoices/${invoiceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("patch failed");
      toast.success("Saved");
      if (sendNow) {
        await fetch(`/api/admin/invoices/${invoiceId}/send`, { method: "POST" });
        toast.success("Sent to client");
      }
      void loadInvoice();
      return true;
    } catch {
      toast.error("Save failed");
      return false;
    }
  };

  if (loading) {
    return <p className="font-sans text-sm text-text-mid">Loading…</p>;
  }

  const base = getPublicAppUrl().replace(/\/+$/, "");

  return (
    <div className="space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/invoices", label: "Invoices" }}
        title={mode === "create" ? "New invoice" : `Edit invoice ${invoiceNumber}`}
        sub="Start from an atelier request, or write one from scratch. Totals update as you type."
        tags={mode === "edit" && status ? <CalmChip tone="neutral">{String(status).replace(/_/g, " ").toLowerCase()}</CalmChip> : undefined}
        actions={
          mode === "edit" && publicToken ? (
            <>
              <a href={`${base}/invoice/${publicToken}`} target="_blank" rel="noreferrer" className={calmBtnSecondary}>
                Preview
              </a>
              <button
                type="button"
                className={calmBtnSecondary}
                onClick={() => window.open(`/api/admin/invoices/${invoiceId}/pdf`, "_blank")}
              >
                Download PDF
              </button>
              <button
                type="button"
                className={calmBtnPrimary}
                onClick={async () => {
                  const ok = await save(false);
                  if (!ok) return;
                  const res = await fetch(`/api/admin/invoices/${invoiceId}/send`, { method: "POST" });
                  if (!res.ok) toast.error("Send failed");
                  else toast.success("Sent to client");
                }}
              >
                Send to client
              </button>
            </>
          ) : undefined
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <section className={`${calmCard} p-5 sm:p-6`}>
            <h2 className={calmLabel}>Link to an atelier request (optional)</h2>
            <input
              className={`${calmInput} mt-3`}
              placeholder="Search #BQ-… or client name"
              onChange={(e) => void searchBespoke(e.target.value)}
            />
            {bespokeHits.length > 0 ? (
              <ul className="mt-2 overflow-hidden rounded-xl border border-sand bg-bg-card">
                {bespokeHits.map((h) => (
                  <li key={h.id}>
                    <button
                      type="button"
                      className="w-full px-3 py-2.5 text-left font-sans text-sm hover:bg-bg-page"
                      onClick={() => void selectBespoke(h.id)}
                    >
                      {h.requestNumber} · {h.name} · {h.occasion}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {bespokeLabel ? <p className="mt-2 calm-tag">Linked: {bespokeLabel}</p> : null}
            <button
              type="button"
              className={`${calmBtnSmall} mt-2`}
              onClick={() => {
                setBespokeRequestId(null);
                setBespokeLabel("");
              }}
            >
              Clear atelier link
            </button>
          </section>

          <section className={`${calmCard} p-5 sm:p-6`}>
            <h2 className={calmLabel}>Client</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block font-sans text-xs">
                Full name
                <input className={`${calmInput} mt-1`} value={clientName} onChange={(e) => setClientName(e.target.value)} />
              </label>
              <label className="block font-sans text-xs">
                Email
                <input className={`${calmInput} mt-1`} value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} />
              </label>
              <label className="block font-sans text-xs">
                Phone
                <input className={`${calmInput} mt-1`} value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} />
              </label>
              <label className="block font-sans text-xs">
                City
                <input className={`${calmInput} mt-1`} value={clientCity} onChange={(e) => setClientCity(e.target.value)} />
              </label>
              <label className="block font-sans text-xs sm:col-span-2">
                Address
                <input className={`${calmInput} mt-1`} value={clientAddress} onChange={(e) => setClientAddress(e.target.value)} />
              </label>
              <label className="block font-sans text-xs">
                Country
                <input className={`${calmInput} mt-1`} value={clientCountry} onChange={(e) => setClientCountry(e.target.value)} />
              </label>
              <label className="block font-sans text-xs">
                Instagram
                <input className={`${calmInput} mt-1`} value={clientInstagram} onChange={(e) => setClientInstagram(e.target.value)} />
              </label>
            </div>
          </section>

          <section className={`${calmCard} p-5 sm:p-6`}>
            <h2 className={calmLabel}>Invoice details</h2>
            <div className="mt-4 flex flex-wrap gap-3">
              {(["NGN", "USD", "GBP", "EUR"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCurrency(c)}
                  aria-pressed={currency === c}
                  className={`calm-catalogue-filter inline-flex min-h-[40px] items-center rounded-full border px-4 font-sans text-sm ${currency === c ? "border-choc bg-choc text-cream" : "border-sand bg-bg-card text-ink hover:border-nut"}`}
                >
                  {c}
                </button>
              ))}
            </div>
            <label className="mt-4 block font-sans text-xs">
              Due date
              <input type="date" className={`${calmInput} mt-1 max-w-[220px]`} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </label>
            <label className="mt-4 block font-sans text-xs">
              Valid until
              <input type="date" className={`${calmInput} mt-1 max-w-[220px]`} value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
            </label>
            <div className="mt-4 space-y-2">
              <p className="font-sans text-xs font-medium text-text-mid">Payment terms</p>
              {(
                [
                  { id: "70_30" as const, label: `Deposit / balance split (${depositPct}% now)` },
                  { id: "full" as const, label: "Full payment required" },
                  { id: "custom" as const, label: "Custom (free text)" },
                ] as const
              ).map((option) => (
                <label key={option.id} className="flex cursor-pointer items-center gap-2 font-sans text-sm text-ink">
                  <input
                    type="radio"
                    name="terms-preset"
                    checked={termsPreset === option.id}
                    onChange={() => {
                      setTermsPreset(option.id);
                      if (option.id === "70_30") setDepositPct(cmsDepositPct);
                      if (option.id === "full") setDepositPct(100);
                    }}
                  />
                  {option.label}
                </label>
              ))}
            </div>
            {termsPreset === "custom" ? (
              <label className="mt-4 block font-sans text-xs">
                Custom payment terms
                <textarea
                  className={`${calmInput} mt-1 min-h-[80px]`}
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                />
              </label>
            ) : (
              <pre className="mt-4 whitespace-pre-wrap rounded-xl border border-sand bg-ivory p-3 font-sans text-xs text-text-mid">
                {paymentTerms}
              </pre>
            )}
          </section>

          <section className={`${calmCard} p-5 sm:p-6`}>
            <h2 className={calmLabel}>Line items</h2>
            <div className="mt-4 space-y-3">
              {lineItems.map((li) => (
                <div key={li.id} className="calm-catalogue-row grid gap-2 rounded-2xl border border-sand bg-bg-card p-3 sm:grid-cols-12">
                  <input
                    className="sm:col-span-4 rounded-xl border border-sand bg-bg-card px-3 py-2 text-sm"
                    aria-label="Item"
                    placeholder="Item"
                    value={li.description}
                    onChange={(e) => {
                      const v = e.target.value;
                      setLineItems((prev) => prev.map((x) => (x.id === li.id ? { ...x, description: v } : x)));
                    }}
                  />
                  <input
                    className="sm:col-span-3 rounded-xl border border-sand bg-bg-card px-3 py-2 text-sm"
                    aria-label="Details"
                    placeholder="Details"
                    value={li.details ?? ""}
                    onChange={(e) => {
                      const v = e.target.value;
                      setLineItems((prev) => prev.map((x) => (x.id === li.id ? { ...x, details: v } : x)));
                    }}
                  />
                  <input
                    type="number"
                    className="sm:col-span-1 rounded-xl border border-sand bg-bg-card px-3 py-2 text-sm"
                    min={1}
                    value={li.quantity}
                    onChange={(e) => {
                      const q = Number(e.target.value);
                      setLineItems((prev) =>
                        prev.map((x) => (x.id === li.id ? { ...x, quantity: Number.isFinite(q) && q > 0 ? q : 1 } : x)),
                      );
                    }}
                  />
                  <input
                    type="number"
                    className="sm:col-span-2 rounded-xl border border-sand bg-bg-card px-3 py-2 text-sm"
                    min={0}
                    step="0.01"
                    value={li.unitPrice}
                    onChange={(e) => {
                      const p = Number(e.target.value);
                      setLineItems((prev) =>
                        prev.map((x) => (x.id === li.id ? { ...x, unitPrice: Number.isFinite(p) && p >= 0 ? p : 0 } : x)),
                      );
                    }}
                  />
                  <div className="sm:col-span-1 flex items-center font-sans text-sm font-medium">
                    {formatInvoiceCurrency(li.quantity * li.unitPrice, cur)}
                  </div>
                  <button
                    type="button"
                    className="sm:col-span-1 rounded-full text-xs text-wine hover:underline disabled:opacity-40"
                    disabled={lineItems.length <= 1}
                    onClick={() => setLineItems((prev) => prev.filter((x) => x.id !== li.id))}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              className={`${calmBtnSmall} mt-3`}
              onClick={() => setLineItems((prev) => [...prev, { id: nanoid(), description: "", quantity: 1, unitPrice: 0, amount: 0 }])}
            >
              Add a line
            </button>
            <div className="mt-4 flex flex-wrap gap-2">
              {["Gown design", "Fabric", "Beadwork", "Alterations", "Rush fee", "Fitting"].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className="calm-tag hover:border-nut"
                  onClick={() =>
                    setLineItems((prev) => [...prev, { id: nanoid(), description: chip, quantity: 1, unitPrice: 0, amount: 0 }])
                  }
                >
                  {chip}
                </button>
              ))}
            </div>
          </section>

          <section className={`${calmCard} space-y-4 p-5 sm:p-6`}>
            <h2 className={calmLabel}>Discount, VAT and deposit</h2>
            <label className="flex items-center gap-2 font-sans text-sm">
              <input type="checkbox" checked={discountOn} onChange={(e) => setDiscountOn(e.target.checked)} className="accent-olive" />
              Apply discount
            </label>
            {discountOn ? (
              <div className="flex flex-wrap gap-3">
                <label className="flex items-center gap-1 text-xs">
                  <input type="radio" checked={discountType === "PERCENTAGE"} onChange={() => setDiscountType("PERCENTAGE")} />
                  %
                </label>
                <label className="flex items-center gap-1 text-xs">
                  <input type="radio" checked={discountType === "FIXED"} onChange={() => setDiscountType("FIXED")} />
                  Fixed
                </label>
                <input
                  type="number"
                  className="rounded-xl border border-sand bg-bg-card px-3 py-2 text-sm"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(Number(e.target.value) || 0)}
                />
              </div>
            ) : null}
            <label className="flex items-center gap-2 font-sans text-sm">
              <input type="checkbox" checked={vatOn} onChange={(e) => setVatOn(e.target.checked)} className="accent-olive" />
              Apply VAT
            </label>
            {vatOn ? (
              <input
                type="number"
                className="rounded-xl border border-sand bg-bg-card px-3 py-2 text-sm"
                value={vatPercent}
                onChange={(e) => setVatPercent(Number(e.target.value) || 0)}
              />
            ) : null}
            <div>
              <p className="font-sans text-xs font-medium text-text-mid">Deposit %</p>
              <input
                type="number"
                className="mt-1 rounded-xl border border-sand bg-bg-card px-3 py-2 text-sm"
                min={0}
                max={100}
                value={depositPct}
                onChange={(e) => {
                  setDepositPct(Math.min(100, Math.max(0, Number(e.target.value) || 0)));
                  if (termsPreset === "full") setTermsPreset("70_30");
                }}
              />
              <p className="mt-1 font-sans text-xs text-olive">
                {formatDepositLabel(depositPct, formatInvoiceCurrency(totals.depositRequired, cur))}
                {mode === "create" ? ` · default ${cmsDepositPct}%` : ""}
              </p>
            </div>
            <label className="flex items-center gap-2 font-sans text-xs">
              <input type="checkbox" checked={showVat} onChange={(e) => setShowVat(e.target.checked)} className="accent-olive" />
              Show VAT on PDF
            </label>
            <label className="flex items-center gap-2 font-sans text-xs">
              <input type="checkbox" checked={showRc} onChange={(e) => setShowRc(e.target.checked)} className="accent-olive" />
              Show RC on PDF
            </label>
          </section>

          <section className={`${calmCard} p-5 sm:p-6`}>
            <h2 className={calmLabel}>Notes</h2>
            <label className="mt-3 block font-sans text-xs">
              Client note
              <textarea className={`${calmInput} mt-1 min-h-[72px]`} value={clientNote} onChange={(e) => setClientNote(e.target.value)} />
            </label>
            <label className="mt-3 block font-sans text-xs">
              Internal notes
              <textarea className={`${calmInput} mt-1 min-h-[72px]`} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
          </section>

        </div>

        <aside className="h-fit space-y-4 lg:sticky lg:top-24">
          <section className={`${calmCard} p-5`}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-display text-[22px] font-semibold text-ink">Total</h2>
              <span className="font-sans text-xs text-text-light">{invoiceNumber || "New"} · {currency}</span>
            </div>
            {clientName ? (
              <p className="mt-2 font-sans text-sm text-ink">
                {clientName}
                {clientEmail ? <span className="block text-xs text-text-light">{clientEmail}</span> : null}
              </p>
            ) : null}
            <dl className="mt-4 space-y-2 border-t border-sand pt-3 font-sans text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-text-mid">Subtotal</dt>
                <dd className="tabular-nums text-ink">{formatInvoiceCurrency(totals.subtotal, cur)}</dd>
              </div>
              {totals.discountAmount > 0 ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-text-mid">Discount</dt>
                  <dd className="tabular-nums text-ink">−{formatInvoiceCurrency(totals.discountAmount, cur)}</dd>
                </div>
              ) : null}
              {vatOn && totals.vatAmount > 0 ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-text-mid">VAT</dt>
                  <dd className="tabular-nums text-ink">{formatInvoiceCurrency(totals.vatAmount, cur)}</dd>
                </div>
              ) : null}
              <div className="flex items-baseline justify-between gap-3 border-t border-sand pt-3">
                <dt className="font-semibold text-ink">Total</dt>
                <dd className="font-display text-[26px] font-semibold leading-none tabular-nums text-ink">
                  {formatInvoiceCurrency(totals.total, cur)}
                </dd>
              </div>
              {depositPct > 0 ? (
                <>
                  <div className="flex justify-between gap-3">
                    <dt className="text-text-mid">Deposit</dt>
                    <dd className="text-right text-ink">
                      {formatDepositLabel(depositPct, formatInvoiceCurrency(totals.depositRequired, cur))}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-text-mid">Balance due</dt>
                    <dd className="tabular-nums text-ink">{formatInvoiceCurrency(totals.balanceDue, cur)}</dd>
                  </div>
                </>
              ) : null}
            </dl>
            <p className="mt-3 font-sans text-xs text-text-light">
              Due {dueDate || "—"} · valid until {expiresAt || "—"} · {status}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button type="button" className={calmBtnPrimary} onClick={() => void save(true)}>
                Save and send
              </button>
              <button type="button" className={calmBtnSecondary} onClick={() => void save(false)}>
                Save draft
              </button>
            </div>
            <p className="mt-4 rounded-xl bg-ivory px-3 py-2.5 font-sans text-xs text-text-mid">
              The invoice link shows her how to pay and what is still due.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
