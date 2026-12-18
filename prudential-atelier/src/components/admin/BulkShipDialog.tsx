"use client";

import { useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { Modal } from "@/components/ui/Modal";

export type BulkShipRow = {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  trackingNumber: string | null;
  carrier: string | null;
  /** Plain reason it cannot be shipped, or null when it can. */
  shipBlock: string | null;
};

type Result = {
  shipped: { id: string; orderNumber: string; emailed: boolean }[];
  skipped: { id: string; orderNumber: string | null; reason: string }[];
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Mounted fresh each time it opens, so it never shows an old result. */
export function BulkShipDialog({
  rows,
  onClose,
  onShipped,
}: {
  rows: BulkShipRow[];
  onClose: () => void;
  onShipped: () => void;
}) {
  // The list behind refreshes once orders are shipped; keep showing what was chosen.
  const [chosen] = useState(rows);
  const [fields, setFields] = useState<Record<string, { tracking: string; carrier: string }>>(() =>
    Object.fromEntries(chosen.map((r) => [r.id, { tracking: r.trackingNumber ?? "", carrier: r.carrier ?? "" }])),
  );
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const eligible = chosen.filter((r) => !r.shipBlock);
  const blocked = chosen.filter((r) => r.shipBlock);
  const ready = eligible.filter((r) => fields[r.id]?.tracking.trim());
  const waiting = eligible.length - ready.length;
  const emailed = ready.filter((r) => r.customerEmail);
  const noEmail = ready.length - emailed.length;

  const set = (id: string, key: "tracking" | "carrier", value: string) =>
    setFields((prev) => ({ ...prev, [id]: { ...prev[id]!, [key]: value } }));

  const close = () => {
    if (!busy) onClose();
  };

  const submit = async () => {
    if (busy || ready.length === 0) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/orders/bulk-ship", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          orders: ready.map((r) => ({
            id: r.id,
            trackingNumber: fields[r.id]!.tracking.trim(),
            carrier: fields[r.id]!.carrier.trim() || undefined,
          })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<Result> & { error?: string };
      if (!res.ok || !data.shipped || !data.skipped) {
        toast.error(data.error ?? "Could not mark the orders shipped");
        return;
      }
      setResult({ shipped: data.shipped, skipped: data.skipped });
      onShipped();
    } catch {
      toast.error("No answer from the server. Refresh the list to see what was shipped");
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    const told = result.shipped.filter((s) => s.emailed).length;
    return (
      <Modal open onClose={close} title="Mark shipped" className="max-w-xl">
        <div className="mt-4 space-y-4 font-sans text-sm text-ink" role="status">
          <p className="text-15px">
            {plural(result.shipped.length, "order", "orders")} marked shipped.{" "}
            {told > 0 ? `The shipped email is on its way to ${plural(told, "client", "clients")}.` : "No client was emailed."}
          </p>
          {result.skipped.length > 0 ? (
            <div>
              <p className="font-medium">Not shipped</p>
              <ul className="mt-1 space-y-1">
                {result.skipped.map((s) => (
                  <li key={s.id}>
                    <Link href={`/admin/orders/${s.id}`} className="underline">
                      {s.orderNumber ?? "Order"}
                    </Link>{" "}
                    <span className="text-text-mid">{s.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="flex justify-end">
            <button type="button" className="calm-ops-btn calm-label-tap" onClick={close}>
              Done
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open onClose={close} title="Mark shipped" className="max-w-xl">
      <form
        className="mt-4 space-y-4 font-sans text-sm text-ink"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {eligible.length > 0 ? (
          <>
            <p className="text-text-mid">Each delivery needs a tracking number. The carrier is optional.</p>
            <ul className="space-y-3">
              {eligible.map((r) => (
                <li key={r.id} className="rounded-2xl border border-sand/70 p-3">
                  <p className="font-medium">
                    {r.customerName} <span className="font-normal text-text-mid">{r.orderNumber}</span>
                  </p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <label className="block text-13px text-text-mid">
                      Tracking number
                      <input
                        value={fields[r.id]?.tracking ?? ""}
                        onChange={(e) => set(r.id, "tracking", e.target.value)}
                        maxLength={120}
                        autoComplete="off"
                        disabled={busy}
                        className="calm-ops-field calm-label-tap mt-1 w-full"
                      />
                    </label>
                    <label className="block text-13px text-text-mid">
                      Carrier (optional)
                      <input
                        value={fields[r.id]?.carrier ?? ""}
                        onChange={(e) => set(r.id, "carrier", e.target.value)}
                        maxLength={120}
                        autoComplete="off"
                        disabled={busy}
                        className="calm-ops-field calm-label-tap mt-1 w-full"
                      />
                    </label>
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>None of these orders can be marked shipped yet.</p>
        )}

        {blocked.length > 0 ? (
          <div>
            <p className="font-medium">Left out</p>
            <ul className="mt-1 space-y-1">
              {blocked.map((r) => (
                <li key={r.id}>
                  {r.orderNumber} <span className="text-text-mid">{r.shipBlock}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {eligible.length > 0 ? (
          <div className="rounded-2xl bg-sand/25 px-4 py-3" aria-live="polite">
            <p className="font-medium">
              {plural(emailed.length, "client", "clients")} will be emailed that the order has shipped.
            </p>
            {noEmail > 0 ? <p className="text-text-mid">{plural(noEmail, "order has", "orders have")} no email address.</p> : null}
            {waiting > 0 ? (
              <p className="text-text-mid">
                {plural(waiting, "order", "orders")} without a tracking number will be left as {waiting === 1 ? "it is" : "they are"}.
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="calm-ops-btn calm-label-tap" data-variant="ghost" onClick={close} disabled={busy}>
            {eligible.length > 0 ? "Not now" : "Close"}
          </button>
          {eligible.length > 0 ? (
            <button type="submit" className="calm-ops-btn calm-label-tap" disabled={busy || ready.length === 0} aria-busy={busy || undefined}>
              {busy ? "Marking shipped…" : `Mark ${ready.length} shipped`}
            </button>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}
