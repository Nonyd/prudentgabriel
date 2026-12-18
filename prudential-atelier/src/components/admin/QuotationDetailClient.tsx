"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import toast from "react-hot-toast";
import type { QuoteStatus } from "@prisma/client";
import { Button } from "@/components/ui/Button";
import { formatDate } from "@/lib/utils";
import {
  CalmChip,
  CalmPageHeader,
  calmBtnPrimary,
  calmBtnSecondary,
  calmCard,
  calmLabel,
  type CalmTone,
} from "@/components/admin/calm/CalmKit";
import { asInvoiceCurrency, formatInvoiceCurrency } from "@/lib/invoice";

type VersionRow = {
  id: string;
  quoteRef: string;
  version: number;
  status: QuoteStatus;
  total: number;
  totalDelta: number;
  createdAt: string;
  revisedByUser: { id: string; name: string | null; email: string } | null;
  createdByUser: { id: string; name: string | null; email: string } | null;
};

type QuoteDetail = {
  id: string;
  quoteRef: string;
  baseQuoteRef: string;
  version: number;
  clientName: string;
  clientEmail: string;
  clientPhone: string | null;
  total: number;
  subtotal: number;
  discount: number;
  tax: number;
  currency?: string;
  status: QuoteStatus;
  notes: string | null;
  sentAt: string | null;
  approvalUrl: string | null;
  pdfUrl: string | null;
  approvalToken: string;
  createdAt: string;
  invoices: Array<{ id: string; invoiceNumber: string }>;
  bespokeOrders: Array<{ id: string; orderRef: string }>;
};

type ChangeRequestRow = {
  id: string;
  message: string;
  createdAt: string;
  response: string | null;
  respondedAt: string | null;
  respondedBy: string | null;
  quotation: { id: string; quoteRef: string };
};

