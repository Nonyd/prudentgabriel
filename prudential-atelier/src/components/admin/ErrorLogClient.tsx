"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import type { ErrorSeverity } from "@prisma/client";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";
import { Modal } from "@/components/ui/Modal";
import { formatDate } from "@/lib/utils";

type ErrorRow = {
  id: string;
  createdAt: string;
  severity: ErrorSeverity;
  errorType: string;
  message: string;
  stack: string | null;
  resolved: boolean;
  userId: string | null;
  orderId: string | null;
};

function severityBadge(severity: ErrorSeverity) {
  const map: Record<ErrorSeverity, "grey" | "gold" | "wine"> = {
    INFO: "grey",
    WARNING: "gold",
    CRITICAL: "wine",
  };
  return <Badge variant={map[severity]}>{severity}</Badge>;
}

export function ErrorLogClient() {
  const [items, setItems] = useState<ErrorRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [severity, setSeverity] = useState("all");
  const [resolved, setResolved] = useState("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [resolveId, setResolveId] = useState<string | null>(null);
  const [resolveNote, setResolveNote] = useState("");
  const [resolving, setResolving] = useState(false);

  const refresh = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page), limit: "50" });
    if (search) params.set("search", search);
    if (severity !== "all") params.set("severity", severity);
    if (resolved !== "all") params.set("resolved", resolved);
    const res = await fetch(`/api/logs/errors?${params}`);
    if (!res.ok) {
      toast.error("Failed to load error logs");
      return;
    }
    const data = (await res.json()) as { items: ErrorRow[]; total: number };
    setItems(data.items);
    setTotal(data.total);
    setLoading(false);
  }, [page, search, severity, resolved]);

  useEffect(() => {
    const t = setTimeout(() => void refresh(), 300);
    return () => clearTimeout(t);
  }, [refresh]);

  async function markResolved() {
    if (!resolveId) return;
    setResolving(true);
    try {
      const res = await fetch(`/api/logs/errors/${resolveId}/resolve`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolveNote }),
      });
      if (!res.ok) {
        toast.error("Failed to resolve");
        return;
      }
      toast.success("Marked resolved");
      setResolveId(null);
      setResolveNote("");
      await refresh();
    } finally {
      setResolving(false);
    }
  }

  function exportCsv() {
    const header = ["Timestamp", "Severity", "Type", "Message", "Resolved"];
    const rows = items.map((r) =>
      [r.createdAt, r.severity, r.errorType, r.message.replace(/"/g, '""'), r.resolved]
        .map((c) => `"${c}"`)
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...rows].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "error-log.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const totalPages = Math.max(1, Math.ceil(total / 50));

  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Error log"
        subtitle={`${total} entries`}
        actions={
          <Button variant="secondary" onClick={exportCsv}>
            Export CSV
          </Button>
        }
      />

      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          placeholder="Search message or type…"
          aria-label="Search errors"
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
          className="h-11 min-w-[200px] flex-1 rounded-full border border-sand/70 bg-bg-card px-4 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
        />
        <select
          value={severity}
          onChange={(e) => {
            setPage(1);
            setSeverity(e.target.value);
          }}
          className="h-11 rounded-full border border-sand/70 bg-bg-card px-4 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
        >
          <option value="all">All severities</option>
          {(["INFO", "WARNING", "CRITICAL"] as ErrorSeverity[]).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={resolved}
          onChange={(e) => {
            setPage(1);
            setResolved(e.target.value);
          }}
          className="h-11 rounded-full border border-sand/70 bg-bg-card px-4 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
        >
          <option value="all">All</option>
          <option value="false">Unresolved</option>
          <option value="true">Resolved</option>
        </select>
      </div>

      <div className="card-surface overflow-hidden rounded-2xl px-2">
        {loading ? (
          <p className="p-6 font-sans text-sm text-text-mid">Loading…</p>
        ) : items.length === 0 ? (
          <p className="p-6 text-center font-sans text-sm text-text-mid">No errors recorded.</p>
        ) : (
          <div className="space-y-2 py-2">
            {items.map((row) => (
              <div key={row.id} className="overflow-hidden rounded-[28px] border border-sand/50 bg-bg-card transition-[border-color,box-shadow] duration-200 hover:border-sand hover:shadow-[0_10px_24px_rgba(68,41,19,0.08)]">
                <div className="flex w-full flex-wrap items-center gap-3 px-5 py-3">
                  <button
                    type="button"
                    onClick={() => setExpanded(expanded === row.id ? null : row.id)}
                    aria-expanded={expanded === row.id}
                    className="flex min-h-[40px] min-w-0 flex-1 flex-wrap items-center gap-3 rounded-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                  >
                    <span className="font-sans text-xs text-text-mid whitespace-nowrap">
                      {formatDate(row.createdAt, "PP p")}
                    </span>
                    {severityBadge(row.severity)}
                    <span className="font-sans text-xs font-medium text-ink">{row.errorType}</span>
                    <span className="min-w-0 flex-1 truncate font-sans text-sm text-text-mid">
                      {row.message}
                    </span>
                  </button>
                  {row.resolved ? (
                    <Badge variant="success" size="sm">
                      Resolved
                    </Badge>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => setResolveId(row.id)}>
                      Resolve
                    </Button>
                  )}
                </div>
                {expanded === row.id && row.stack ? (
                  <pre className="overflow-x-auto border-t border-sand/50 bg-choc/5 px-5 py-3 font-mono text-11px text-text-mid">
                    {row.stack}
                  </pre>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
          Previous
        </Button>
        <span className="font-sans text-xs text-text-mid">
          Page {page} of {totalPages}
        </span>
        <Button
          variant="ghost"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </Button>
      </div>

      <Modal open={!!resolveId} onClose={() => setResolveId(null)} title="Mark as resolved">
        <textarea
          rows={3}
          value={resolveNote}
          onChange={(e) => setResolveNote(e.target.value)}
          placeholder="Resolution notes (optional)"
          aria-label="Resolution notes"
          className="mt-4 w-full rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
        />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setResolveId(null)}>
            Cancel
          </Button>
          <Button loading={resolving} onClick={() => void markResolved()}>
            Confirm
          </Button>
        </div>
      </Modal>
    </div>
  );
}
