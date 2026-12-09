import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PUBLIC_PRODUCT_WHERE } from "@/lib/product-visibility";
import type { ProductListItem } from "@/types/product";
import { derivedCatalogMinNGN, minEffectiveNGN } from "@/lib/pricing";
import { mapListVariant, listOptionGroupSelect, mapListOptionGroup } from "@/lib/map-product-list-item";
import { GALLERY_GRID_IMAGE_TAKE } from "@/lib/product-gallery";
import { ensureSalesCurrent } from "@/lib/sales";

export const collectionListProductInclude = {
  images: { orderBy: { sortOrder: "asc" as const }, take: GALLERY_GRID_IMAGE_TAKE },
  variants: {
    orderBy: { priceNGN: "asc" as const },
    select: {
      id: true,
      size: true,
      priceNGN: true,
      salePriceNGN: true,
      priceUSD: true,
      priceGBP: true,
    },
  },
  colors: { select: { id: true, name: true, hex: true, imageUrl: true } },
  optionGroup: listOptionGroupSelect,
  _count: { select: { reviews: true } },
} satisfies Prisma.ProductInclude;

export type CollectionListProduct = Prisma.ProductGetPayload<{
  include: typeof collectionListProductInclude;
}>;

export type CollectionProductWithMeta = ProductListItem & {
  createdAt: string;
  publishedAt: string | null;
};

export function mapProductToListItemWithMeta(p: CollectionListProduct): CollectionProductWithMeta {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    description: p.description,
    category: p.category,
    type: p.type,
    basePriceNGN: p.variants.length
      ? derivedCatalogMinNGN(p.variants, p.isOnSale, p.optionGroup?.options)
      : p.basePriceNGN,
    priceUSD: p.priceUSD,
    priceGBP: p.priceGBP,
    isOnSale: p.isOnSale,
    isNewArrival: p.isNewArrival,
    isBespokeAvail: p.isBespokeAvail,
    isFeatured: p.isFeatured,
    tags: p.tags,
    images: p.images.map((im) => ({
      url: im.url,
      alt: im.alt,
      isPrimary: im.isPrimary,
    })),
    variants: p.variants.map(mapListVariant),
    colors: p.colors,
    _count: p._count,
    customOffered: p.customOffered,
    optionGroup: mapListOptionGroup(p.optionGroup),
    createdAt: p.createdAt.toISOString(),
    publishedAt: p.publishedAt?.toISOString() ?? null,
  };
}

export async function uniqueProductCountsForCollections(
  rows: { id: string; autoTag: string | null }[],
): Promise<number[]> {
  if (rows.length === 0) return [];

  const collectionIds = rows.map((r) => r.id);
  const manuals = await prisma.collectionProduct.findMany({
    where: { collectionId: { in: collectionIds }, product: { isPublished: true } },
    select: { collectionId: true, productId: true },
  });

  const byCollection = new Map<string, Set<string>>();
  for (const id of collectionIds) byCollection.set(id, new Set());
  for (const row of manuals) {
    byCollection.get(row.collectionId)?.add(row.productId);
  }

  const tags = Array.from(
    new Set(rows.map((r) => r.autoTag?.trim()).filter((t): t is string => Boolean(t))),
  );
  if (tags.length > 0) {
    const autoRows = await prisma.product.findMany({
      where: { isPublished: true, tags: { hasSome: tags } },
      select: { id: true, tags: true },
    });
    for (const row of rows) {
      const tag = row.autoTag?.trim();
      if (!tag) continue;
      const set = byCollection.get(row.id);
      if (!set) continue;
      for (const product of autoRows) {
        if (product.tags.includes(tag)) set.add(product.id);
      }
    }
  }

  return rows.map((r) => byCollection.get(r.id)?.size ?? 0);
}

export async function uniqueProductCountForCollection(
  collectionId: string,
  autoTag: string | null | undefined,
): Promise<number> {
  const [count] = await uniqueProductCountsForCollections([
    { id: collectionId, autoTag: autoTag ?? null },
  ]);
  return count ?? 0;
}

