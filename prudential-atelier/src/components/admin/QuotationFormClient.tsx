"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import toast from "react-hot-toast";
import { InvoicesQuotationsNav } from "@/components/admin/InvoicesQuotationsNav";
import { formatInvoiceCurrency } from "@/lib/invoice";
import { formatDepositLabel, depositAmountFromPercent, clampDepositPercent } from "@/lib/invoice-deposit";
import { adminReceiptSrc } from "@/lib/media/admin-receipt-src";
import type { InvoiceCurrency } from "@/types/invoice";
import {
  CalmPageHeader,
  calmBtnPrimary,
  calmBtnSecondary,
  calmBtnSmall,
  calmCard,
  calmInput,
  calmLabel,
} from "@/components/admin/calm/CalmKit";

type LineItem = {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
};

type LinkedConsultation = {
  id: string;
  bookingNumber: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  occasion: string;
  sessionNotes: string | null;
  description: string;
  moodboardImages: string[];
  completedAt: string | null;
  sessionType: string;
  /** From her enquiry: when she needs the dress. */
  neededBy?: string | null;
};

const SUGGESTED_LINE_ITEMS = [
  "Design & Construction",
  "Fabric & Materials",
  "Beading & Embellishment",
];

type ChangeRequest = { id: string; message: string; createdAt: string; quotation: { quoteRef: string } };

/** The draft being edited: a revision answering her change request, or an unsent draft. */
type EditingQuote = { id: string; quoteRef: string; version: number; changeRequests: ChangeRequest[] };

function dateInput(v: string | null | undefined): string {
  return v ? v.slice(0, 10) : "";
}

function calcLineTotal(qty: number, price: number) {
  return Math.round(qty * price * 100) / 100;
}

function applyConsultationToForm(
  c: LinkedConsultation,
  setters: {
    setClientName: (v: string) => void;
    setClientEmail: (v: string) => void;
    setClientPhone: (v: string) => void;
    setNotes: (v: string) => void;
    setLineItems: (v: LineItem[]) => void;
    setLinkedConsultation: (v: LinkedConsultation) => void;
    setConsultationId: (v: string) => void;
    setExpectedDeliveryDate: (v: string) => void;
  },
) {
  // BC3: start from the date she asked for; the house changes it if it cannot be met.
  if (c.neededBy) setters.setExpectedDeliveryDate(c.neededBy);
  setters.setConsultationId(c.id);
  setters.setLinkedConsultation(c);
  setters.setClientName(c.clientName);
  setters.setClientEmail(c.clientEmail);
  setters.setClientPhone(c.clientPhone);
  setters.setNotes(c.sessionNotes ?? c.description ?? "");
  setters.setLineItems(
    SUGGESTED_LINE_ITEMS.map((description) => ({
      description,
      quantity: 1,
      unitPrice: 0,
      total: 0,
    })),
  );
}

