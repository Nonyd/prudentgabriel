"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";
import { avatarTone, formatDate } from "@/lib/utils";

type ActivityRow = {
  id: string;
  createdAt: string;
  userEmail: string | null;
  userRole: string | null;
  impersonatedEmail?: string | null;
  action: string;
  module: string;
  description: string;
  recordId: string | null;
  snapshot?: unknown;
};

export function ActivityLogClient() {
  const searchParams = useSearchParams();
  const [items, setItems] = useState<ActivityRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [module, setModule] = useState(searchParams.get("module") || "all");
  const [action, setAction] = useState(searchParams.get("action") || "all");
  const recordType = searchParams.get("recordType")?.trim() || "";

  const refresh = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page), limit: "50" });
    if (search) params.set("search", search);
    if (module !== "all") params.set("module", module);
    if (action !== "all") params.set("action", action);
    if (recordType) params.set("recordType", recordType);
    const res = await fetch(`/api/logs/activity?${params}`);
    if (!res.ok) {
      toast.error("Failed to load activity logs");
      return;
    }
    const data = (await res.json()) as { items: ActivityRow[]; total: number };
    setItems(data.items);
    setTotal(data.total);
    setLoading(false);
  }, [page, search, module, action, recordType]);

  useEffect(() => {
    const t = setTimeout(() => void refresh(), 300);
    return () => clearTimeout(t);
  }, [refresh]);

  function exportCsv() {
    const header = ["Timestamp", "User", "Role", "Viewed as", "Action", "Module", "Description"];
    const rows = items.map((r) =>
      [
        r.createdAt,
        r.userEmail ?? "",
        r.userRole ?? "",
        r.impersonatedEmail ?? "",
        r.action,
        r.module,
        r.description.replace(/"/g, '""'),
      ].map((c) => `"${c}"`).join(","),
    );
    const blob = new Blob([[header.join(","), ...rows].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "activity-log.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const totalPages = Math.max(1, Math.ceil(total / 50));

  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Activity log"
        subtitle={`${total} entries · read only`}
        actions={
          <Button variant="secondary" onClick={exportCsv}>
            Export CSV
          </Button>
        }
      />

      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          placeholder="Search email or description…"
          aria-label="Search activity"
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
          className="h-11 min-w-[200px] flex-1 rounded-full border border-sand/70 bg-bg-card px-4 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
        />
        <input
          placeholder="Module"
          value={module === "all" ? "" : module}
          onChange={(e) => {
            setPage(1);
            setModule(e.target.value || "all");
          }}
          aria-label="Module"
          className="h-11 w-36 rounded-full border border-sand/70 bg-bg-card px-4 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
        />
        <select
          value={action}
          onChange={(e) => {
            setPage(1);
            setAction(e.target.value);
          }}
          className="h-11 rounded-full border border-sand/70 bg-bg-card px-4 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
        >
          <option value="all">All actions</option>
          {[
            "CREATE",
            "UPDATE",
            "DELETE",
            "STAFF_CLOCK_IN",
            "STAFF_CLOCK_OUT",
            "CLIENT_VIEW_AS_START",
            "CLIENT_VIEW_AS_ACTION",
            "CLIENT_VIEW_AS_END",
          ].map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>

      <div className="card-surface overflow-hidden rounded-2xl px-2">
        {loading ? (
          <p className="p-6 font-sans text-sm text-text-mid">Loading…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="pill-rows w-full min-w-[800px] text-left">
              <thead>
                <tr className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Viewed as</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Module</th>
                  <th className="px-4 py-3">Description</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <tr key={row.id} className="border-b border-sand/60">
                    <td className="px-4 py-3 font-sans text-xs text-text-mid whitespace-nowrap">
                      {formatDate(row.createdAt, "PP p")}
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2">
                        <span className="calm-avatar h-8 w-8 text-11px" data-tone={avatarTone(row.userEmail ?? "-")} aria-hidden>
                          {(row.userEmail ?? "?").slice(0, 1).toUpperCase()}
                        </span>
                        <span className="min-w-0">
                          <span className="block font-sans text-xs text-ink">{row.userEmail ?? "—"}</span>
                          {row.userRole ? (
                            <span className="block font-sans text-10px uppercase text-text-light">{row.userRole}</span>
                          ) : null}
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-3 font-sans text-xs text-text-mid">
                      {row.impersonatedEmail ?? "—"}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="grey" size="sm">
                        {row.action}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-sans text-xs">{row.module}</td>
                    <td className="px-4 py-3 font-sans text-sm text-text-mid">
                      <p>{row.description}</p>
                      {row.snapshot ? (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-xs text-choc">Snapshot</summary>
                          <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap font-mono text-10px text-text-mid">
                            {JSON.stringify(row.snapshot, null, 2)}
                          </pre>
                        </details>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
    </div>
  );
}
