"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Invoice, InvoiceStatus } from "@prisma/client";
import toast from "react-hot-toast";
import { formatInvoiceCurrency } from "@/lib/invoice";
import type { InvoiceCurrency } from "@/types/invoice";
import { InvoicesQuotationsNav } from "@/components/admin/InvoicesQuotationsNav";
import { avatarTone, getInitials } from "@/lib/utils";
import {
  CalmChip,
  CalmFilters,
  CalmKpis,
  CalmPageHeader,
  CalmSearch,
  calmBtnPrimary,
  calmBtnSecondary,
  calmBtnSmall,
  type CalmTone,
} from "@/components/admin/calm/CalmKit";

type Row = Invoice & {
  bespokeRequest: { id: string; requestNumber: string; occasion: string } | null;
  bespokeOrder: { id: string; orderRef: string } | null;
};

function asCurrency(c: string): InvoiceCurrency {
  if (c === "USD" || c === "GBP" || c === "EUR") return c;
  return "NGN";
}

const TABS: { id: string; label: string; status?: InvoiceStatus | "all" }[] = [
  { id: "all", label: "All", status: "all" },
  { id: "DRAFT", label: "Draft", status: "DRAFT" },
  { id: "SENT", label: "Sent", status: "SENT" },
  { id: "PARTIALLY_PAID", label: "Part paid", status: "PARTIALLY_PAID" },
  { id: "PAID", label: "Paid", status: "PAID" },
  { id: "OVERDUE", label: "Overdue", status: "OVERDUE" },
  { id: "CANCELLED", label: "Cancelled", status: "CANCELLED" },
];

const STATUS_TONE: Record<InvoiceStatus, CalmTone> = {
  DRAFT: "neutral",
  SENT: "needs",
  VIEWED: "needs",
  PARTIALLY_PAID: "needs",
  PAID: "done",
  OVERDUE: "wine",
  CANCELLED: "neutral",
};