/** One request from the client, with the reply box while it is open. */
function ChangeRequestItem({ row, onReplied }: { row: ChangeRequestRow; onReplied: () => void }) {
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);

  async function send() {
    setSending(true);
    try {
      const res = await fetch(`/api/quotations/${row.quotation.id}/change-requests/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: reply }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(j.error ?? "Could not send the reply");
        return;
      }
      toast.success("Reply sent to the client");
      onReplied();
    } finally {
      setSending(false);
    }
  }

  return (
    <li
      className={`rounded-2xl border p-4 ${row.response ? "border-sand" : "calm-now border-[#ead9b4] bg-warning-soft/30"}`}
    >
      <p className="font-sans text-xs text-text-mid">
        {row.quotation.quoteRef} · {formatDate(row.createdAt)}
        {row.response ? "" : " · waiting for a reply"}
      </p>
      <p className="mt-1 whitespace-pre-line font-sans text-sm text-ink">{row.message}</p>
      {row.response ? (
        <div className="mt-3 border-l-2 border-gold/60 pl-3">
          <p className="font-sans text-xs text-text-mid">
            Replied by {row.respondedBy ?? "Prudent Gabriel"}
            {row.respondedAt ? ` · ${formatDate(row.respondedAt)}` : ""}
          </p>
          <p className="mt-1 whitespace-pre-line font-sans text-sm text-ink">{row.response}</p>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          <textarea
            className="input-field min-h-[80px] w-full rounded-xl text-sm"
            placeholder="Your reply. It is emailed to her and shown on her quote page."
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            maxLength={4000}
          />
          <Button size="sm" loading={sending} disabled={reply.trim().length < 2} onClick={() => void send()}>
            Send reply
          </Button>
        </div>
      )}
    </li>
  );
}

const QUOTE_STATUS: Record<QuoteStatus, { tone: CalmTone; label: string }> = {
  DRAFT: { tone: "neutral", label: "Draft" },
  SENT: { tone: "needs", label: "Sent" },
  APPROVED: { tone: "done", label: "Approved" },
  REJECTED: { tone: "wine", label: "Declined" },
  CONVERTED: { tone: "done", label: "Turned into order" },
  SUPERSEDED: { tone: "neutral", label: "Replaced" },
};

function actorLabel(v: VersionRow): string {
  const u = v.revisedByUser ?? v.createdByUser;
  if (!u) return "—";
  return u.name?.trim() || u.email;
}

export function QuotationDetailClient() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;
  const [item, setItem] = useState<QuoteDetail | null>(null);
  const [history, setHistory] = useState<VersionRow[]>([]);
  const [changeRequests, setChangeRequests] = useState<ChangeRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/quotations/${id}`);
    if (!res.ok) {
      toast.error("Could not load quotation");
      setLoading(false);
      return;
    }
    const data = (await res.json()) as {
      item: QuoteDetail;
      versionHistory: VersionRow[];
      changeRequests?: ChangeRequestRow[];
    };
    setItem(data.item);
    setHistory(data.versionHistory);
    setChangeRequests(data.changeRequests ?? []);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function send() {
    setBusy(true);
    try {
      const res = await fetch(`/api/quotations/${id}/send`, { method: "POST" });
      const j = (await res.json()) as { error?: string };
      if (!res.ok) toast.error(j.error ?? "Send failed");
      else {
        toast.success("Quotation sent");
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function revise() {
    setBusy(true);
    try {
      const res = await fetch(`/api/quotations/${id}/revise`, { method: "POST" });
      const j = (await res.json()) as { error?: string; item?: { id: string } };
      if (!res.ok) {
        toast.error(j.error ?? "Revise failed");
        return;
      }
      toast.success("New version created. Make the changes, then send it.");
      if (j.item?.id) router.push(`/admin/quotations/${j.item.id}/edit`);
      else await load();
    } finally {
      setBusy(false);
    }
  }

  if (loading || !item) {
    return <p className="mt-8 font-sans text-sm text-text-mid">Loading…</p>;
  }

  const canRevise =
    item.status !== "SUPERSEDED" &&
    item.status !== "CONVERTED" &&
    item.status !== "DRAFT" &&
    item.invoices.length === 0 &&
    item.bespokeOrders.length === 0;
  /** Asked on this version and not yet answered by a newer one. */
  const openChangeRequests = changeRequests.filter((r) => r.quotation.id === item.id).length;

  const cur = asInvoiceCurrency(item.currency ?? "NGN");
  const status = QUOTE_STATUS[item.status] ?? { tone: "neutral" as const, label: item.status };

  return (
    <div className="space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/quotations", label: "Quotations" }}
        title={`Quotation ${item.quoteRef}`}
        sub={
          <>
            {item.clientName} · {item.clientEmail}
            {item.sentAt ? ` · sent ${formatDate(item.sentAt)}` : ""}
          </>
        }
        tags={
          <>
            <CalmChip tone={status.tone}>{status.label}</CalmChip>
            <span className="calm-tag">Version {item.version}</span>
          </>
        }
        actions={
          <>
            <a
              href={`/api/admin/quotations/${item.id}/pdf`}
              target="_blank"
              rel="noreferrer"
              className={calmBtnSecondary}
            >
              PDF
            </a>
            {item.status === "DRAFT" ? (
              <Link href={`/admin/quotations/${item.id}/edit`} className={calmBtnSecondary}>
                Edit
              </Link>
            ) : null}
            {canRevise ? (
              <button
                type="button"
                className={openChangeRequests > 0 ? calmBtnPrimary : calmBtnSecondary}
                disabled={busy}
                onClick={() => void revise()}
              >
                {openChangeRequests > 0 ? "Edit and send a new version" : "Revise quotation"}
              </button>
            ) : null}
            {item.status === "DRAFT" ? (
              <button type="button" className={calmBtnPrimary} disabled={busy} onClick={() => void send()}>
                {item.version > 1 ? "Send new version" : "Send to client"}
              </button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <article className={`${calmCard} calm-catalogue-paper p-6 sm:p-10`}>
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div>
                <p className="font-display text-[28px] font-semibold leading-tight text-ink">Prudential Atelier</p>
              </div>
              <div className="text-right">
                <p className={calmLabel}>Quotation</p>
                <p className="mt-1 font-sans text-lg font-semibold text-ink">{item.quoteRef}</p>
                <p className="font-sans text-13px text-text-mid">Made {formatDate(item.createdAt)}</p>
              </div>
            </div>
            <div className="mt-8 grid gap-6 sm:grid-cols-2">
              <div>
                <p className="font-sans text-13px text-text-mid">For</p>
                <p className="mt-1 font-sans text-sm text-ink">{item.clientName}</p>
                <p className="font-sans text-sm text-ink">{item.clientEmail}</p>
                {item.clientPhone ? <p className="font-sans text-sm text-ink">{item.clientPhone}</p> : null}
              </div>
              {item.invoices.length > 0 || item.bespokeOrders.length > 0 ? (
                <div>
                  <p className="font-sans text-13px text-text-mid">Made from this quotation</p>
                  <ul className="mt-1 space-y-1 font-sans text-sm">
                    {item.bespokeOrders.map((o) => (
                      <li key={o.id}>
                        <Link href={`/admin/bespoke/${o.id}`} className="text-nut hover:underline">
                          Order {o.orderRef}
                        </Link>
                      </li>
                    ))}
                    {item.invoices.map((inv) => (
                      <li key={inv.id}>
                        <Link href={`/admin/invoices/${inv.id}`} className="text-nut hover:underline">
                          Invoice {inv.invoiceNumber}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
            <dl className="ml-auto mt-10 max-w-sm space-y-2 font-sans text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-text-mid">Subtotal</dt>
                <dd className="tabular-nums text-ink">{formatInvoiceCurrency(item.subtotal, cur)}</dd>
              </div>
              {item.discount ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-text-mid">Discount</dt>
                  <dd className="tabular-nums text-ink">−{formatInvoiceCurrency(item.discount, cur)}</dd>
                </div>
              ) : null}
              {item.tax ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-text-mid">Tax</dt>
                  <dd className="tabular-nums text-ink">{formatInvoiceCurrency(item.tax, cur)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-4 border-t border-sand pt-3">
                <dt className="font-semibold text-ink">Total</dt>
                <dd className="font-display text-[24px] font-semibold leading-none tabular-nums text-ink">
                  {formatInvoiceCurrency(item.total, cur)}
                </dd>
              </div>
            </dl>
            {item.notes ? (
              <p className="mt-10 whitespace-pre-wrap border-t border-sand/70 pt-5 font-sans text-13px text-text-mid">
                {item.notes}
              </p>
            ) : null}
          </article>

          {changeRequests.length > 0 ? (
            <section className={`${calmCard} p-5 sm:p-6`}>
              <h2 className={calmLabel}>Changes the client asked for</h2>
              <p className="mt-1 font-sans text-13px text-text-mid">
                Reply here to answer her, or revise the quotation and send the new version first, then reply so her
                email links to it.
              </p>
              <ul className="mt-4 space-y-3">
                {[...changeRequests].reverse().map((r) => (
                  <ChangeRequestItem key={r.id} row={r} onReplied={() => void load()} />
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="space-y-4">
          <section className={`${calmCard} p-5`}>
            <h2 className="font-display text-[22px] font-semibold text-ink">Status</h2>
            <div className="mt-3 flex items-center justify-between gap-3">
              <CalmChip tone={status.tone}>{status.label}</CalmChip>
              <span className="font-sans text-13px text-text-mid">Version {item.version}</span>
            </div>
            <p className="mt-3 font-sans text-sm text-ink">
              {item.sentAt ? `Sent ${formatDate(item.sentAt)}` : "Not sent yet"}
            </p>
          </section>

          <section className={`${calmCard} p-5`}>
            <h2 className="font-display text-[22px] font-semibold text-ink">History</h2>
            <p className="mt-1 font-sans text-xs text-text-light">Who revised, when, and how the total changed.</p>
            <ol className="mt-4 space-y-3">
              {history.map((h) => {
                const hs = QUOTE_STATUS[h.status] ?? { tone: "neutral" as const, label: h.status };
                return (
                  <li key={h.id} className="flex gap-3">
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${h.id === item.id ? "bg-gold" : "bg-success"}`}
                      aria-hidden
                    />
                    <div className="min-w-0 font-sans text-sm">
                      <p className="text-ink">
                        <Link href={`/admin/quotations/${h.id}`} className="hover:underline">
                          {h.quoteRef}
                        </Link>{" "}
                        <span className="text-text-mid">· v{h.version} · {hs.label}</span>
                      </p>
                      <p className="text-xs text-text-light">
                        {formatInvoiceCurrency(h.total, cur)}
                        {h.version === 1
                          ? ""
                          : ` (${h.totalDelta >= 0 ? "+" : "−"}${formatInvoiceCurrency(Math.abs(h.totalDelta), cur)})`}{" "}
                        · {actorLabel(h)} · {formatDate(h.createdAt)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
