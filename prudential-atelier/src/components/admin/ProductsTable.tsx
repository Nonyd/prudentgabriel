"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ProductType } from "@prisma/client";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils";
import { ProductCascadeDialog } from "@/components/admin/ProductCascadeDialog";
import { cascadeDialogCopy, type ProductCascadePreview } from "@/lib/product-cascade-copy";
import { Toggle } from "@/components/ui/Toggle";
import { LayoutGrid, List } from "lucide-react";
import {
  CalmChip,
  CalmFilters,
  CalmSearch,
  calmBtnSecondary,
  calmBtnSmall,
} from "@/components/admin/calm/CalmKit";

export type ProductRow = {
  id: string;
  name: string;
  slug: string;
  category: string;
  type: ProductType;
  isPublished: boolean;
  isFeatured: boolean;
  isNewArrival: boolean;
  displayOrder: number;
  basePriceNGN: number;
  defaultVariantId: string | null;
  primaryImage: string | null;
  variantCount: number;
  minPriceNGN: number;
  orderItemsCount: number;
};

type ProductsTableProps = {
  items: ProductRow[];
  page: number;
  total: number;
  perPage: number;
  search: string;
  category: string;
  type: string;
  published: string;
  needsPrice: string;
  aisle?: string;
  reorderMode?: boolean;
  canReorder?: boolean;
};

type DeleteState =
  | { mode: "single"; id: string; name: string }
  | { mode: "bulk"; ids: string[] }
  | null;

function formatNGN(n: number) {
  return `₦${Math.round(n).toLocaleString("en-NG")}`;
}

