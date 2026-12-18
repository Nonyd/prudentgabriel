"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { ChevronDown, ChevronUp, Pencil, Trash2 } from "lucide-react";
import { cn, optimizeImageUrl } from "@/lib/utils";
import { CalmChip, CalmFilters, CalmPageHeader, calmBtnPrimary } from "@/components/admin/calm/CalmKit";
import { CollectionFormModal } from "@/components/admin/CollectionFormModal";
import { AlertDialog as ConfirmDialog } from "@/components/ui/AlertDialog";
import {
  formatUnpublishImpactMessage,
  mergeUnpublishImpacts,
  type UnpublishImpact,
} from "@/lib/collection-unpublish-impact";

export type AdminCollectionRow = {
  id: string;
  name: string;
  slug: string;
  excerpt: string | null;
  coverImage: string | null;
  autoTag: string | null;
  season: string | null;
  year: number | null;
  isFeatured: boolean;
  isPublished: boolean;
  displayOrder: number;
  productCount: number;
};

export function CollectionsClient({ collections }: { collections: AdminCollectionRow[] }) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminCollectionRow | null>(null);
  const [deleteState, setDeleteState] = useState<{ mode: "single"; row: AdminCollectionRow } | { mode: "bulk"; ids: string[] } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [unpublishIds, setUnpublishIds] = useState<string[] | null>(null);
  const [unpublishMessage, setUnpublishMessage] = useState("");
  const [show, setShow] = useState<"all" | "published" | "draft">("all");
  const [unpublishBusy, setUnpublishBusy] = useState(false);

  const sorted = useMemo(
    () => [...collections].sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name)),
    [collections],
  );

  async function patch(id: string, body: Record<string, unknown>) {
    const res = await fetch(`/api/admin/collections/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.status === 409) {
      const j = (await res.json()) as { impact?: UnpublishImpact };
      if (j.impact) {
        setUnpublishIds([id]);
        setUnpublishMessage(formatUnpublishImpactMessage(j.impact));
        return;
      }
    }
    if (!res.ok) toast.error("Update failed");
    else {
      toast.success("Saved");
      router.refresh();
    }
  }

  async function applyUnpublish(ids: string[], confirmed: boolean): Promise<boolean> {
    const impacts: UnpublishImpact[] = [];
    let failed = false;
    for (const id of ids) {
      const res = await fetch(`/api/admin/collections/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublished: false, confirmUnpublishProducts: confirmed }),
      });
      if (res.status === 409) {
        const j = (await res.json()) as { impact?: UnpublishImpact };
        if (j.impact) impacts.push(j.impact);
        continue;
      }
      if (!res.ok) failed = true;
    }
    if (impacts.length > 0 && !confirmed) {
      setUnpublishIds(ids);
      setUnpublishMessage(formatUnpublishImpactMessage(mergeUnpublishImpacts(impacts)));
      return false;
    }
    if (failed) {
      toast.error("Some updates failed");
      return false;
    }
    toast.success("Unpublished");
    router.refresh();
    return true;
  }

  async function swapDisplayOrder(a: AdminCollectionRow, b: AdminCollectionRow) {
    await Promise.all([
      fetch(`/api/admin/collections/${a.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayOrder: b.displayOrder }),
      }),
      fetch(`/api/admin/collections/${b.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayOrder: a.displayOrder }),
      }),
    ]);
    router.refresh();
  }

  function moveRow(row: AdminCollectionRow, dir: "up" | "down") {
    const idx = sorted.findIndex((r) => r.id === row.id);
    const j = dir === "up" ? idx - 1 : idx + 1;
    if (j < 0 || j >= sorted.length) return;
    void swapDisplayOrder(sorted[idx], sorted[j]);
  }

  async function confirmDelete() {
    if (!deleteState) return;
    const ids = deleteState.mode === "single" ? [deleteState.row.id] : deleteState.ids;
    setDeleteBusy(true);
    try {
      for (const id of ids) {
        const res = await fetch(`/api/admin/collections/${id}`, { method: "DELETE" });
        if (!res.ok) {
          toast.error("Delete failed");
          return;
        }
      }
      toast.success(ids.length > 1 ? `${ids.length} collections removed` : "Collection removed");
      setDeleteState(null);
      setSelected(new Set());
      router.refresh();
    } finally {
      setDeleteBusy(false);
    }
  }

  const sortedIds = useMemo(() => sorted.map((r) => r.id), [sorted]);
  const allSortedSelected = sorted.length > 0 && sorted.every((r) => selected.has(r.id));

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };

  const toggleSelectAllSorted = () => {
    if (allSortedSelected) {
      setSelected((prev) => {
        const n = new Set(prev);
        for (const id of sortedIds) n.delete(id);
        return n;
      });
    } else {
      setSelected((prev) => new Set([...Array.from(prev), ...sortedIds]));
    }
  };

  async function bulkPublish(published: boolean) {
    if (selected.size === 0) return;
    const ids = Array.from(selected);
    if (!published) {
      const ok = await applyUnpublish(ids, false);
      if (ok) setSelected(new Set());
      return;
    }
    const results = await Promise.all(
      ids.map((id) =>
        fetch(`/api/admin/collections/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isPublished: true }),
        }),
      ),
    );
    if (results.some((r) => !r.ok)) toast.error("Some updates failed");
    else {
      toast.success("Published");
      setSelected(new Set());
      router.refresh();
    }
  }

  const visible = sorted.filter((r) => (show === "all" ? true : show === "published" ? r.isPublished : !r.isPublished));
  const publishedCount = collections.filter((c) => c.isPublished).length;

  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Collections"
        sub="Collections shown on the website, in the order they appear"
        actions={
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className={calmBtnPrimary}
          >
            New collection
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <CalmFilters
          label="Show collections"
          options={[
            { id: "all", label: "All", count: collections.length },
            { id: "published", label: "Published", count: publishedCount },
            { id: "draft", label: "Draft", count: collections.length - publishedCount },
          ]}
          value={show}
          onChange={setShow}
        />
        <label className="ml-auto inline-flex items-center gap-2 font-sans text-13px text-text-mid">
          <input type="checkbox" checked={allSortedSelected} onChange={toggleSelectAllSorted} />
          Select all
        </label>
      </div>

      {selected.size > 0 ? (
        <div
          role="region"
          aria-label="Selected collections"
          className="calm-bulkbar fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-full bg-[#2a1a0e] py-2 pl-6 pr-2 text-[#f7f2ec] shadow-[0_18px_40px_rgb(42_26_14_/_0.28)]"
        >
          <span className="mr-1 font-sans text-sm" aria-live="polite">
            {selected.size} selected
          </span>
          <button
            type="button"
            className="min-h-[40px] rounded-full px-4 font-sans text-sm text-[#e2d1c2] hover:bg-white/10 hover:text-[#f7f2ec]"
            onClick={() => void bulkPublish(true)}
          >
            Publish
          </button>
          <button
            type="button"
            className="min-h-[40px] rounded-full px-4 font-sans text-sm text-[#e2d1c2] hover:bg-white/10 hover:text-[#f7f2ec]"
            onClick={() => void bulkPublish(false)}
          >
            Unpublish
          </button>
          <button
            type="button"
            className="min-h-[40px] rounded-full bg-[#f3e3e5] px-5 font-sans text-sm font-medium text-[#6b1c2a] hover:opacity-90"
            onClick={() => setDeleteState({ mode: "bulk", ids: Array.from(selected) })}
          >
            Delete selected
          </button>
          <button
            type="button"
            className="min-h-[40px] rounded-full px-4 font-sans text-sm text-[#e2d1c2] hover:bg-white/10 hover:text-[#f7f2ec]"
            onClick={() => setSelected(new Set())}
          >
            Clear
          </button>
        </div>
      ) : null}

      {visible.length === 0 ? (
        <p className="card-surface rounded-2xl px-6 py-12 text-center font-display text-[22px] text-ink">
          No collections here.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visible.map((row) => {
            const idx = sorted.findIndex((r) => r.id === row.id);
            return (
              <li
                key={row.id}
                className={cn(
                  "calm-catalogue-tile card-surface relative flex flex-col overflow-hidden rounded-2xl",
                  selected.has(row.id) && "ring-2 ring-gold",
                )}
              >
                <div className="relative aspect-[4/5] bg-ivory">
                  {row.coverImage ? (
                    <Image
                      src={optimizeImageUrl(row.coverImage, 600)}
                      alt=""
                      fill
                      className="object-cover"
                      sizes="(min-width: 1280px) 25vw, (min-width: 640px) 50vw, 100vw"
                    />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center font-sans text-xs text-text-light">
                      No cover yet
                    </span>
                  )}
                  <span className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                    <CalmChip tone={row.isPublished ? "done" : "needs"}>{row.isPublished ? "Published" : "Draft"}</CalmChip>
                    {row.isFeatured ? <CalmChip tone="neutral">Featured</CalmChip> : null}
                  </span>
                  <label className="absolute right-3 top-3 z-[1] inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-bg-card/90">
                    <input
                      type="checkbox"
                      checked={selected.has(row.id)}
                      onChange={() => toggleSelect(row.id)}
                      aria-label={`Select ${row.name}`}
                    />
                  </label>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <Link
                    href={`/admin/collections/${row.id}`}
                    className="font-display text-[22px] font-semibold leading-tight text-ink after:absolute after:inset-0 focus-visible:outline-none"
                  >
                    {row.name}
                  </Link>
                  <p className="mt-1 font-sans text-xs text-text-mid">
                    {row.productCount} {row.productCount === 1 ? "piece" : "pieces"}
                    {row.season || row.year ? ` · ${row.season ?? ""} ${row.year ?? ""}`.trimEnd() : ""}
                    {row.autoTag ? ` · tag ${row.autoTag}` : ""}
                  </p>
                  <p className="truncate font-sans text-11px text-text-light">/{row.slug}</p>

                  <div className="relative z-[1] mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-sand/70 pt-3 font-sans text-xs text-text-mid">
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={row.isPublished}
                        onChange={() => {
                          if (row.isPublished) void applyUnpublish([row.id], false);
                          else void patch(row.id, { isPublished: true });
                        }}
                      />
                      Published
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={row.isFeatured}
                        onChange={() => void patch(row.id, { isFeatured: !row.isFeatured })}
                      />
                      Featured
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      Order
                      <input
                        type="number"
                        defaultValue={row.displayOrder}
                        aria-label={`Display order for ${row.name}`}
                        className="w-14 rounded-full border border-sand bg-bg-card px-2 py-1 text-xs text-ink"
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (!Number.isFinite(v) || v < 0) return;
                          if (v !== row.displayOrder) void patch(row.id, { displayOrder: v });
                        }}
                      />
                    </label>
                    <span className="ml-auto flex items-center gap-0.5">
                      <button
                        type="button"
                        aria-label={`Move ${row.name} earlier`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-sand/30 hover:text-ink disabled:opacity-30"
                        disabled={idx === 0}
                        onClick={() => moveRow(row, "up")}
                      >
                        <ChevronUp size={16} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${row.name} later`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-sand/30 hover:text-ink disabled:opacity-30"
                        disabled={idx === sorted.length - 1}
                        onClick={() => moveRow(row, "down")}
                      >
                        <ChevronDown size={16} />
                      </button>
                      <button
                        type="button"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-sand/30 hover:text-ink"
                        aria-label={`Edit ${row.name}`}
                        onClick={() => {
                          setEditing(row);
                          setModalOpen(true);
                        }}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-wine/10 hover:text-wine"
                        aria-label={`Delete ${row.name}`}
                        onClick={() => setDeleteState({ mode: "single", row })}
                      >
                        <Trash2 size={15} />
                      </button>
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <CollectionFormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        editing={editing}
        onSaved={() => {
          setModalOpen(false);
          router.refresh();
        }}
      />

      <ConfirmDialog
        open={deleteState !== null}
        onOpenChange={(o) => {
          if (!o) setDeleteState(null);
        }}
        title={
          deleteState?.mode === "bulk"
            ? `Delete ${deleteState.ids.length} collections?`
            : "Delete this collection?"
        }
        description={
          deleteState?.mode === "single"
            ? `${deleteState.row.name} will be removed. Pieces stay in the catalogue.`
            : "Selected collections will be removed. Pieces stay in the catalogue."
        }
        variant="danger"
        confirmLabel="Delete"
        loading={deleteBusy}
        onConfirm={() => void confirmDelete()}
      />

      <ConfirmDialog
        open={unpublishIds !== null}
        onOpenChange={(o) => {
          if (!o) {
            setUnpublishIds(null);
            setUnpublishMessage("");
          }
        }}
        title="Unpublish this collection?"
        description={unpublishMessage || "Published pieces in this collection will be hidden from the shop."}
        variant="warning"
        confirmLabel="Unpublish pieces"
        loading={unpublishBusy}
        onConfirm={async () => {
          if (!unpublishIds) return;
          setUnpublishBusy(true);
          try {
            const ok = await applyUnpublish(unpublishIds, true);
            if (ok) {
              setSelected(new Set());
              setUnpublishIds(null);
              setUnpublishMessage("");
            }
          } finally {
            setUnpublishBusy(false);
          }
        }}
      />
    </div>
  );
}
