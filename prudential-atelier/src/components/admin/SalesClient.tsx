"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Pencil, Play, Square, Trash2, X } from "lucide-react";
import { AlertDialog as ConfirmDialog } from "@/components/ui/AlertDialog";

export type SaleRow = {
  id: string;
  name: string;
  percentOff: number;
  startsAt: string;
  endsAt: string;
  status: "SCHEDULED" | "LIVE" | "ENDED";
  products: Array<{ productId: string; percentOff: number; name: string }>;
};

export type SaleCatalogProduct = {
  id: string;
  name: string;
  category: string;
  isPublished: boolean;
  isOnSale: boolean;
  image: string | null;
  minPriceNGN: number;
};

const LAGOS = "Africa/Lagos";
/** Lagos has no daylight saving: always UTC+1. */
const LAGOS_OFFSET = "+01:00";

function toLagosInput(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: LAGOS,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

function fromLagosInput(v: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  const d = new Date(`${v}:00${LAGOS_OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function fmtLagos(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: LAGOS,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
const salePrice = (price: number, pct: number) => Math.round((price * (100 - pct)) / 100);

function StatusBadge({ status }: { status: SaleRow["status"] }) {
  const map = {
    SCHEDULED: ["Scheduled", "bg-amber-50 text-amber-800 border-amber-200"],
    LIVE: ["Live now", "bg-emerald-50 text-emerald-800 border-emerald-200"],
    ENDED: ["Ended", "bg-bg-page text-text-mid border-sand"],
  } as const;
  const [label, cls] = map[status];
  return <span className={`border px-2 py-0.5 font-body text-10px uppercase tracking-wide ${cls}`}>{label}</span>;
}

type Draft = {
  id: string | null;
  status: SaleRow["status"] | null;
  name: string;
  percentOff: number;
  startsAt: string;
  endsAt: string;
  picked: Map<string, number>;
};

function emptyDraft(): Draft {
  const start = new Date();
  start.setDate(start.getDate() + 1);
  const ymd = toLagosInput(start.toISOString()).slice(0, 10);
  return {
    id: null,
    status: null,
    name: "",
    percentOff: 20,
    startsAt: `${ymd}T00:00`,
    endsAt: `${ymd}T23:59`,
    picked: new Map(),
  };
}

export function SalesClient({ sales, catalog }: { sales: SaleRow[]; catalog: SaleCatalogProduct[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<{ kind: "end" | "delete"; sale: SaleRow } | null>(null);

  async function act(sale: SaleRow, action: "start" | "end") {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/sales/${sale.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) toast.error(j.error ?? "Failed");
      else {
        toast.success(action === "start" ? "Sale is live" : "Sale ended. Old prices are back.");
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove(sale: SaleRow) {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/sales/${sale.id}`, { method: "DELETE" });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) toast.error(j.error ?? "Delete failed");
      else {
        toast.success("Sale deleted");
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  if (draft) {
    return (
      <SaleEditor
        draft={draft}
        catalog={catalog}
        onCancel={() => setDraft(null)}
        onSaved={() => {
          setDraft(null);
          router.refresh();
        }}
      />
    );
  }

  return (
    <div className="mt-8 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <p className="font-body text-13px text-text-mid">
          {sales.filter((s) => s.status === "LIVE").length} live · {sales.filter((s) => s.status === "SCHEDULED").length}{" "}
          scheduled
        </p>
        <button
          type="button"
          onClick={() => setDraft(emptyDraft())}
          className="bg-[#37392d] px-5 py-2 font-body text-xs uppercase text-white"
        >
          New sale
        </button>
      </div>

      {sales.length === 0 ? (
        <div className="border border-dashed border-sand p-10 text-center font-body text-sm text-text-mid">
          No sales yet. Create one, choose the products, and set when it starts and ends.
        </div>
      ) : (
        <ul className="space-y-3">
          {sales.map((s) => {
            const pcts = s.products.map((p) => p.percentOff);
            const max = pcts.length ? Math.max(...pcts) : s.percentOff;
            const min = pcts.length ? Math.min(...pcts) : s.percentOff;
            return (
              <li key={s.id} className="border border-sand bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg text-ink">{s.name}</h2>
                      <StatusBadge status={s.status} />
                    </div>
                    <p className="mt-1 font-body text-13px text-text-mid">
                      {fmtLagos(s.startsAt)} → {fmtLagos(s.endsAt)}
                    </p>
                    <p className="mt-1 font-body text-13px text-ink">
                      {s.products.length} product{s.products.length === 1 ? "" : "s"} ·{" "}
                      {min === max ? `${max}% off` : `${min}–${max}% off`}
                    </p>
                    <p className="mt-1 line-clamp-1 font-body text-xs text-text-light">
                      {s.products.map((p) => p.name).join(", ")}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {s.status !== "ENDED" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setDraft({
                            id: s.id,
                            status: s.status,
                            name: s.name,
                            percentOff: s.percentOff,
                            startsAt: toLagosInput(s.startsAt),
                            endsAt: toLagosInput(s.endsAt),
                            picked: new Map(s.products.map((p) => [p.productId, p.percentOff])),
                          })
                        }
                        className="inline-flex items-center gap-1 border border-sand px-3 py-1.5 font-body text-11px uppercase"
                      >
                        <Pencil size={12} /> Edit
                      </button>
                    ) : null}
                    {s.status === "SCHEDULED" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void act(s, "start")}
                        className="inline-flex items-center gap-1 border border-sand px-3 py-1.5 font-body text-11px uppercase"
                      >
                        <Play size={12} /> Start now
                      </button>
                    ) : null}
                    {s.status === "LIVE" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirm({ kind: "end", sale: s })}
                        className="inline-flex items-center gap-1 border border-sand px-3 py-1.5 font-body text-11px uppercase"
                      >
                        <Square size={12} /> End now
                      </button>
                    ) : null}
                    {s.status !== "LIVE" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirm({ kind: "delete", sale: s })}
                        className="inline-flex items-center gap-1 border border-sand px-3 py-1.5 font-body text-11px uppercase text-error"
                        aria-label={`Delete ${s.name}`}
                      >
                        <Trash2 size={12} />
                      </button>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={confirm != null}
        onOpenChange={(o) => {
          if (!o) setConfirm(null);
        }}
        title={confirm?.kind === "end" ? "End this sale now?" : "Delete this sale?"}
        description={
          confirm?.kind === "end"
            ? `“${confirm.sale.name}” stops now and every product goes back to its old price.`
            : `“${confirm?.sale.name ?? ""}” will be removed. Prices are not touched.`
        }
        confirmLabel={confirm?.kind === "end" ? "End sale" : "Delete"}
        onConfirm={() => {
          const c = confirm;
          setConfirm(null);
          if (!c) return;
          if (c.kind === "end") void act(c.sale, "end");
          else void remove(c.sale);
        }}
      />
    </div>
  );
}

function SaleEditor({
  draft: initial,
  catalog,
  onCancel,
  onSaved,
}: {
  draft: Draft;
  catalog: SaleCatalogProduct[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [d, setD] = useState<Draft>(initial);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [onlyPicked, setOnlyPicked] = useState(false);
  const [saving, setSaving] = useState(false);
  const live = d.status === "LIVE";

  const categories = useMemo(
    () => Array.from(new Set(catalog.map((p) => p.category))).sort(),
    [catalog],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((p) => {
      if (onlyPicked && !d.picked.has(p.id)) return false;
      if (category && p.category !== category) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [catalog, search, category, onlyPicked, d.picked]);

  const setPicked = (fn: (m: Map<string, number>) => void) =>
    setD((prev) => {
      const m = new Map(prev.picked);
      fn(m);
      return { ...prev, picked: m };
    });

  const allVisiblePicked = visible.length > 0 && visible.every((p) => d.picked.has(p.id));

  async function save() {
    const startsAt = fromLagosInput(d.startsAt);
    const endsAt = fromLagosInput(d.endsAt);
    if (!d.name.trim()) return toast.error("Give the sale a name");
    if (!startsAt || !endsAt) return toast.error("Set the start and end date and time");
    if (endsAt <= startsAt) return toast.error("The sale must end after it starts");
    if (d.picked.size === 0) return toast.error("Choose at least one product");
    const bad = Array.from(d.picked.values()).find((v) => !(v >= 1 && v <= 90));
    if (bad !== undefined) return toast.error("Each product needs between 1% and 90% off");

    setSaving(true);
    try {
      const res = await fetch(d.id ? `/api/admin/sales/${d.id}` : "/api/admin/sales", {
        method: d.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: d.name.trim(),
          percentOff: d.percentOff,
          startsAt: startsAt.toISOString(),
          endsAt: endsAt.toISOString(),
          products: Array.from(d.picked.entries()).map(([productId, percentOff]) => ({ productId, percentOff })),
        }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string; status?: string };
      if (!res.ok) {
        toast.error(j.error ?? "Could not save the sale");
        return;
      }
      toast.success(j.status === "LIVE" ? "Saved. The sale is live." : "Sale saved");
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-8 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-xl text-ink">{d.id ? "Edit sale" : "New sale"}</h2>
        <button type="button" onClick={onCancel} className="text-charcoal hover:text-ink" aria-label="Close">
          <X size={20} />
        </button>
      </div>

      {live ? (
        <p className="border border-emerald-200 bg-emerald-50 p-3 font-body text-13px text-emerald-900">
          This sale is live. Changes apply to the shop as soon as you save. The start time can no longer change.
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <label className="font-body text-11px uppercase text-text-mid" htmlFor="sale-name">
            Name
          </label>
          <input
            id="sale-name"
            value={d.name}
            onChange={(e) => setD({ ...d, name: e.target.value })}
            placeholder="End-of-Year Sale"
            className="mt-1 w-full border border-sand px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="font-body text-11px uppercase text-text-mid" htmlFor="sale-start">
            Starts (Lagos time)
          </label>
          <input
            id="sale-start"
            type="datetime-local"
            value={d.startsAt}
            disabled={live}
            onChange={(e) => setD({ ...d, startsAt: e.target.value })}
            className="mt-1 w-full border border-sand px-3 py-2 text-sm disabled:bg-bg-page"
          />
        </div>
        <div>
          <label className="font-body text-11px uppercase text-text-mid" htmlFor="sale-end">
            Ends (Lagos time)
          </label>
          <input
            id="sale-end"
            type="datetime-local"
            value={d.endsAt}
            onChange={(e) => setD({ ...d, endsAt: e.target.value })}
            className="mt-1 w-full border border-sand px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="font-body text-11px uppercase text-text-mid" htmlFor="sale-pct">
            % off for products you pick
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id="sale-pct"
              type="number"
              min={1}
              max={90}
              value={d.percentOff}
              onChange={(e) => setD({ ...d, percentOff: Number(e.target.value) })}
              className="w-28 border border-sand px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={d.picked.size === 0}
              onClick={() =>
                setPicked((m) => {
                  for (const k of Array.from(m.keys())) m.set(k, d.percentOff);
                })
              }
              className="border border-sand px-3 py-2 font-body text-11px uppercase disabled:opacity-40"
            >
              Apply to all chosen
            </button>
          </div>
        </div>
      </div>

      <div className="border border-sand bg-white">
        <div className="flex flex-wrap items-center gap-3 border-b border-sand p-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products"
            className="min-w-[180px] flex-1 border border-sand px-3 py-2 text-sm"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="border border-sand px-3 py-2 text-sm"
            aria-label="Category"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 font-body text-13px">
            <input type="checkbox" checked={onlyPicked} onChange={(e) => setOnlyPicked(e.target.checked)} />
            Chosen only
          </label>
          <span className="ml-auto font-body text-13px text-ink">{d.picked.size} chosen</span>
        </div>

        <div className="flex items-center gap-3 border-b border-sand px-3 py-2">
          <label className="flex items-center gap-2 font-body text-11px uppercase text-text-mid">
            <input
              type="checkbox"
              checked={allVisiblePicked}
              onChange={() =>
                setPicked((m) => {
                  if (allVisiblePicked) for (const p of visible) m.delete(p.id);
                  else for (const p of visible) if (!m.has(p.id)) m.set(p.id, d.percentOff);
                })
              }
            />
            Select all shown ({visible.length})
          </label>
        </div>

        <ul className="max-h-[60vh] divide-y divide-sand overflow-y-auto">
          {visible.map((p) => {
            const pct = d.picked.get(p.id);
            const picked = pct !== undefined;
            return (
              <li key={p.id} className={`flex items-center gap-3 px-3 py-2 ${picked ? "bg-[#f7f5ef]" : ""}`}>
                <input
                  type="checkbox"
                  checked={picked}
                  aria-label={`Choose ${p.name}`}
                  onChange={() =>
                    setPicked((m) => {
                      if (m.has(p.id)) m.delete(p.id);
                      else m.set(p.id, d.percentOff);
                    })
                  }
                />
                {p.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- admin thumbnail
                  <img src={p.image} alt="" className="h-12 w-10 shrink-0 object-cover" />
                ) : (
                  <div className="h-12 w-10 shrink-0 bg-bg-page" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-body text-sm text-ink">{p.name}</p>
                  <p className="font-body text-xs text-text-light">
                    {p.category}
                    {!p.isPublished ? " · hidden from shop" : ""}
                    {p.isOnSale && !picked ? " · already marked on sale" : ""}
                  </p>
                </div>
                <div className="text-right font-body text-13px">
                  {picked ? (
                    <>
                      <span className="text-text-light line-through">{naira(p.minPriceNGN)}</span>{" "}
                      <span className="text-ink">{naira(salePrice(p.minPriceNGN, pct))}</span>
                    </>
                  ) : (
                    <span className="text-text-mid">{naira(p.minPriceNGN)}</span>
                  )}
                </div>
                <div className="flex w-24 items-center justify-end gap-1">
                  {picked ? (
                    <>
                      <input
                        type="number"
                        min={1}
                        max={90}
                        value={pct}
                        aria-label={`% off ${p.name}`}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setPicked((m) => m.set(p.id, v));
                        }}
                        className="w-16 border border-sand px-2 py-1 text-right text-sm"
                      />
                      <span className="font-body text-xs text-text-mid">%</span>
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
          {visible.length === 0 ? (
            <li className="p-6 text-center font-body text-sm text-text-mid">No products match.</li>
          ) : null}
        </ul>
      </div>

      <p className="font-body text-xs text-text-light">
        Prices shown are each product&apos;s lowest size. Every size gets the same % off. While a product is in a
        sale, its sale prices in the product form belong to the sale and are put back when it ends.
      </p>

      <div className="flex justify-end gap-2 border-t border-sand pt-4">
        <button type="button" onClick={onCancel} className="border border-sand px-6 py-2 text-xs uppercase">
          Cancel
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void save()}
          className="bg-[#37392d] px-6 py-2 text-xs uppercase text-white disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save sale"}
        </button>
      </div>
    </div>
  );
}
