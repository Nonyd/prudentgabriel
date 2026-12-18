"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatQty } from "@/lib/store/qty";
import { StoreSubnav } from "@/components/admin/store/StoreSubnav";
import { IssuedBars, RunningLow } from "@/components/admin/store/StoreMorningPanels";
import type { IssuedChart, LowItem } from "@/lib/store/morning-stats";

type Need = { kind: "short" | "overissued" | "unlisted" | "bom_short"; label: string; detail: string; itemId?: string };
type ItemRow = {
  id: string;
  name: string;
  unit: string;
  onHand: number;
  storeLine: string;
  unitCost: number | null;
};
type Category = { id: string; name: string; items: ItemRow[] };
type Yesterday = {
  id: string;
  delta: number;
  reason: string;
  createdAt: string;
  itemName: string;
  unit: string;
  actorName: string;
  takenByName: string | null;
  approvedByName: string | null;
  receivedByName: string | null;
  client: string | null;
  orderRef: string | null;
  ref: string | null;
  note: string | null;
};

type View = {
  book: { dayOne: string | null; lockedAt: string | null };
  categories: Category[];
  yesterday: Yesterday[];
  needs: Need[];
  needsSource?: string;
  issuedChart: IssuedChart;
  runningLow: LowItem[];
};

const NEED_LABEL: Record<Need["kind"], string> = {
  short: "Short",
  overissued: "Over-issued",
  unlisted: "Not on the catalogue",
  bom_short: "Material list short",
};

