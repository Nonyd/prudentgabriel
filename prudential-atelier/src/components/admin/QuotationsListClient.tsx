"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import type { QuoteStatus } from "@prisma/client";
import { BulkSelectTable, type BulkColumn } from "@/components/ui/BulkSelectTable";
import { avatarTone, formatDate, getInitials } from "@/lib/utils";
import {
  CalmChip,
  CalmFilters,
  CalmPageHeader,
  CalmSearch,
  calmBtnPrimary,
  calmBtnSmall,
  type CalmTone,
} from "@/components/admin/calm/CalmKit";
import { asInvoiceCurrency, formatInvoiceCurrency } from "@/lib/invoice";
import { InvoicesQuotationsNav } from "@/components/admin/InvoicesQuotationsNav";

type QuoteRow = {
  id: string;
  quoteRef: string;
  clientName: string;
  clientEmail: string;
  total: number;
  currency?: string;
  status: QuoteStatus;
  version?: number;
  createdAt: string;
  /** Change requests on this version still waiting for a reply. */
  _count?: { changeRequests: number };
};

const QUOTE_STATUS: Record<QuoteStatus, { tone: CalmTone; label: string }> = {
  DRAFT: { tone: "neutral", label: "Draft" },
  SENT: { tone: "needs", label: "Sent" },
  APPROVED: { tone: "done", label: "Approved" },
  REJECTED: { tone: "wine", label: "Declined" },
  CONVERTED: { tone: "done", label: "Turned into order" },
  SUPERSEDED: { tone: "neutral", label: "Replaced" },
};

function quoteBadge(status: QuoteStatus) {
  const cfg = QUOTE_STATUS[status] ?? { tone: "neutral" as const, label: status };
  return <CalmChip tone={cfg.tone}>{cfg.label}</CalmChip>;
}

const FILTERS: { id: "all" | QuoteStatus; label: string }[] = [
  { id: "all", label: "All" },
  { id: "DRAFT", label: "Draft" },
  { id: "SENT", label: "Sent" },
  { id: "APPROVED", label: "Approved" },
  { id: "REJECTED", label: "Declined" },
  { id: "CONVERTED", label: "Turned into order" },
  { id: "SUPERSEDED", label: "Replaced" },
];

export function QuotationsListClient() {
  const router = useRouter();
  const [items, setItems] = useState<QuoteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | QuoteStatus>("all");

  const refresh = useCallback(async () => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (statusFilter !== "all") params.set("status", statusFilter);
    const res = await fetch(`/api/quotations?${params}`);
    if (!res.ok) {
      toast.error("Failed to load quotations");
      return;
    }
    const data = (await res.json()) as { items: QuoteRow[] };
    setItems(data.items);
    setLoading(false);
  }, [search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => void refresh(), 300);
    return () => clearTimeout(t);
  }, [refresh]);

  const handleBulkDelete = async (ids: string[]) => {
    const results = await Promise.all(
      ids.map((id) => fetch(`/api/quotations/${id}`, { method: "DELETE" })),
    );
    if (results.some((r) => !r.ok)) toast.error("Some deletions failed");
    else toast.success(`Deleted ${ids.length} quotation(s)`);
    await refresh();
  };

  const sendQuote = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/quotations/${id}/send`, { method: "POST" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to send quotation");
        return;
      }
      toast.success("Quotation sent to client");
      await refresh();
    },
    [refresh],
  );

  const convertQuote = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/quotations/${id}/convert`, { method: "POST" });
      const data = (await res.json()) as {
        error?: string;
        order?: { id: string; orderRef: string };
      };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to convert quotation");
        return;
      }
      toast.success(`Converted to order ${data.order?.orderRef ?? ""}`);
      await refresh();
      if (data.order?.id) {
        window.location.href = `/admin/bespoke/${data.order.id}`;
      }
    },
    [refresh],
  );

  const columns: BulkColumn<QuoteRow>[] = useMemo(
    () => [
      {
        key: "ref",
        header: "Number",
        cell: (row) => (
          <div>
            <Link
              href={`/admin/quotations/${row.id}`}
              onClick={(e) => e.stopPropagation()}
              className="font-sans text-sm font-medium text-ink hover:underline"
            >
              {row.quoteRef}
            </Link>
            {row._count?.changeRequests ? (
              <p className="mt-0.5 font-sans text-xs text-warning">Changes asked for · reply</p>
            ) : null}
          </div>
        ),
      },
      {
        key: "client",
        header: "Client",
        cell: (row) => (
          <div className="flex items-center gap-3">
            <span className="calm-avatar" data-tone={avatarTone(row.clientName)} aria-hidden>
              {getInitials(row.clientName)}
            </span>
            <div className="min-w-0">
              <p className="font-sans text-sm text-ink">{row.clientName}</p>
              <p className="truncate font-sans text-xs text-text-light">{row.clientEmail}</p>
            </div>
          </div>
        ),
      },
      {
        key: "total",
        header: "Total",
        cell: (row) => (
          <span className="font-sans text-sm tabular-nums text-ink">
            {formatInvoiceCurrency(row.total, asInvoiceCurrency(row.currency ?? "NGN"))}
          </span>
        ),
      },
      {
        key: "status",
        header: "Status",
        cell: (row) => quoteBadge(row.status),
      },
      {
        key: "created",
        header: "Made",
        cell: (row) => (
          <span className="font-sans text-xs text-text-mid">{formatDate(row.createdAt)}</span>
        ),
      },
      {
        key: "actions",
        header: "",
        cell: (row) => {
          if (row.status === "DRAFT") {
            return (
              <button
                type="button"
                className={calmBtnSmall}
                onClick={(e) => {
                  e.stopPropagation();
                  void sendQuote(row.id);
                }}
              >
                Send
              </button>
            );
          }
          if (row.status === "APPROVED") {
            return (
              <button
                type="button"
                className={calmBtnSmall}
                onClick={(e) => {
                  e.stopPropagation();
                  void convertQuote(row.id);
                }}
              >
                Turn into order
              </button>
            );
          }
          return null;
        },
      },
    ],
    [convertQuote, sendQuote],
  );

  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Quotations"
        sub="Prices sent to clients before work starts"
        actions={
          <Link href="/admin/invoices/quotations/new" className={calmBtnPrimary}>
            New quotation
          </Link>
        }
      >
        <InvoicesQuotationsNav />
      </CalmPageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <CalmSearch value={search} onChange={setSearch} placeholder="Client or quotation number" />
        <CalmFilters label="Show quotations" options={FILTERS} value={statusFilter} onChange={setStatusFilter} />
      </div>

      {loading ? (
        <p className="font-sans text-sm text-text-mid">Loading quotations…</p>
      ) : (
        <BulkSelectTable
          columns={columns}
          data={items}
          onBulkDelete={handleBulkDelete}
          onRowClick={(row) => router.push(`/admin/quotations/${row.id}`)}
          rowLabel={(row) => `Open quotation ${row.quoteRef} for ${row.clientName}`}
          emptyMessage="No quotations yet."
        />
      )}
    </div>
  );
}