function statusLabel(s: InvoiceStatus): string {
  if (s === "PARTIALLY_PAID") return "Part paid";
  const t = s.replace(/_/g, " ").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function InvoicesClient() {
  const router = useRouter();
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const [currency, setCurrency] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState<{
    totalInvoiced: number;
    outstanding: number;
    overdue: number;
    paidThisMonth: number;
  } | null>(null);

  const statusFilter = useMemo(() => TABS.find((t) => t.id === tab)?.status ?? "all", [tab]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== "all") qs.set("status", statusFilter);
      if (search.trim()) qs.set("search", search.trim());
      if (currency !== "all") qs.set("currency", currency);
      qs.set("page", String(page));
      qs.set("limit", "20");
      const res = await fetch(`/api/admin/invoices?${qs}`);
      if (!res.ok) throw new Error("Failed to load");
      const j = (await res.json()) as {
        invoices: Row[];
        total: number;
        totalPages: number;
        stats?: typeof stats;
      };
      setRows(j.invoices);
      setTotal(j.total);
      setTotalPages(j.totalPages);
      if (j.stats) setStats(j.stats);
    } catch {
      toast.error("Could not load invoices");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, currency, page]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/admin/invoices?stats=1&limit=1&page=1");
      if (!res.ok) return;
      const j = (await res.json()) as { stats?: typeof stats };
      if (j.stats) setStats(j.stats);
    })();
  }, []);

  const send = async (id: string) => {
    if (!confirm("Send invoice email to the client?")) return;
    const res = await fetch(`/api/admin/invoices/${id}/send`, { method: "POST" });
    if (!res.ok) {
      toast.error("Send failed");
      return;
    }
    toast.success("Invoice sent");
    void load();
  };

  const del = async (id: string) => {
    if (!confirm("Delete this draft invoice?")) return;
    const res = await fetch(`/api/admin/invoices/${id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error("Delete failed");
      return;
    }
    toast.success("Deleted");
    void load();
  };

  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Invoices"
        sub="What clients owe and what they have paid"
        actions={
          <Link href="/admin/invoices/new" className={calmBtnPrimary}>
            New invoice
          </Link>
        }
      >
        <InvoicesQuotationsNav />
      </CalmPageHeader>

      {stats ? (
        <CalmKpis
          items={[
            { label: "Invoiced (₦)", value: formatInvoiceCurrency(stats.totalInvoiced, "NGN") },
            { label: "Still owed (₦)", value: formatInvoiceCurrency(stats.outstanding, "NGN"), tone: "wine" },
            { label: "Overdue", value: String(stats.overdue), tone: stats.overdue > 0 ? "wine" : "neutral" },
            { label: "Paid this month", value: String(stats.paidThisMonth), tone: "done" },
          ]}
        />
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <CalmSearch
          value={search}
          onChange={setSearch}
          onEnter={() => void load()}
          placeholder="Name, email or invoice number"
        />
        <label className="sr-only" htmlFor="invoice-currency">
          Currency
        </label>
        <select
          id="invoice-currency"
          className="min-h-[42px] rounded-full border border-sand bg-bg-card px-4 font-sans text-sm text-ink"
          value={currency}
          onChange={(e) => {
            setCurrency(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">All currencies</option>
          <option value="NGN">NGN</option>
          <option value="USD">USD</option>
          <option value="GBP">GBP</option>
          <option value="EUR">EUR</option>
        </select>
        <button type="button" className={calmBtnSecondary} onClick={() => void load()}>
          Search
        </button>
      </div>

      <CalmFilters
        label="Show invoices"
        options={TABS.map((t) => ({ id: t.id, label: t.label }))}
        value={tab}
        onChange={(id) => {
          setTab(id);
          setPage(1);
        }}
      />

      <div className="overflow-x-auto">
        <table className="pill-rows w-full min-w-[900px] text-left font-sans text-sm">
          <thead>
            <tr className="font-sans text-10px font-semibold uppercase tracking-[0.12em] text-text-light">
              <th className="px-4 py-2">Number</th>
              <th className="px-4 py-2">Client</th>
              <th className="px-4 py-2">Order</th>
              <th className="px-4 py-2 text-right">Total</th>
              <th className="px-4 py-2 text-right">Balance</th>
              <th className="px-4 py-2">Due</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">
                <span className="sr-only">Actions</span>
              </th>
              <th className="w-14" aria-hidden />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-text-mid">
                  Loading…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-text-mid">
                  No invoices yet.
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const cur = asCurrency(r.currency);
                const overdue = r.dueDate && new Date(r.dueDate) < new Date() && r.balanceDue > 0;
                const open = () => router.push(`/admin/invoices/${r.id}`);
                return (
                  <tr
                    key={r.id}
                    className="pill-clickable cursor-pointer"
                    tabIndex={0}
                    role="link"
                    aria-label={`Open invoice ${r.invoiceNumber} for ${r.clientName}`}
                    onClick={open}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        open();
                      }
                    }}
                  >
                    <td className="px-4 py-3 pl-6 font-medium text-ink">{r.invoiceNumber}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="calm-avatar" data-tone={avatarTone(r.clientName)} aria-hidden>
                          {getInitials(r.clientName)}
                        </span>
                        <div className="min-w-0">
                          <div className="text-ink">{r.clientName}</div>
                          <div className="truncate text-xs text-text-light">{r.clientEmail}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      {r.bespokeOrder ? (
                        <Link className="relative z-[1] text-nut hover:underline" href={`/admin/bespoke/${r.bespokeOrder.id}`}>
                          {r.bespokeOrder.orderRef}
                        </Link>
                      ) : r.bespokeRequest ? (
                        <Link
                          className="relative z-[1] text-nut hover:underline"
                          href={`/admin/bespoke/intake/${r.bespokeRequest.id}`}
                        >
                          {r.bespokeRequest.requestNumber}
                        </Link>
                      ) : (
                        <span className="text-text-light">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink">
                      <span className="text-xs text-text-light">{r.currency}</span> {formatInvoiceCurrency(r.total, cur)}
                    </td>
                    <td className={`px-4 py-3 text-right tabular-nums ${r.balanceDue > 0 ? "text-wine" : "text-text-mid"}`}>
                      {formatInvoiceCurrency(r.balanceDue, cur)}
                    </td>
                    <td className={`px-4 py-3 ${overdue ? "font-medium text-wine" : "text-text-mid"}`}>
                      {r.dueDate ? new Date(r.dueDate).toLocaleDateString("en-GB") : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <CalmChip tone={STATUS_TONE[r.status] ?? "neutral"}>{statusLabel(r.status)}</CalmChip>
                        <span className="text-11px text-text-light">{r.sentAt ? "Sent" : "Not sent"}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" className={calmBtnSmall} onClick={() => void send(r.id)}>
                          Send
                        </button>
                        <a
                          className={calmBtnSmall}
                          href={`/api/admin/invoices/${r.id}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          PDF
                        </a>
                        {r.status === "DRAFT" ? (
                          <button
                            type="button"
                            className={`${calmBtnSmall} text-wine`}
                            onClick={() => void del(r.id)}
                          >
                            Delete
                          </button>
                        ) : null}
                      </div>
                    </td>
                    <td className="w-14 py-3 pl-1 pr-4 text-right">
                      <span className="pill-chevron" aria-hidden>
                        <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 ? (
        <div className="flex items-center justify-between font-sans text-sm text-text-mid">
          <span>
            Page {page} of {totalPages} ({total} in all)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              className={calmBtnSecondary}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              className={calmBtnSecondary}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