function fmtWhen(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

export function StoreMorningClient() {
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/admin/store/morning")
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json()).error ?? "Could not open the book");
        setView((await res.json()) as View);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not open the book"));
  }, []);

  const allItems = view ? view.categories.flatMap((c) => c.items) : [];
  const itemCount = allItems.length;
  const storeValue = allItems.reduce((sum, i) => sum + (i.unitCost != null && i.onHand > 0 ? i.onHand * i.unitCost : 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-ink">Store · morning</h1>
        <p className="calm-ops-sub max-w-2xl">
          What is on the shelf, what moved yesterday, and which orders need materials the store does not have.
          The house buys just in time, so nothing has a set reorder level: running low is worked out from what the
          workroom is using.
        </p>
      </div>
      <StoreSubnav />

      {error ? <p className="font-sans text-sm text-danger">{error}</p> : null}
      {!view && !error ? <p className="font-sans text-sm text-text-mid">Opening the book…</p> : null}

      {view ? (
        <>
          <p className="font-sans text-xs text-text-light">
            {view.book.dayOne
              ? `Day one ${new Date(view.book.dayOne).toLocaleDateString("en-GB", { dateStyle: "medium" })}`
              : "Day one is not locked — run the opening count before treating this as the live book."}
          </p>

          <div className="calm-ops-kpis">
            <div className="calm-ops-kpi">
              <span className="calm-ops-kpi-label">Needed, not in the store</span>
              <span className="calm-ops-kpi-value" data-tone={view.needs.length > 0 ? "wine" : "done"}>
                {view.needs.length}
              </span>
            </div>
            <div className="calm-ops-kpi">
              <span className="calm-ops-kpi-label">Movements yesterday</span>
              <span className="calm-ops-kpi-value">{view.yesterday.length}</span>
            </div>
            <div className="calm-ops-kpi">
              <span className="calm-ops-kpi-label">Running low</span>
              <span className="calm-ops-kpi-value" data-tone={view.runningLow.length > 0 ? "wine" : "done"}>
                {view.runningLow.length}
              </span>
            </div>
            <div className="calm-ops-kpi">
              <span className="calm-ops-kpi-label">Store value at cost</span>
              <span className="calm-ops-kpi-value">₦{Math.round(storeValue).toLocaleString("en-NG")}</span>
              <span className="calm-ops-kpi-note">Items with a unit cost only</span>
            </div>
          </div>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
            <IssuedBars chart={view.issuedChart} />
            <RunningLow items={view.runningLow} />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
          <section className="calm-ops-card" data-accent={view.needs.length > 0 ? "gold" : undefined}>
            <h2 className="calm-ops-h2">Needed and not in the store</h2>
            <p className="mt-1 font-sans text-sm text-text-mid">
              {view.needsSource ??
                "This is the useful signal — an order that needs materials we do not have — not a reorder level."}
            </p>
            {view.needs.length === 0 ? (
              <p className="mt-3 font-sans text-sm text-text-mid">
                Nothing outstanding against the lists we can see. An empty panel is not a full shelf — pieces without
                a material list never appear here.
              </p>
            ) : (
              <ul className="mt-3 space-y-2 font-sans text-sm">
                {view.needs.map((n, i) => (
                  <li key={`${n.kind}-${n.label}-${i}`} className="rounded-2xl border border-sand/70 px-4 py-3">
                    <span className="calm-chip" data-tone={n.kind === "overissued" ? "wine" : "needs"}>
                      {NEED_LABEL[n.kind] ?? n.kind}
                    </span>
                    <p className="mt-2 font-medium text-ink">{n.label}</p>
                    <p className="text-text-mid">{n.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="calm-ops-card">
            <h2 className="calm-ops-h2">Yesterday</h2>
            {view.yesterday.length === 0 ? (
              <p className="mt-3 font-sans text-sm text-text-mid">Nothing moved yesterday.</p>
            ) : (
              <ul className="mt-3 divide-y divide-sand font-sans text-sm">
                {view.yesterday.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                    <span>
                      <span className="calm-tag mr-1 align-middle">{m.reason}</span>{" "}
                      {formatQty(m.delta, m.unit)} {m.itemName}
                      {m.client ? ` · ${m.client}` : ""}
                      {m.ref ? (
                        <>
                          {" "}
                          ·{" "}
                          <Link href={`/admin/store/issues/${encodeURIComponent(m.ref)}/print`} className="text-choc underline">
                            {m.ref}
                          </Link>
                        </>
                      ) : null}
                    </span>
                    <span className="text-xs text-text-light">{fmtWhen(m.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          </div>

          <section className="calm-ops-card">
            <h2 className="calm-ops-h2">On hand</h2>
            <p className="mt-1 font-sans text-13px text-text-mid">
              {itemCount} {itemCount === 1 ? "item" : "items"} on the catalogue
            </p>
            {view.categories.every((c) => c.items.length === 0) ? (
              <p className="mt-3 font-sans text-sm text-text-mid">
                Nothing on the catalogue yet.{" "}
                <Link href="/admin/store/items" className="text-choc underline">
                  Add items
                </Link>{" "}
                then{" "}
                <Link href="/admin/store/opening" className="text-choc underline">
                  count from scratch
                </Link>
                .
              </p>
            ) : (
              <div className="mt-4 space-y-6">
                {view.categories.map((cat) => (
                  <div key={cat.id}>
                    <h3 className="calm-ops-label">
                      {cat.name}
                    </h3>
                    {cat.items.length === 0 ? (
                      <p className="mt-1 font-sans text-sm text-text-mid">No items.</p>
                    ) : (
                      <table className="mt-2 w-full border-collapse font-sans text-sm">
                        <thead>
                          <tr className="border-b border-sand text-left text-13px text-text-light">
                            <th className="py-2 pr-3">Item</th>
                            <th className="py-2 pr-3 text-right">On hand</th>
                            <th className="py-2 text-right">Unit cost</th>
                          </tr>
                        </thead>
                        <tbody>
                          {cat.items.map((item) => (
                            <tr key={item.id} className="border-b border-sand last:border-0">
                              <td className="py-2 pr-3">
                                {item.name}
                                {item.storeLine === "SHARED" ? null : (
                                  <span className="calm-tag ml-2 align-middle">{item.storeLine}</span>
                                )}
                              </td>
                              <td
                                className={`py-2 pr-3 text-right tabular-nums ${item.onHand < 0 ? "text-warning" : ""}`}
                              >
                                {formatQty(item.onHand, item.unit)}
                              </td>
                              <td className="py-2 text-right tabular-nums text-text-mid">
                                {item.unitCost == null ? "—" : item.unitCost.toLocaleString("en-NG")}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

        </>
      ) : null}
    </div>
  );
}