export function ProductsTable({
  items: initialItems,
  page,
  total,
  perPage,
  search: initialSearch,
  category,
  type,
  published,
  needsPrice,
  aisle = "",
  reorderMode = false,
  canReorder = false,
}: ProductsTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState(initialSearch);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteState, setDeleteState] = useState<DeleteState>(null);
  const [deletePreview, setDeletePreview] = useState<ProductCascadePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [editingPrice, setEditingPrice] = useState<Record<string, string>>({});
  const [categories, setCategories] = useState<Array<{ slug: string; label: string }>>([]);
  const [rows, setRows] = useState(initialItems);
  const [dragId, setDragId] = useState<string | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [view, setView] = useState<"grid" | "list">("grid");
  const showGrid = view === "grid" && !reorderMode;
  const statusFilter = needsPrice === "true" ? "needs-price" : published === "true" ? "true" : published === "false" ? "false" : "";
  const setStatusFilter = (v: string) => {
    if (v === "needs-price") pushFilters({ published: "", needsPrice: "true" });
    else pushFilters({ published: v, needsPrice: "" });
  };

  useEffect(() => {
    setRows(initialItems);
  }, [initialItems]);

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  useEffect(() => {
    void fetch("/api/admin/shop-categories", { credentials: "include" })
      .then((res) => res.json())
      .then((data: { items?: Array<{ slug: string; label: string }> }) => {
        setCategories(data.items ?? []);
      })
      .catch(() => {
        setCategories([]);
      });
  }, []);

  const pushFilters = useCallback(
    (next: Record<string, string>) => {
      const p = new URLSearchParams(params.toString());
      Object.entries(next).forEach(([k, v]) => {
        if (!v) p.delete(k);
        else p.set(k, v);
      });
      p.set("page", "1");
      startTransition(() => {
        router.push(`${pathname}?${p.toString()}`);
      });
    },
    [params, pathname, router],
  );

  useEffect(() => {
    const t = setTimeout(() => {
      if (search === initialSearch) return;
      pushFilters({ search });
    }, 300);
    return () => clearTimeout(t);
  }, [search, initialSearch, pushFilters]);

  const totalPages = Math.max(1, Math.ceil(total / perPage));

  const patchProduct = async (id: string, body: Record<string, boolean>) => {
    const res = await fetch(`/api/admin/products/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      toast.error("Update failed");
      return;
    }
    router.refresh();
  };

  const saveInlinePrice = async (product: ProductRow, inputValue: string) => {
    if (product.variantCount > 1) {
      toast.error("This product has per-size prices. Edit them in the product form.");
      return;
    }
    const parsed = Number(inputValue.replace(/[^0-9.]/g, ""));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error("Enter a valid price");
      return;
    }
    const res = await fetch(`/api/admin/products/${product.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        basePriceNGN: parsed,
        variantId: product.defaultVariantId,
      }),
    });
    if (!res.ok) {
      let message = "Failed to save price";
      try {
        const data = (await res.json()) as { error?: string };
        if (typeof data.error === "string" && data.error.trim()) message = data.error;
      } catch {
        /* keep default */
      }
      toast.error(message);
      return;
    }
    toast.success("Price saved");
    router.refresh();
  };

  const openDelete = async (next: NonNullable<DeleteState>) => {
    setDeleteState(next);
    setDeletePreview(null);
    setDeleteError(null);
    setPreviewLoading(true);
    try {
      const ids = next.mode === "single" ? [next.id] : next.ids;
      const res = await fetch("/api/admin/products/cascade/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ ids }),
      });
      const data = (await res.json()) as ProductCascadePreview & { error?: string };
      if (!res.ok) {
        setDeleteError(data.error ?? "Could not check what is attached");
        return;
      }
      setDeletePreview(data);
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "Could not check what is attached");
    } finally {
      setPreviewLoading(false);
    }
  };

  const runDelete = async (confirmation?: string) => {
    if (!deleteState) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const ids = deleteState.mode === "single" ? [deleteState.id] : deleteState.ids;
      const res = await fetch("/api/admin/products/cascade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ ids, confirmation }),
      });
      let data: { error?: string; deleted?: number } = {};
      try {
        data = (await res.json()) as { error?: string; deleted?: number };
      } catch {
        data = {};
      }
      if (!res.ok) {
        setDeleteError(data.error ?? "Delete failed");
        return;
      }
      toast.success(
        deleteState.mode === "single"
          ? "Product deleted"
          : `${data.deleted ?? ids.length} products deleted`,
      );
      setSelected(new Set());
      setDeleteState(null);
      setDeletePreview(null);
      router.refresh();
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setIsDeleting(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };

  const allVisibleSelected = rows.length > 0 && rows.every((p) => selected.has(p.id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelected(new Set());
      return;
    }
    setSelected(new Set(rows.map((p) => p.id)));
  };

  const persistOrder = async (ordered: ProductRow[]) => {
    setSavingOrder(true);
    try {
      const res = await fetch("/api/admin/products/reorder", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ orderedIds: ordered.map((p) => p.id) }),
      });
      if (!res.ok) {
        toast.error("Could not save order");
        setRows(initialItems);
        return;
      }
      toast.success("Aisle order saved");
      router.refresh();
    } finally {
      setSavingOrder(false);
    }
  };

  const onDropRow = (targetId: string) => {
    if (!reorderMode || !dragId || dragId === targetId || savingOrder) {
      setDragId(null);
      return;
    }
    const from = rows.findIndex((r) => r.id === dragId);
    const to = rows.findIndex((r) => r.id === targetId);
    setDragId(null);
    if (from < 0 || to < 0) return;
    const next = [...rows];
    const [moved] = next.splice(from, 1);
    if (!moved) return;
    next.splice(to, 0, moved);
    setRows(next);
    void persistOrder(next);
  };

  const bulkPatch = async (body: Record<string, boolean>) => {
    if (selected.size === 0) return;
    const results = await Promise.all(
      Array.from(selected).map((id) =>
        fetch(`/api/admin/products/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
      ),
    );
    if (results.some((r) => !r.ok)) {
      toast.error("Some updates failed");
      return;
    }
    toast.success("Products updated");
    setSelected(new Set());
    router.refresh();
  };

  return (
    <div className="space-y-4">
      <ProductCascadeDialog
        open={deleteState !== null}
        copy={deletePreview ? cascadeDialogCopy(deletePreview) : null}
        loadingPreview={previewLoading}
        submitting={isDeleting}
        error={deleteError}
        onOpenChange={(o) => {
          if (!o) {
            setDeleteState(null);
            setDeletePreview(null);
            setDeleteError(null);
          }
        }}
        onConfirm={(confirmation) => void runDelete(confirmation)}
      />

      <div className="flex flex-wrap items-center gap-3">
        <CalmSearch value={search} onChange={setSearch} placeholder="Name or slug" />
        <CalmFilters
          label="Show products"
          options={[
            { id: "", label: "All" },
            { id: "true", label: "Live" },
            { id: "false", label: "Draft" },
            { id: "needs-price", label: "Needs a price" },
          ]}
          value={statusFilter}
          onChange={setStatusFilter}
        />
        <div className="ml-auto inline-flex rounded-full border border-sand bg-bg-card p-1" role="group" aria-label="View">
          <button
            type="button"
            aria-pressed={view === "grid"}
            disabled={reorderMode}
            onClick={() => setView("grid")}
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors disabled:opacity-40",
              view === "grid" && !reorderMode ? "bg-choc text-cream" : "text-text-mid hover:text-ink",
            )}
          >
            <LayoutGrid className="h-4 w-4" aria-hidden />
            <span className="sr-only">Pictures</span>
          </button>
          <button
            type="button"
            aria-pressed={view === "list" || reorderMode}
            onClick={() => setView("list")}
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors",
              view === "list" || reorderMode ? "bg-choc text-cream" : "text-text-mid hover:text-ink",
            )}
          >
            <List className="h-4 w-4" aria-hidden />
            <span className="sr-only">List with switches</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Category"
          value={category}
          onChange={(e) => pushFilters({ category: e.target.value, aisle: "" })}
          className="min-h-[38px] rounded-full border border-sand bg-bg-card px-3 font-sans text-13px text-ink"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Type"
          value={type}
          onChange={(e) => pushFilters({ type: e.target.value, aisle: "", reorder: "" })}
          className="min-h-[38px] rounded-full border border-sand bg-bg-card px-3 font-sans text-13px text-ink"
        >
          <option value="">All types</option>
          <option value="RTW">RTW</option>
          <option value="BESPOKE">Bespoke</option>
        </select>
        <select
          aria-label="Aisle"
          value={aisle}
          onChange={(e) =>
            pushFilters({
              aisle: e.target.value,
              type: e.target.value === "rtw" ? "" : type,
              category: e.target.value === "rtw" ? "" : category,
            })
          }
          className="min-h-[38px] rounded-full border border-sand bg-bg-card px-3 font-sans text-13px text-ink"
        >
          <option value="">All aisles</option>
          <option value="rtw">Ready to wear (/rtw)</option>
        </select>
        {canReorder ? (
          <button
            type="button"
            onClick={() => {
              if (reorderMode) {
                pushFilters({ reorder: "" });
                return;
              }
              pushFilters({
                reorder: "1",
                aisle: aisle || "rtw",
                type: "",
                category: aisle === "rtw" || !category ? "" : category,
              });
            }}
            aria-pressed={reorderMode}
            className={cn(
              "calm-catalogue-filter inline-flex min-h-[38px] items-center rounded-full border px-4 font-sans text-13px",
              reorderMode ? "border-choc bg-choc text-cream" : "border-sand bg-bg-card text-ink hover:border-nut",
            )}
          >
            {reorderMode ? "Done reordering" : "Reorder aisle"}
          </button>
        ) : null}
      </div>

      {reorderMode ? (
        <p className="font-sans text-sm text-text-mid">
          Drag rows to set the curated order on /rtw. Featured pieces still pin to the top; this order decides everything
          beneath them. Collections keep their own order.
        </p>
      ) : null}

      {!canReorder ? (
        <p className="font-sans text-xs text-text-light">
          Filter to Ready to wear (/rtw) or a category to drag-reorder what customers see.
        </p>
      ) : null}

      {published === "false" ? (
        <div className="rounded-2xl border border-warning/40 bg-warning-soft px-4 py-3 font-sans text-13px text-warning">
          These products were imported and are awaiting review. Set images, check prices, then publish.
        </div>
      ) : null}

      {selected.size > 0 ? (
        <div
          role="region"
          aria-label="Selected products"
          className="calm-bulkbar fixed bottom-6 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center gap-2 rounded-[28px] bg-[#2a1a0e] py-2 pl-6 pr-2 text-[#f7f2ec] shadow-[0_18px_40px_rgb(42_26_14_/_0.28)]"
        >
          <span className="mr-1 font-sans text-sm" aria-live="polite">
            {selected.size} selected
          </span>
          {(
            [
              ["Publish", { isPublished: true }],
              ["Unpublish", { isPublished: false }],
              ["Mark as new arrival", { isNewArrival: true }],
            ] as const
          ).map(([label, body]) => (
            <button
              key={label}
              type="button"
              className="min-h-[40px] rounded-full px-4 font-sans text-sm text-[#e2d1c2] transition-colors hover:bg-white/10 hover:text-[#f7f2ec]"
              onClick={() => void bulkPatch(body)}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            className="min-h-[40px] rounded-full bg-[#f3e3e5] px-5 font-sans text-sm font-medium text-[#6b1c2a] transition-opacity hover:opacity-90"
            onClick={() => void openDelete({ mode: "bulk", ids: Array.from(selected) })}
          >
            Delete selected
          </button>
          <button
            type="button"
            className="min-h-[40px] rounded-full px-4 font-sans text-sm text-[#e2d1c2] transition-colors hover:bg-white/10 hover:text-[#f7f2ec]"
            onClick={() => setSelected(new Set())}
          >
            Clear
          </button>
        </div>
      ) : null}

      {showGrid ? (
        rows.length === 0 ? (
          <p className="card-surface rounded-2xl px-6 py-12 text-center font-display text-[22px] text-ink">
            No products here.
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {rows.map((p) => {
              const needsPriceNow = !p.isPublished && p.basePriceNGN === 0;
              return (
                <li
                  key={p.id}
                  className={cn(
                    "calm-catalogue-tile card-surface relative overflow-hidden rounded-2xl",
                    selected.has(p.id) && "ring-2 ring-gold",
                    pending && "opacity-60",
                  )}
                >
                  <div className="relative aspect-[4/5] bg-ivory">
                    {p.primaryImage ? (
                      <Image src={p.primaryImage} alt="" fill className="object-cover" sizes="(min-width: 1280px) 20vw, (min-width: 640px) 33vw, 50vw" />
                    ) : (
                      <span className="absolute inset-0 flex items-center justify-center font-sans text-xs text-text-light">
                        No picture yet
                      </span>
                    )}
                    <span className="absolute left-2.5 top-2.5">
                      <CalmChip tone={needsPriceNow ? "wine" : p.isPublished ? "done" : "needs"}>
                        {needsPriceNow ? "Needs a price" : p.isPublished ? "Live" : "Draft"}
                      </CalmChip>
                    </span>
                    <label className="absolute right-2.5 top-2.5 z-[1] inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-bg-card/90">
                      <input
                        type="checkbox"
                        checked={selected.has(p.id)}
                        onChange={() => toggleSelect(p.id)}
                        aria-label={`Select ${p.name}`}
                      />
                    </label>
                  </div>
                  <div className="p-3">
                    <Link
                      href={`/admin/products/${p.id}/edit`}
                      className="block truncate font-sans text-sm text-ink after:absolute after:inset-0 focus-visible:outline-none"
                    >
                      {p.name}
                    </Link>
                    <p className="mt-0.5 truncate font-sans text-xs text-text-mid">
                      {p.minPriceNGN > 0 ? `${p.variantCount > 1 ? "From " : ""}${formatNGN(p.minPriceNGN)}` : "No price"}
                      {p.variantCount > 1 ? ` · ${p.variantCount} sizes` : ""}
                      {p.isFeatured ? " · featured" : ""}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )
      ) : null}

      {!showGrid ? (
      <div className="overflow-x-auto">
        <table className="pill-rows w-full min-w-[700px] text-left font-sans text-sm text-ink">
          <thead className="font-sans text-10px font-semibold uppercase tracking-[0.12em] text-text-light">
            <tr>
              <th className="w-10 p-3">
                <input type="checkbox" checked={allVisibleSelected} onChange={toggleSelectAll} aria-label="Select all on page" />
              </th>
              <th className="p-3">Image</th>
              <th className="p-3">Product</th>
              <th className="hidden p-3 md:table-cell">Category</th>
              <th className="hidden p-3 md:table-cell">Type</th>
              <th className="hidden p-3 lg:table-cell">Variants</th>
              <th className="p-3">Price</th>
              <th className="hidden p-3 sm:table-cell">Featured</th>
              <th className="p-3">Published</th>
              <th className="hidden p-3 md:table-cell">New</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr
                key={p.id}
                draggable={reorderMode && !savingOrder}
                onDragStart={() => {
                  if (!reorderMode) return;
                  setDragId(p.id);
                }}
                onDragOver={(e) => {
                  if (!reorderMode) return;
                  e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  onDropRow(p.id);
                }}
                onDragEnd={() => setDragId(null)}
                className={cn(
                  "transition-colors",
                  pending && "opacity-60",
                  reorderMode && "cursor-grab active:cursor-grabbing",
                  dragId === p.id && "bg-sand/50",
                  p.isFeatured && reorderMode && "bg-bg-page/40",
                )}
              >
                <td className="p-2">
                  {reorderMode ? (
                    <span className="font-mono text-10px text-text-light" aria-hidden>
                      ∷
                    </span>
                  ) : (
                    <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggleSelect(p.id)} aria-label={`Select ${p.name}`} />
                  )}
                </td>
                <td className="p-2">
                  <div className="relative h-[52px] w-10 overflow-hidden rounded-lg border border-sand bg-ivory">
                    {p.primaryImage ? (
                      <Image src={p.primaryImage} alt="" fill className="object-cover" sizes="40px" />
                    ) : null}
                  </div>
                </td>
                <td className="max-w-[200px] p-2">
                  <Link href={`/admin/products/${p.id}/edit`} className="block font-medium text-ink hover:underline">
                    {p.name}
                  </Link>
                  {!p.isPublished ? (
                    <span className="calm-tag mt-1">Draft</span>
                  ) : null}
                  {!p.isPublished && p.basePriceNGN === 0 ? (
                    <span className="calm-chip mt-1 !min-h-[22px] !text-11px" data-tone="wine">
                      Price needed
                    </span>
                  ) : null}
                  <span className="block truncate text-xs text-text-light">{p.slug}</span>
                </td>
                <td className="hidden p-2 text-xs md:table-cell">{p.category.replace(/_/g, " ")}</td>
                <td className="hidden p-2 text-xs md:table-cell">{p.type}</td>
                <td className="hidden p-2 text-xs lg:table-cell">
                  {p.variantCount} sizes · From {formatNGN(p.minPriceNGN)}
                </td>
                <td className="p-2 text-xs">
                  {p.variantCount > 1 ? (
                    <Link href={`/admin/products/${p.id}/edit`} className="text-nut hover:underline">
                      From {formatNGN(p.minPriceNGN)} · edit sizes
                    </Link>
                  ) : p.minPriceNGN === 0 || p.basePriceNGN === 0 ? (
                    <input
                      value={editingPrice[p.id] ?? ""}
                      onChange={(e) => setEditingPrice((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      onBlur={() => void saveInlinePrice(p, editingPrice[p.id] ?? "")}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void saveInlinePrice(p, editingPrice[p.id] ?? "");
                        }
                      }}
                      placeholder="₦ Set price"
                      aria-label={`Price for ${p.name}`}
                      className="w-28 rounded-full border border-warning/40 bg-warning-soft px-3 py-1.5 text-xs text-ink placeholder:text-warning"
                    />
                  ) : (
                    <span>{formatNGN(p.minPriceNGN)}</span>
                  )}
                </td>
                <td className="hidden p-2 sm:table-cell">
                  <Toggle
                    checked={p.isFeatured}
                    onChange={(v) => void patchProduct(p.id, { isFeatured: v })}
                    size="sm"
                    srLabel={`Featured: ${p.name}`}
                  />
                </td>
                <td className="p-2">
                  <Toggle
                    checked={p.isPublished}
                    onChange={(v) => void patchProduct(p.id, { isPublished: v })}
                    size="sm"
                    srLabel={`Published: ${p.name}`}
                  />
                </td>
                <td className="hidden p-2 md:table-cell">
                  <Toggle
                    checked={p.isNewArrival}
                    onChange={(v) => void patchProduct(p.id, { isNewArrival: v })}
                    size="sm"
                    srLabel={`New arrival: ${p.name}`}
                  />
                </td>
                <td className="p-2">
                  <div className="flex flex-wrap gap-1.5">
                  <Link href={`/admin/products/${p.id}/edit`} className={calmBtnSmall}>
                    Edit
                  </Link>
                  {!p.isPublished ? (
                    <Link
                      href={`/admin/products/${p.id}/edit?wizard=1`}
                      className={calmBtnSmall}
                    >
                      Continue
                    </Link>
                  ) : null}
                  <button
                    type="button"
                    className={calmBtnSmall}
                    onClick={() => {
                      void fetch(`/api/admin/products/${p.id}/duplicate`, { method: "POST" })
                        .then(async (r) => {
                          const j = (await r.json()) as { id?: string; error?: string };
                          if (!r.ok || !j.id) throw new Error(j.error ?? "Duplicate failed");
                          toast.success("Draft copy created");
                          router.push(`/admin/products/${j.id}/edit`);
                        })
                        .catch((e: unknown) =>
                          toast.error(e instanceof Error ? e.message : "Duplicate failed"),
                        );
                    }}
                  >
                    Duplicate
                  </button>
                  <button
                    type="button"
                    className={`${calmBtnSmall} text-wine`}
                    onClick={() => void openDelete({ mode: "single", id: p.id, name: p.name })}
                  >
                    Delete
                  </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 font-sans text-sm text-text-light">
        <span>
          Page {page} of {totalPages} · {total} products
        </span>
        {needsPrice === "true" ? <span className="text-warning">Showing products that need a price</span> : null}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1}
            className={calmBtnSecondary}
            onClick={() => {
              const p = new URLSearchParams(params.toString());
              p.set("page", String(page - 1));
              router.push(`${pathname}?${p}`);
            }}
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            className={calmBtnSecondary}
            onClick={() => {
              const p = new URLSearchParams(params.toString());
              p.set("page", String(page + 1));
              router.push(`${pathname}?${p}`);
            }}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
