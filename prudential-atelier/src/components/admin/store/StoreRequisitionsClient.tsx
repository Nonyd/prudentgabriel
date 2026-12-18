"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { avatarTone, getInitials } from "@/lib/utils";
import { useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/Button";
import { StoreSubnav } from "@/components/admin/store/StoreSubnav";

type ReqRow = {
  id: string;
  ref: string;
  status: string;
  client: string | null;
  orderRef: string | null;
  totalNGN: number;
  sameActorShortCircuit: boolean;
  raisedByName: string | null;
  createdAt: string;
};

export function StoreRequisitionsClient() {
  const search = useSearchParams();
  const fromCost = search.get("fromCost");
  const fundOnly = search.get("fund") === "1";
  const [rows, setRows] = useState<ReqRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [raising, setRaising] = useState(false);

  const load = useCallback(async () => {
    const q = fundOnly ? "?fund=1" : "";
    const res = await fetch(`/api/admin/store/requisitions${q}`);
    if (!res.ok) {
      setError((await res.json()).error ?? "Could not load");
      return;
    }
    setRows(((await res.json()) as { items: ReqRow[] }).items);
  }, [fundOnly]);

  useEffect(() => {
    void load();
  }, [load]);

  const raiseFromCost = async () => {
    if (!fromCost) return;
    setRaising(true);
    const res = await fetch("/api/admin/store/requisitions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ costOfProductionId: fromCost }),
    });
    const data = await res.json();
    setRaising(false);
    if (!res.ok) {
      toast.error(data.error ?? "Could not raise");
      return;
    }
    toast.success(`Raised ${data.item.ref}`);
    window.location.href = `/admin/store/requisitions/${data.item.id}`;
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="calm-ops-label">Store</p>
        <h1 className="font-display text-ink">{fundOnly ? "Awaiting funds" : "Requisitions"}</h1>
        <p className="calm-ops-sub max-w-2xl">
          {fundOnly
            ? "Money to release — open a row to see every line before you fund."
            : "Stock check, accounts, funding, buy, receive. Each step is a record, not an email."}
        </p>
      </div>
      <StoreSubnav />
      <div className="calm-ops-chips">
        <Link
          href="/admin/store/requisitions"
          aria-current={!fundOnly ? "true" : undefined}
          className="calm-ops-chip"
        >
          All
        </Link>
        <Link
          href="/admin/store/requisitions?fund=1"
          aria-current={fundOnly ? "true" : undefined}
          className="calm-ops-chip"
        >
          Awaiting funds
        </Link>
      </div>

      {fromCost ? (
        <div className="calm-ops-card">
          <p className="font-sans text-sm text-text-mid">Raise a requisition from the approved cost of production.</p>
          <Button type="button" className="mt-3" disabled={raising} onClick={() => void raiseFromCost()}>
            {raising ? "Raising…" : "Raise requisition"}
          </Button>
        </div>
      ) : null}

      {error ? <p className="font-sans text-sm text-danger">{error}</p> : null}

      {rows.length === 0 ? (
        <p className="calm-ops-empty">No requisitions here.</p>
      ) : (
        <ul className="calm-ops-list">
          {rows.map((r) => (
            <li key={r.id} className="calm-ops-row" data-clickable="">
              <span className="calm-avatar" data-tone={avatarTone(r.client ?? r.ref)} aria-hidden>
                {r.client ? getInitials(r.client) : "—"}
              </span>
              <div className="min-w-[180px] flex-1 font-sans">
                <Link href={`/admin/store/requisitions/${r.id}`} className="calm-ops-stretch text-base font-medium text-ink">
                  {r.ref}
                  {r.client ? <span className="font-normal text-text-mid"> · {r.client}</span> : null}
                </Link>
                <p className="text-xs text-text-light">
                  {r.orderRef ? `${r.orderRef} · ` : ""}
                  {r.sameActorShortCircuit ? "same person on consecutive steps" : ""}
                </p>
              </div>
              <span className="calm-chip" data-tone={reqTone(r.status)}>
                {humanStatus(r.status)}
              </span>
              <span className="min-w-[110px] text-right font-sans text-sm font-medium tabular-nums text-ink">
                ₦{r.totalNGN.toLocaleString("en-NG")}
              </span>
              <Link
                href={`/admin/store/requisitions/${r.id}/print`}
                className="calm-ops-btn calm-ops-above"
                data-variant="ghost"
                data-size="sm"
              >
                Print
              </Link>
              <span className="pill-chevron" aria-hidden>
                <ChevronRight className="h-4 w-4" />
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function humanStatus(v: string): string {
  const t = v.replace(/_/g, " ").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function reqTone(status: string): "done" | "needs" | "wine" | "neutral" {
  const u = status.toUpperCase();
  if (u.includes("DECLIN") || u.includes("REJECT") || u.includes("CANCEL")) return "wine";
  if (u.includes("RECEIVED") || u.includes("CLOSED") || u.includes("DONE") || u.includes("COMPLETE")) return "done";
  return "needs";
}
