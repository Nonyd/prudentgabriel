"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { ArrowDown, ArrowUp } from "lucide-react";
import { optimizeImageUrl } from "@/lib/utils";
import { CalmChip, CalmPageHeader, calmBtnPrimary, calmBtnSecondary, calmCard } from "@/components/admin/calm/CalmKit";
import type { CollectionProductWithMeta } from "@/lib/collection-products";
import { derivedCatalogMinNGN } from "@/lib/pricing";
import { CollectionFormModal } from "@/components/admin/CollectionFormModal";
import { CollectionReelsAdmin } from "@/components/admin/CollectionReelsAdmin";
import type { AdminCollectionRow } from "@/components/admin/CollectionsClient";

type ManualRow = {
  id: string;
  productId: string;
  sortOrder: number;
  product: CollectionProductWithMeta;
};

export function CollectionDetailAdmin({
  collection,
  manualRows,
  autoProducts,
  totalUnique,
  publishedManual,
  draftManual,
}: {
  collection: {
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
    createdAt: string;
    updatedAt: string;
  };
  manualRows: ManualRow[];
  autoProducts: CollectionProductWithMeta[];
  totalUnique: number;
  publishedManual: number;
  draftManual: number;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"manual" | "auto" | "all">("manual");
  const [modalOpen, setModalOpen] = useState(false);
  const [manualOrder, setManualOrder] = useState(manualRows);

  useEffect(() => {
    setManualOrder(manualRows);
  }, [manualRows]);

  const editingRow: AdminCollectionRow | null = useMemo(
    () => ({
      id: collection.id,
      name: collection.name,
      slug: collection.slug,
      excerpt: collection.excerpt,
      coverImage: collection.coverImage,
      autoTag: collection.autoTag,
      season: collection.season,
      year: collection.year,
      isFeatured: collection.isFeatured,
      isPublished: collection.isPublished,
      displayOrder: collection.displayOrder,
      productCount: totalUnique,
    }),
    [collection, totalUnique],
  );

  const allProducts = useMemo(() => {
    const map = new Map<string, CollectionProductWithMeta>();
    for (const m of manualOrder) map.set(m.product.id, m.product);
    for (const p of autoProducts) if (!map.has(p.id)) map.set(p.id, p);
    return Array.from(map.values());
  }, [manualOrder, autoProducts]);

  async function persistOrder(ids: string[]) {
    const res = await fetch(`/api/admin/collections/${collection.id}/reorder`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedProductIds: ids }),
    });
    if (!res.ok) toast.error("Reorder failed");
    else {
      toast.success("Order saved");
      router.refresh();
    }
  }

  function moveManual(productId: string, dir: "up" | "down") {
    const idx = manualOrder.findIndex((m) => m.productId === productId);
    const j = dir === "up" ? idx - 1 : idx + 1;
    if (idx < 0 || j < 0 || j >= manualOrder.length) return;
    const newOrder = [...manualOrder];
    const tmp = newOrder[idx];
    newOrder[idx] = newOrder[j];
    newOrder[j] = tmp;
    setManualOrder(newOrder);
    void persistOrder(newOrder.map((m) => m.productId));
  }

  async function removeManual(productId: string) {
    const res = await fetch(`/api/admin/collections/${collection.id}/products?productId=${encodeURIComponent(productId)}`, {
      method: "DELETE",
    });
    if (!res.ok) toast.error("Remove failed");
    else {
      toast.success("Removed");
      router.refresh();
    }
  }

  const listForTab =
    tab === "manual" ? manualOrder.map((m) => m.product) : tab === "auto" ? autoProducts : allProducts;

  return (
    <div className="space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/collections", label: "Collections" }}
        title={collection.name}
        sub={
          <>
            {totalUnique} {totalUnique === 1 ? "piece" : "pieces"}
            {collection.season || collection.year ? ` · ${collection.season ?? ""} ${collection.year ?? ""}`.trimEnd() : ""}
            {` · /${collection.slug}`}
          </>
        }
        tags={
          <>
            <CalmChip tone={collection.isPublished ? "done" : "needs"}>
              {collection.isPublished ? "Published" : "Draft"}
            </CalmChip>
            {collection.isFeatured ? <CalmChip tone="neutral">Featured</CalmChip> : null}
          </>
        }
        actions={
          <>
            <button type="button" onClick={() => setModalOpen(true)} className={calmBtnSecondary}>
              Edit collection
            </button>
            <a
              href={`/collections/${collection.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className={calmBtnPrimary}
            >
              View on site
            </a>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <div role="tablist" aria-label="Pieces in this collection" className="calm-tabs flex gap-1 overflow-x-auto">
            {(
              [
                ["manual", `Chosen by hand (${manualOrder.length})`],
                ["auto", `By tag (${autoProducts.length})`],
                ["all", `All (${totalUnique})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                aria-current={tab === k ? "true" : undefined}
                onClick={() => setTab(k)}
                className="calm-tab min-h-[40px] shrink-0 rounded-full px-4 font-sans text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lightbr"
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "auto" && !collection.autoTag ? (
            <p className="mt-5 font-sans text-13px text-text-mid">No tag set. Edit the collection to add one.</p>
          ) : tab === "auto" && collection.autoTag ? (
            <p className="mt-4 font-sans text-13px text-text-mid">
              {autoProducts.length} pieces come in by the tag <span className="calm-tag">{collection.autoTag}</span>
            </p>
          ) : null}

          {listForTab.length === 0 ? (
            <p className={`${calmCard} mt-5 px-6 py-10 text-center font-sans text-sm text-text-mid`}>No pieces here yet.</p>
          ) : (
            <ul key={tab} className="calm-tabpanel mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {listForTab.map((p, i) => (
                <li key={p.id} className="calm-catalogue-tile card-surface relative overflow-hidden rounded-2xl">
                  <div className="relative aspect-[4/5] bg-ivory">
                    {p.images[0]?.url ? (
                      <Image
                        src={optimizeImageUrl(p.images[0].url, 400)}
                        alt=""
                        fill
                        className="object-cover"
                        sizes="(min-width: 640px) 25vw, 50vw"
                      />
                    ) : null}
                    {tab === "manual" ? (
                      <span className="absolute left-2.5 top-2.5 inline-flex h-7 min-w-[28px] items-center justify-center rounded-full bg-bg-card/90 px-2 font-sans text-xs tabular-nums text-ink">
                        {i + 1}
                      </span>
                    ) : null}
                  </div>
                  <div className="p-3">
                    <Link
                      href={`/admin/products/${p.id}/edit`}
                      className="block truncate font-sans text-sm text-ink after:absolute after:inset-0 focus-visible:outline-none"
                    >
                      {p.name}
                    </Link>
                    <p className="font-sans text-xs text-text-mid">
                      From ₦{Math.round(p.variants.length ? derivedCatalogMinNGN(p.variants, p.isOnSale) : p.basePriceNGN).toLocaleString()}
                    </p>
                    {tab === "manual" ? (
                      <div className="relative z-[1] mt-2 flex items-center gap-1 border-t border-sand/70 pt-2">
                        <button
                          type="button"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-text-mid hover:bg-sand/30 hover:text-ink disabled:opacity-30"
                          aria-label={`Move ${p.name} earlier`}
                          disabled={i === 0}
                          onClick={() => moveManual(p.id, "up")}
                        >
                          <ArrowUp className="h-4 w-4" aria-hidden />
                        </button>
                        <button
                          type="button"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-text-mid hover:bg-sand/30 hover:text-ink disabled:opacity-30"
                          aria-label={`Move ${p.name} later`}
                          disabled={i === listForTab.length - 1}
                          onClick={() => moveManual(p.id, "down")}
                        >
                          <ArrowDown className="h-4 w-4" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeManual(p.id)}
                          className="ml-auto rounded-full px-2 py-1 font-sans text-xs text-wine hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside className="space-y-4">
          <section className={`${calmCard} overflow-hidden`}>
            <div className="relative aspect-[3/4] w-full bg-ivory">
              {collection.coverImage ? (
                <Image src={optimizeImageUrl(collection.coverImage, 400)} alt="" fill className="object-cover" sizes="300px" />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center font-sans text-xs text-text-light">No cover yet</span>
              )}
            </div>
            <div className="p-4">
              <button type="button" onClick={() => setModalOpen(true)} className={`${calmBtnSecondary} w-full`}>
                Change cover
              </button>
            </div>
          </section>
          <section className={`${calmCard} p-5`}>
            <h2 className="font-display text-[22px] font-semibold text-ink">In this collection</h2>
            <dl className="mt-3 space-y-2 font-sans text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-text-mid">All pieces</dt>
                <dd className="tabular-nums text-ink">{totalUnique}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-text-mid">Chosen by hand, live</dt>
                <dd className="tabular-nums text-ink">{publishedManual}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-text-mid">Chosen by hand, not live</dt>
                <dd className="tabular-nums text-ink">{draftManual}</dd>
              </div>
            </dl>
            <p className="mt-3 font-sans text-xs text-text-light">
              Made {new Date(collection.createdAt).toLocaleDateString()} · changed{" "}
              {new Date(collection.updatedAt).toLocaleDateString()}
            </p>
          </section>
        </aside>
      </div>

      <CollectionReelsAdmin
        collectionId={collection.id}
        products={allProducts.map((p) => ({ id: p.id, name: p.name }))}
      />

      <CollectionFormModal open={modalOpen} onOpenChange={setModalOpen} editing={editingRow} onSaved={() => router.refresh()} />
    </div>
  );
}