export function QuotationFormClient({
  consultationId: initialConsultationId,
  editQuotationId,
}: {
  consultationId?: string;
  /** Edit this unsent draft (a revision after her change request) instead of creating one. */
  editQuotationId?: string;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<EditingQuote | null>(null);
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [tax, setTax] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [expiresAt, setExpiresAt] = useState("");
  /** BC3: the delivery date agreed with this quotation; it becomes the commission's. */
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState("");
  const [depositPercent, setDepositPercent] = useState(70);
  const [defaultDepositPercent, setDefaultDepositPercent] = useState(70);
  const [currency, setCurrency] = useState<InvoiceCurrency>("NGN");
  const [lineItems, setLineItems] = useState<LineItem[]>([
    { description: "", quantity: 1, unitPrice: 0, total: 0 },
  ]);
  const [consultationId, setConsultationId] = useState<string | null>(initialConsultationId ?? null);
  const [linkedConsultation, setLinkedConsultation] = useState<LinkedConsultation | null>(null);
  const [consultationRefSearch, setConsultationRefSearch] = useState("");
  const [searchingConsultation, setSearchingConsultation] = useState(false);
  const [searchResult, setSearchResult] = useState<LinkedConsultation | null>(null);
  const [searchNotFound, setSearchNotFound] = useState(false);

  const subtotal = lineItems.reduce((sum, i) => sum + i.total, 0);
  const total = Math.max(0, Math.round((subtotal + tax - discount) * 100) / 100);

  const loadConsultation = useCallback(async (id: string) => {
    const res = await fetch(`/api/admin/consultations/${id}`);
    if (!res.ok) return;
    const j = (await res.json()) as {
      booking: {
        id: string;
        bookingNumber: string;
        clientName: string;
        clientEmail: string;
        clientPhone: string;
        occasion: string;
        sessionNotes: string | null;
        description: string;
        moodboardImages: string[];
        completedAt: string | null;
        offering?: { sessionType?: string };
        offeringType?: string | null;
        enquiry?: { deliveryDate: string | null } | null;
      };
    };
    const b = j.booking;
    applyConsultationToForm(
      {
        id: b.id,
        bookingNumber: b.bookingNumber,
        clientName: b.clientName,
        clientEmail: b.clientEmail,
        clientPhone: b.clientPhone,
        occasion: b.occasion,
        sessionNotes: b.sessionNotes,
        description: b.description,
        moodboardImages: b.moodboardImages ?? [],
        completedAt: b.completedAt,
        sessionType: b.offering?.sessionType?.replace(/_/g, " ") ?? "Consultation",
        neededBy: b.enquiry?.deliveryDate?.slice(0, 10) ?? null,
      },
      {
        setClientName,
        setClientEmail,
        setClientPhone,
        setNotes,
        setLineItems,
        setLinkedConsultation,
        setConsultationId,
        setExpectedDeliveryDate,
      },
    );
  }, []);

  useEffect(() => {
    if (initialConsultationId) {
      void loadConsultation(initialConsultationId);
    }
  }, [initialConsultationId, loadConsultation]);

  useEffect(() => {
    if (!editQuotationId) return;
    void (async () => {
      const res = await fetch(`/api/quotations/${editQuotationId}`);
      if (!res.ok) {
        toast.error("Could not load quotation");
        return;
      }
      const j = (await res.json()) as {
        item: {
          id: string;
          quoteRef: string;
          version: number;
          status: string;
          sentAt: string | null;
          clientName: string;
          clientEmail: string;
          clientPhone: string | null;
          notes: string | null;
          tax: number;
          discount: number;
          expiresAt: string | null;
          expectedDeliveryDate: string | null;
          depositPercent: number | null;
          currency: string | null;
          lineItems: LineItem[];
        };
        changeRequests?: ChangeRequest[];
      };
      const q = j.item;
      if (q.status !== "DRAFT" || q.sentAt) {
        toast.error("A sent quotation cannot be changed. Revise it to make a new version.");
        router.replace(`/admin/quotations/${q.id}`);
        return;
      }
      setEditing({ id: q.id, quoteRef: q.quoteRef, version: q.version, changeRequests: j.changeRequests ?? [] });
      setClientName(q.clientName);
      setClientEmail(q.clientEmail);
      setClientPhone(q.clientPhone ?? "");
      setNotes(q.notes ?? "");
      setTax(q.tax ?? 0);
      setDiscount(q.discount ?? 0);
      setExpiresAt(dateInput(q.expiresAt));
      setExpectedDeliveryDate(dateInput(q.expectedDeliveryDate));
      if (typeof q.depositPercent === "number") setDepositPercent(clampDepositPercent(q.depositPercent));
      if (q.currency === "NGN" || q.currency === "USD" || q.currency === "GBP" || q.currency === "EUR") setCurrency(q.currency);
      setLineItems(
        (q.lineItems ?? []).map((i) => ({
          description: i.description,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          total: calcLineTotal(i.quantity, i.unitPrice),
        })),
      );
    })();
  }, [editQuotationId, router]);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/admin/settings");
      if (!res.ok) return;
      const j = (await res.json()) as { settings: Record<string, { key: string; value: string }[]> };
      const pick = (rows: { key: string; value: string }[] | undefined, k: string) =>
        rows?.find((r) => r.key === k)?.value ?? "";
      const cmsPct = Number(pick(j.settings.PAYMENTS, "bespoke_deposit_percent"));
      const pct = clampDepositPercent(Number.isFinite(cmsPct) ? cmsPct : 70);
      setDefaultDepositPercent(pct);
      if (editQuotationId) return;
      setDepositPercent(pct);
      const validityDays = Number(pick(j.settings.INVOICE, "invoice_default_validity_days")) || 14;
      const v = new Date();
      v.setDate(v.getDate() + validityDays);
      setExpiresAt(v.toISOString().slice(0, 10));
    })();
  }, [editQuotationId]);

  function updateLine(index: number, patch: Partial<LineItem>) {
    setLineItems((rows) =>
      rows.map((row, i) => {
        if (i !== index) return row;
        const next = { ...row, ...patch };
        next.total = calcLineTotal(next.quantity, next.unitPrice);
        return next;
      }),
    );
  }

  async function searchConsultation() {
    const ref = consultationRefSearch.trim();
    if (!ref) {
      toast.error("Enter a consultation reference");
      return;
    }
    setSearchingConsultation(true);
    setSearchNotFound(false);
    setSearchResult(null);
    try {
      const res = await fetch(`/api/admin/consultations/search?ref=${encodeURIComponent(ref)}`);
      const j = (await res.json()) as {
        found: boolean;
        booking?: LinkedConsultation & { hasQuotation?: boolean };
      };
      if (!j.found || !j.booking) {
        setSearchNotFound(true);
        return;
      }
      if (j.booking.hasQuotation) {
        toast.error("This consultation already has a quotation linked");
        return;
      }
      setSearchResult(j.booking);
    } finally {
      setSearchingConsultation(false);
    }
  }

  function linkSearchedConsultation() {
    if (!searchResult) return;
    applyConsultationToForm(searchResult, {
      setClientName,
      setClientEmail,
      setClientPhone,
      setNotes,
      setLineItems,
      setLinkedConsultation,
      setConsultationId,
      setExpectedDeliveryDate,
    });
    setSearchResult(null);
    setConsultationRefSearch("");
    setSearchNotFound(false);
    toast.success("Consultation linked");
  }

  async function handleSubmit(sendAfter = false) {
    if (!clientName.trim() || !clientEmail.trim()) {
      toast.error("Client name and email are required");
      return;
    }
    const validItems = lineItems.filter((i) => i.description.trim() && i.quantity > 0);
    if (validItems.length === 0) {
      toast.error("Add at least one line item");
      return;
    }

    if (editQuotationId && !editing) return;

    setSaving(true);
    try {
      const res = editing
        ? await fetch(`/api/quotations/${editing.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              clientName,
              clientEmail,
              clientPhone,
              lineItems: validItems,
              tax,
              discount,
              notes,
              expiresAt: expiresAt || null,
              expectedDeliveryDate: expectedDeliveryDate || null,
              depositPercent,
              currency,
            }),
          })
        : await fetch("/api/quotations", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              clientName,
              clientEmail,
              clientPhone: clientPhone || undefined,
              lineItems: validItems,
              tax,
              discount,
              notes: notes || undefined,
              expiresAt: expiresAt || undefined,
              expectedDeliveryDate: expectedDeliveryDate || undefined,
              depositPercent,
              currency,
              consultationId: consultationId ?? undefined,
            }),
          });
      const data = (await res.json()) as { item?: { id: string }; error?: string };
      if (!res.ok) {
        toast.error(data.error ?? (editing ? "Failed to save quotation" : "Failed to create quotation"));
        return;
      }

      toast.success(editing ? "Changes saved" : "Quotation saved as draft");
      if (sendAfter && data.item?.id) {
        const sendRes = await fetch(`/api/quotations/${data.item.id}/send`, { method: "POST" });
        const sendData = (await sendRes.json()) as { error?: string };
        if (!sendRes.ok) {
          toast.error(sendData.error ?? "Saved but failed to send");
        } else {
          toast.success("Quotation sent to client");
        }
      }
      router.push(editing ? `/admin/quotations/${editing.id}` : "/admin/quotations");
    } finally {
      setSaving(false);
    }
  }

  const quoteTitle = linkedConsultation
    ? `Atelier Commission — ${linkedConsultation.occasion}`
    : null;

  return (
    <div className="space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/quotations", label: "Quotations" }}
        title={editing ? `Edit ${editing.quoteRef}` : editQuotationId ? "Edit quotation" : "New quotation"}
        sub={
          editing
            ? editing.version > 1
              ? "A new version. When you send it, it replaces the earlier one and the client approves this one."
              : "An unsent draft. Totals update as you type."
            : (quoteTitle ?? "Totals update as you type.")
        }
      >
        <InvoicesQuotationsNav />
      </CalmPageHeader>

      {editing && editing.changeRequests.length > 0 ? (
        <section className={`${calmCard} calm-now p-5`}>
          <h2 className={calmLabel}>
            What the client asked to change
          </h2>
          <ul className="mt-3 space-y-3">
            {[...editing.changeRequests].reverse().map((r) => (
              <li key={r.id} className="border-l-2 border-sand pl-3">
                <p className="whitespace-pre-line font-sans text-sm text-ink">{r.message}</p>
                <p className="mt-1 font-sans text-11px text-text-mid">
                  On {r.quotation.quoteRef} ·{" "}
                  {new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-5">
        {!initialConsultationId && !editQuotationId ? (
          <section className={`${calmCard} p-5 sm:p-6`}>
            <h2 className={calmLabel}>
              Link a consultation (optional)
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <input
                value={consultationRefSearch}
                onChange={(e) => {
                  setConsultationRefSearch(e.target.value);
                  setSearchNotFound(false);
                }}
                placeholder="e.g. DEMO-CB-004"
                className={`${calmInput} min-w-[12rem] flex-1`}
              />
              <button
                type="button"
                className={calmBtnSecondary}
                disabled={searchingConsultation}
                aria-busy={searchingConsultation || undefined}
                onClick={() => void searchConsultation()}
              >
                {searchingConsultation ? "Searching…" : "Search"}
              </button>
            </div>
            {searchNotFound ? (
              <p className="mt-2 font-sans text-sm text-danger">No consultation found with that reference.</p>
            ) : null}
            {searchResult ? (
              <div className="mt-3 rounded-2xl border border-sand/80 bg-ivory p-4">
                <p className="font-sans text-sm text-ink">
                  Found: {searchResult.clientName} · {searchResult.sessionType}
                </p>
                {searchResult.completedAt ? (
                  <p className="mt-1 font-sans text-xs text-text-mid">
                    Completed:{" "}
                    {new Date(searchResult.completedAt).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </p>
                ) : null}
                {searchResult.sessionNotes ? (
                  <p className="mt-2 line-clamp-2 font-sans text-xs text-text-mid">
                    Session notes: &ldquo;{searchResult.sessionNotes}&rdquo;
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={linkSearchedConsultation}
                  className={`${calmBtnSmall} mt-3`}
                >
                  Link this consultation
                </button>
              </div>
            ) : null}
          </section>
        ) : null}

        {linkedConsultation ? (
          <div className="calm-tag">
            Linked to consultation {linkedConsultation.bookingNumber}
          </div>
        ) : null}

        <section className={`${calmCard} p-5 sm:p-6`}>
          <h2 className={`${calmLabel} mb-4`}>Client</h2>
          <div className="grid gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="mb-1 block font-sans text-xs font-medium text-text-mid">Client name</span>
            <input
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className={calmInput}
            />
          </label>
          <label className="block">
            <span className="mb-1 block font-sans text-xs font-medium text-text-mid">Email</span>
            <input
              type="email"
              value={clientEmail}
              onChange={(e) => setClientEmail(e.target.value)}
              className={calmInput}
            />
          </label>
          <label className="block">
            <span className="mb-1 block font-sans text-xs font-medium text-text-mid">Phone</span>
            <input
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              className={calmInput}
            />
          </label>
          </div>

          <p className="mb-2 mt-5 font-sans text-xs font-medium text-text-mid">Currency</p>
          <div className="flex flex-wrap gap-2">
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
          {currency === "EUR" ? (
            <p className="mt-2 font-sans text-xs text-text-mid">
              Euro quotations aren&apos;t supported yet; use GBP, USD or naira. There is no locked euro rate, so a euro figure would be booked as naira.
            </p>
          ) : null}
        </section>

        {linkedConsultation && linkedConsultation.moodboardImages.length > 0 ? (
          <section className={`${calmCard} p-5 sm:p-6`}>
            <h2 className={calmLabel}>
              Reference pictures
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {linkedConsultation.moodboardImages.map((url) => (
                <div
                  key={url}
                  className="relative h-20 w-20 overflow-hidden rounded-xl border border-sand"
                >
                  <Image src={adminReceiptSrc(url)} alt="" fill className="object-cover" sizes="80px" unoptimized />
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <section className={`${calmCard} p-5 sm:p-6`}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className={calmLabel}>
              Line items
            </h2>
            <button
              type="button"
              className={calmBtnSmall}
              onClick={() =>
                setLineItems((rows) => [
                  ...rows,
                  { description: "", quantity: 1, unitPrice: 0, total: 0 },
                ])
              }
            >
              Add a line
            </button>
          </div>
          <div className="space-y-3">
            {lineItems.map((row, index) => (
              <div key={index} className="calm-catalogue-row grid gap-2 rounded-2xl border border-sand/60 p-3 sm:grid-cols-12">
                <input
                  aria-label="Item"
                  placeholder="Item"
                  value={row.description}
                  onChange={(e) => updateLine(index, { description: e.target.value })}
                  className="sm:col-span-5 rounded-xl border border-sand bg-bg-card px-3 py-2 font-sans text-sm"
                />
                <input
                  type="number"
                  min={1}
                  aria-label="Quantity"
                  value={row.quantity}
                  onChange={(e) => updateLine(index, { quantity: Number(e.target.value) || 0 })}
                  className="sm:col-span-2 rounded-xl border border-sand bg-bg-card px-3 py-2 font-sans text-sm"
                />
                <input
                  type="number"
                  min={0}
                  aria-label="Price"
                  value={row.unitPrice}
                  onChange={(e) => updateLine(index, { unitPrice: Number(e.target.value) || 0 })}
                  className="sm:col-span-2 rounded-xl border border-sand bg-bg-card px-3 py-2 font-sans text-sm"
                />
                <div className="sm:col-span-2 flex items-center font-sans text-sm text-text-mid">
                  {formatInvoiceCurrency(row.total, currency)}
                </div>
                <button
                  type="button"
                  onClick={() => setLineItems((rows) => rows.filter((_, i) => i !== index))}
                  className="sm:col-span-1 rounded-full font-sans text-xs text-wine hover:underline disabled:opacity-40"
                  disabled={lineItems.length === 1}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className={`${calmCard} p-5 sm:p-6`}>
          <h2 className={`${calmLabel} mb-4`}>Terms</h2>
          <div className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 block font-sans text-xs font-medium text-text-mid">Tax ({currency})</span>
            <input
              type="number"
              min={0}
              value={tax}
              onChange={(e) => setTax(Number(e.target.value) || 0)}
              className={calmInput}
            />
          </label>
          <label className="block">
            <span className="mb-1 block font-sans text-xs font-medium text-text-mid">Discount ({currency})</span>
            <input
              type="number"
              min={0}
              value={discount}
              onChange={(e) => setDiscount(Number(e.target.value) || 0)}
              className={calmInput}
            />
          </label>
          <label className="block">
            <span className="mb-1 block font-sans text-xs font-medium text-text-mid">Expires</span>
            <input
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className={calmInput}
            />
          </label>
          <label className="block">
            <span className="mb-1 block font-sans text-xs font-medium text-text-mid">Expected delivery</span>
            <input
              type="date"
              value={expectedDeliveryDate}
              onChange={(e) => setExpectedDeliveryDate(e.target.value)}
              className={calmInput}
            />
          </label>
          <label className="block">
            <span className="mb-1 block font-sans text-xs font-medium text-text-mid">Deposit %</span>
            <input
              type="number"
              min={0}
              max={100}
              value={depositPercent}
              onChange={(e) => setDepositPercent(clampDepositPercent(Number(e.target.value)))}
              className={calmInput}
            />
            <span className="mt-1 block font-sans text-xs text-olive">
              {formatDepositLabel(
                depositPercent,
                formatInvoiceCurrency(depositAmountFromPercent(total, depositPercent), currency),
              )}
              {` · default ${defaultDepositPercent}%`}
            </span>
          </label>
          </div>

        <label className="mt-4 block">
          <span className="mb-1 block font-sans text-xs font-medium text-text-mid">Notes to client</span>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={calmInput}
          />
        </label>

        </section>
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <section className={`${calmCard} p-5`}>
          <h2 className="font-display text-[22px] font-semibold text-ink">Total</h2>
          <dl className="mt-3 space-y-2 font-sans text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-text-mid">Subtotal</dt>
              <dd className="tabular-nums text-ink">{formatInvoiceCurrency(subtotal, currency)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-text-mid">Discount</dt>
              <dd className="tabular-nums text-ink">{discount ? `−${formatInvoiceCurrency(discount, currency)}` : "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-text-mid">Tax</dt>
              <dd className="tabular-nums text-ink">{tax ? formatInvoiceCurrency(tax, currency) : "—"}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3 border-t border-sand pt-3">
              <dt className="font-semibold text-ink">Total</dt>
              <dd className="font-display text-[26px] font-semibold leading-none tabular-nums text-ink">
                {formatInvoiceCurrency(total, currency)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-text-mid">Deposit</dt>
              <dd className="text-right text-ink">
                {formatDepositLabel(
                  depositPercent,
                  formatInvoiceCurrency(depositAmountFromPercent(total, depositPercent), currency),
                )}
              </dd>
            </div>
          </dl>
          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              className={calmBtnPrimary}
              disabled={saving}
              aria-busy={saving || undefined}
              onClick={() => void handleSubmit(true)}
            >
              {editing && editing.version > 1 ? "Send new version to client" : "Send to client"}
            </button>
            <button
              type="button"
              className={calmBtnSecondary}
              disabled={saving}
              aria-busy={saving || undefined}
              onClick={() => void handleSubmit(false)}
            >
              {editing ? "Save changes" : "Save draft"}
            </button>
          </div>
          <p className="mt-4 rounded-xl bg-ivory px-3 py-2.5 font-sans text-xs text-text-mid">
            She can approve it from the link in her email.
          </p>
        </section>
      </aside>
      </div>
    </div>
  );
}