/** Published product ids on a collection (manual rows plus auto-tag matches). */
export async function publishedProductIdsForCollection(
  collectionId: string,
  autoTag: string | null | undefined,
): Promise<string[]> {
  const manuals = await prisma.collectionProduct.findMany({
    where: { collectionId, product: { isPublished: true } },
    select: { productId: true },
  });
  const ids = new Set(manuals.map((m) => m.productId));
  const tag = autoTag?.trim();
  if (tag) {
    const tagged = await prisma.product.findMany({
      where: { isPublished: true, tags: { has: tag } },
      select: { id: true },
    });
    for (const p of tagged) ids.add(p.id);
  }
  return Array.from(ids);
}

export async function mergePublishedCollectionProducts(
  collectionId: string,
  autoTag: string | null | undefined,
): Promise<CollectionProductWithMeta[]> {
  await ensureSalesCurrent();
  const manualRows = await prisma.collectionProduct.findMany({
    where: { collectionId, product: { isPublished: true } },
    orderBy: { sortOrder: "asc" },
    include: {
      product: { include: collectionListProductInclude },
    },
  });
  const manualProducts = manualRows.map((r) => mapProductToListItemWithMeta(r.product));
  const manualIds = new Set(manualProducts.map((p) => p.id));

  const tag = autoTag?.trim();
  let autoProducts: CollectionProductWithMeta[] = [];
  if (tag) {
    const autoWhere: Prisma.ProductWhereInput = {
      isPublished: true,
      tags: { has: tag },
    };
    if (manualIds.size > 0) {
      autoWhere.id = { notIn: Array.from(manualIds) };
    }
    const autoRows = await prisma.product.findMany({
      where: autoWhere,
      orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      include: collectionListProductInclude,
    });
    autoProducts = autoRows.map(mapProductToListItemWithMeta);
  }

  return [...manualProducts, ...autoProducts];
}

/**
 * Collection campaign email: published pieces only. Emailing a dress she cannot
 * buy, behind a link that 404s, to the whole list has no good version (decided
 * 23 Sep 2026, reversing 24a56b6). The HTML is built at send time, so a
 * launch-hour drop still works: publish the pieces, then send.
 */
export async function mergeCollectionProductsForCampaign(
  collectionId: string,
  autoTag: string | null | undefined,
  take = 8,
): Promise<CollectionProductWithMeta[]> {
  await ensureSalesCurrent();
  const manualRows = await prisma.collectionProduct.findMany({
    where: { collectionId, product: PUBLIC_PRODUCT_WHERE },
    orderBy: { sortOrder: "asc" },
    include: {
      product: { include: collectionListProductInclude },
    },
  });
  const manualProducts = manualRows.map((r) => mapProductToListItemWithMeta(r.product));
  const manualIds = new Set(manualProducts.map((p) => p.id));

  const tag = autoTag?.trim();
  let autoProducts: CollectionProductWithMeta[] = [];
  if (tag) {
    const autoWhere: Prisma.ProductWhereInput = { ...PUBLIC_PRODUCT_WHERE, tags: { has: tag } };
    if (manualIds.size > 0) {
      autoWhere.id = { notIn: Array.from(manualIds) };
    }
    const autoRows = await prisma.product.findMany({
      where: autoWhere,
      orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      take,
      include: collectionListProductInclude,
    });
    autoProducts = autoRows.map(mapProductToListItemWithMeta);
  }

  return [...manualProducts, ...autoProducts].slice(0, take);
}

export function sortCollectionProducts(
  products: CollectionProductWithMeta[],
  sort: string,
): CollectionProductWithMeta[] {
  if (!sort || sort === "curated" || sort === "default") {
    return products;
  }
  const copy = [...products];
  switch (sort) {
    case "price-asc":
      copy.sort(
        (a, b) =>
          minEffectiveNGN(a.variants, a.isOnSale, a.optionGroup?.options) -
          minEffectiveNGN(b.variants, b.isOnSale, b.optionGroup?.options),
      );
      break;
    case "price-desc":
      copy.sort(
        (a, b) =>
          minEffectiveNGN(b.variants, b.isOnSale, b.optionGroup?.options) -
          minEffectiveNGN(a.variants, a.isOnSale, a.optionGroup?.options),
      );
      break;
    case "newest":
      copy.sort((a, b) => {
        const ta = new Date(a.publishedAt ?? a.createdAt).getTime();
        const tb = new Date(b.publishedAt ?? b.createdAt).getTime();
        return tb - ta;
      });
      break;
    default:
      break;
  }
  return copy;
}
