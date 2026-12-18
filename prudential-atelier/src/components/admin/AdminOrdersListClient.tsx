"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { OrderStatus, PaymentGateway, PaymentStatus } from "@prisma/client";
import toast from "react-hot-toast";
import { AlertDialog } from "@/components/ui/AlertDialog";
import { BulkShipDialog } from "@/components/admin/BulkShipDialog";
import { orderWhatsAppUrl } from "@/lib/shipping/whatsapp";
import { ChevronRight, Trash2, X } from "lucide-react";
import { avatarTone, getInitials } from "@/lib/utils";

export type AdminOrderListRow = {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  itemCount: number;
  firstItemName: string;
  total: number;
  paymentGateway: PaymentGateway | null;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  createdAt: string;
  trackingNumber: string | null;
  carrier: string | null;
  /** Plain reason a bulk "Mark shipped" would leave this order out, or null. */
  shipBlock: string | null;
};

const GATEWAY_LABEL: Partial<Record<PaymentGateway, string>> = {
  PAYSTACK: "Paystack",
  FLUTTERWAVE: "Flutterwave",
  STRIPE: "Stripe",
  MONNIFY: "Monnify",
  ROLLAPAY: "Rolla Pay",
  BANK_TRANSFER: "Bank transfer",
};

function humanize(v: string): string {
  const s = v.replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

type ChipTone = "done" | "needs" | "wine" | "neutral";

function statusChip(o: AdminOrderListRow): { label: string; tone: ChipTone } {
  if (o.paymentStatus === "PAID" && o.status === "CANCELLED") return { label: "Refund required", tone: "wine" };
  if (o.status === "ABANDONED") return { label: "Abandoned", tone: "neutral" };
  if (o.status === "PENDING" && o.paymentStatus !== "PAID") return { label: "Pending payment", tone: "needs" };
  if (o.status === "DELIVERED") return { label: "Delivered", tone: "done" };
  if (o.status === "CANCELLED" || o.status === "REFUNDED") return { label: humanize(o.status), tone: "neutral" };
  if (o.status === "CONFIRMED" || o.status === "PROCESSING") return { label: humanize(o.status), tone: "needs" };
  return { label: humanize(o.status), tone: "neutral" };
}

function rowTone(o: AdminOrderListRow): string | undefined {
  if (o.status === "ABANDONED") return "quiet";
  if (o.paymentStatus === "PAID" && o.status === "CANCELLED") return "wine";
  if (o.paymentGateway === "BANK_TRANSFER" && o.paymentStatus === "PENDING") return "needs";
  return undefined;
}

type DeleteState = { mode: "single"; id: string; orderNumber: string } | { mode: "bulk"; ids: string[] } | null;

export function AdminOrdersListClient({ orders }: { orders: AdminOrderListRow[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteState, setDeleteState] = useState<DeleteState>(null);
  const [shipOpen, setShipOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const allSelected = orders.length > 0 && orders.every((o) => selected.has(o.id));

  const toggle = (id: string) => {
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };

  const toggleAll = () => {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(orders.map((o) => o.id)));
  };

  const runDelete = async () => {
    if (!deleteState) return;
    setBusy(true);
    try {
      if (deleteState.mode === "single") {
        const res = await fetch(`/api/admin/orders/${deleteState.id}`, { method: "DELETE", credentials: "include" });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          toast.error(data.error ?? "Delete failed");
          return;
        }
        toast.success(`Order ${deleteState.orderNumber} deleted`);
      } else {
        const res = await fetch("/api/admin/orders/bulk-delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ ids: deleteState.ids }),
        });
        const data = (await res.json()) as { error?: string; deleted?: number };
        if (!res.ok) {
          toast.error(data.error ?? "Delete failed");
          return;
        }
        toast.success(`${data.deleted ?? deleteState.ids.length} order(s) deleted`);
      }
      setSelected(new Set());
      setDeleteState(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const bulkCancel = async () => {
    if (selected.size === 0) return;
    const targets = orders.filter(
      (o) =>
        selected.has(o.id) &&
        o.status !== "CANCELLED" &&
        o.status !== "REFUNDED" &&
        (o.status === "PENDING" || o.status === "CONFIRMED" || o.status === "PROCESSING"),
    );
    if (targets.length === 0) {
      toast.error("No cancellable orders in selection");
      return;
    }
    setBusy(true);
    try {
      const results = await Promise.all(
        targets.map((o) =>
          fetch(`/api/admin/orders/${o.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ status: "CANCELLED" }),
          }),
        ),
      );
      if (results.some((r) => !r.ok)) {
        toast.error("Some orders could not be cancelled");
        return;
      }
      toast.success(`${targets.length} order(s) marked cancelled`);
      setSelected(new Set());
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  // In list order. Leaves out anything ticked that is no longer on the page.
  const selectedRows = orders.filter((o) => selected.has(o.id));

  const printLabels = () => {
    if (selectedRows.length === 0) return;
    window.open(`/admin/orders/labels?ids=${selectedRows.map((o) => o.id).join(",")}`, "_blank", "noopener");
  };

  const deleteDescription = useMemo(() => {
    if (deleteState?.mode === "single") {
      return `Permanently delete order ${deleteState.orderNumber}? Line items and payment references will be removed. This cannot be undone.`;
    }
    if (deleteState?.mode === "bulk") {
      return `Permanently delete ${deleteState.ids.length} order(s)? This cannot be undone.`;
    }
    return "";
  }, [deleteState]);

  return (
    <>
      <AlertDialog
        open={deleteState !== null}
        onOpenChange={(o) => !o && setDeleteState(null)}
        title={deleteState?.mode === "bulk" ? "Delete orders" : "Delete order"}
        description={deleteDescription}
        variant="danger"
        confirmLabel={deleteState?.mode === "bulk" ? "Delete selected" : "Delete order"}
        onConfirm={runDelete}
        loading={busy}
      />

      {shipOpen ? (
        <BulkShipDialog
          rows={selectedRows}
          onClose={() => setShipOpen(false)}
          onShipped={() => {
            setSelected(new Set());
            router.refresh();
          }}
        />
      ) : null}

      {orders.length === 0 ? (
        <p className="calm-ops-empty">No orders in this view.</p>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <table className="pill-rows w-full min-w-[760px] text-left font-sans text-sm text-ink">
            <thead className="text-13px text-text-light">
              <tr>
                <th className="w-12 px-3 pb-1 font-normal">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    aria-label="Select all on page"
                    className="h-[18px] w-[18px] cursor-pointer accent-[#442913]"
                  />
                </th>
                <th className="px-3 pb-1 font-normal">Client</th>
                <th className="px-3 pb-1 font-normal">Order</th>
                <th className="hidden px-3 pb-1 font-normal md:table-cell">Placed</th>
                <th className="px-3 pb-1 font-normal">Status</th>
                <th className="hidden px-3 pb-1 font-normal md:table-cell">Payment</th>
                <th className="px-3 pb-1 text-right font-normal">Total</th>
                <th className="px-3 pb-1 font-normal">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const wa = orderWhatsAppUrl(o.customerPhone, o.orderNumber);
                const chip = statusChip(o);
                const tone = rowTone(o);
                const awaitingProof = o.paymentGateway === "BANK_TRANSFER" && o.paymentStatus === "PENDING";
                const href = `/admin/orders/${o.id}`;
                return (
                  <tr
                    key={o.id}
                    className={`pill-clickable cursor-pointer ${tone === "quiet" ? "opacity-70" : ""}`}
                    data-selected={selected.has(o.id) ? "" : undefined}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("a,button,input,label")) return;
                      router.push(href);
                    }}
                  >
                    <td className="rounded-l-full px-3 py-2">
                      <input
                        type="checkbox"
                        checked={selected.has(o.id)}
                        onChange={() => toggle(o.id)}
                        aria-label={`Select ${o.orderNumber}`}
                        className="h-[18px] w-[18px] cursor-pointer accent-[#442913]"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="calm-avatar" data-tone={avatarTone(o.customerName)} aria-hidden>
                          {getInitials(o.customerName) || "G"}
                        </span>
                        <div className="min-w-0">
                          <Link href={href} className="block truncate text-base font-medium text-ink hover:underline">
                            {o.customerName}
                          </Link>
                          <div className="truncate text-xs text-text-light">{o.customerEmail}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="text-text-dark">{o.orderNumber}</div>
                      <div className="max-w-[180px] truncate text-xs text-text-light">
                        {o.itemCount} · {o.firstItemName}
                      </div>
                    </td>
                    <td className="hidden px-3 py-2 text-text-mid md:table-cell">
                      {new Date(o.createdAt).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}
                    </td>
                    <td className="px-3 py-2">
                      <span className="calm-chip" data-tone={chip.tone}>
                        {chip.label}
                      </span>
                    </td>
                    <td className="hidden px-3 py-2 md:table-cell">
                      <div
                        className={
                          o.paymentStatus === "PAID"
                            ? "text-success"
                            : awaitingProof || o.paymentStatus === "FAILED"
                              ? "text-wine"
                              : "text-text-mid"
                        }
                      >
                        {awaitingProof ? "Awaiting proof" : humanize(o.paymentStatus)}
                      </div>
                      <div className="text-xs text-text-light">
                        {o.paymentGateway ? (GATEWAY_LABEL[o.paymentGateway] ?? humanize(o.paymentGateway)) : "—"}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">
                      ₦{Math.round(o.total).toLocaleString("en-NG")}
                    </td>
                    <td className="rounded-r-full px-3 py-2">
                      <div className="flex items-center justify-end gap-1">
                        {awaitingProof ? (
                          <Link href={href} className="calm-ops-btn" data-size="sm">
                            Review proof
                          </Link>
                        ) : null}
                        {wa ? (
                          <a
                            href={wa}
                            target="_blank"
                            rel="noreferrer"
                            className="calm-ops-btn"
                            data-variant="ghost"
                            data-size="sm"
                          >
                            WhatsApp
                          </a>
                        ) : null}
                        <button
                          type="button"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-text-light transition-colors hover:bg-error-soft hover:text-error focus-visible:outline focus-visible:outline-2 focus-visible:outline-wine"
                          aria-label={`Delete ${o.orderNumber}`}
                          title="Delete"
                          onClick={() => setDeleteState({ mode: "single", id: o.id, orderNumber: o.orderNumber })}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                        <Link href={href} aria-label={`Open ${o.orderNumber}`} className="pill-chevron">
                          <ChevronRight className="h-4 w-4" aria-hidden />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selected.size > 0 ? (
        <div className="calm-ops-bulkbar" role="region" aria-label="Selected orders">
          <span className="mr-2">{selected.size} selected</span>
          <button type="button" className="calm-label-tap" disabled={busy} onClick={printLabels}>
            Print labels
          </button>
          <button
            type="button"
            className="calm-label-tap"
            disabled={busy}
            data-variant="gold"
            onClick={() => setShipOpen(true)}
          >
            Mark shipped
          </button>
          <button type="button" className="calm-label-tap" disabled={busy} onClick={() => void bulkCancel()}>
            Mark cancelled
          </button>
          <button
            type="button"
            className="calm-label-tap"
            disabled={busy}
            data-variant="danger"
            onClick={() => setDeleteState({ mode: "bulk", ids: Array.from(selected) })}
          >
            Delete selected
          </button>
          <button type="button" className="calm-label-tap" aria-label="Clear selection" onClick={() => setSelected(new Set())}>
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ) : null}
    </>
  );
}
