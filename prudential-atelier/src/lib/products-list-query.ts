import { Prisma, ProductType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ProductListItem } from "@/types/product";
import { derivedCatalogMinNGN } from "@/lib/pricing";
import { GALLERY_GRID_IMAGE_TAKE } from "@/lib/product-gallery";
import { publishedProductIdsForCollection } from "@/lib/collection-products";
import { unitsSoldByProductId } from "@/lib/finance/whats-selling";
import { listOptionGroupSelect, mapListOptionGroup } from "@/lib/map-product-list-item";
import { ensureSalesCurrent } from "@/lib/sales";

const TYPES = new Set(["RTW", "BESPOKE"] as const);

function parseCategoryList(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function parseIntParam(v: string | null, def: number, max?: number): number {
  const n = v ? parseInt(v, 10) : def;
  if (!Number.isFinite(n) || n < 1) return def;
  if (max !== undefined) return Math.min(n, max);
  return n;
}

export async function queryProductList(
  searchParams: URLSearchParams,
  options: { isAdmin: boolean },
): Promise<{
  products: ProductListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}> {
  await ensureSalesCurrent();
  const categoryParam = searchParams.get("category");
  const excludeCategories = parseCategoryList(searchParams.get("excludeCategory"));
  const typeParam = searchParams.get("type");
  const tagsParam = searchParams.get("tags") ?? searchParams.get("tag");
  const collectionSlug = searchParams.get("collection")?.trim();
  const sortParam = searchParams.get("sort") ?? "newest";
  const page = parseIntParam(searchParams.get("page"), 1);
  const limit = parseIntParam(searchParams.get("limit"), 24, 48);
  const search = searchParams.get("search")?.trim();
  const newArrival =
    searchParams.get("newArrival") === "true" || searchParams.get("isNewArrival") === "true";
  const featured = searchParams.get("featured") === "true";
  const sale = searchParams.get("sale") === "true";
  const idsParam = searchParams.get("ids");
  const sizesParam = searchParams.get("sizes");
  const isPublishedParam = searchParams.get("isPublished");

  const showUnpublished = options.isAdmin && isPublishedParam === "false";

  const where: Prisma.ProductWhereInput = {};

  if (!showUnpublished) {
    where.isPublished = true;
  }

  if (categoryParam) {
    where.category = categoryParam;
  } else if (excludeCategories.length === 1) {
    where.category = { not: excludeCategories[0] };
  } else if (excludeCategories.length > 1) {
    where.category = { notIn: excludeCategories };
  }

  if (typeParam && TYPES.has(typeParam as "RTW" | "BESPOKE")) {
    where.type = typeParam as ProductType;
  }

  if (newArrival) where.isNewArrival = true;
  if (featured) where.isFeatured = true;
  if (sale) where.isOnSale = true;

  if (tagsParam) {
    const tags = tagsParam
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    if (tags.length) {
      /** Comma-separated tags use OR logic (match any listed tag). */
      where.tags = { hasSome: tags };
    }
  }

  const sizesList = sizesParam
    ? sizesParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  if (idsParam) {
    const ids = idsParam
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (ids.length) {
      where.id = { in: ids };
    }
  }

  if (collectionSlug) {
    const collection = await prisma.collection.findFirst({
      where: { slug: collectionSlug, isPublished: true },
      select: { id: true, autoTag: true },
    });
    const collectionIds = collection
      ? await publishedProductIdsForCollection(collection.id, collection.autoTag)
      : [];
    const existingIn = where.id && typeof where.id === "object" && "in" in where.id && Array.isArray(where.id.in)
      ? (where.id.in as string[])
      : null;
    const nextIds = existingIn
      ? existingIn.filter((id) => collectionIds.includes(id))
      : collectionIds;
    where.id = { in: nextIds };
  }

  if (search && search.length >= 1) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ];
  }

  const minRaw = searchParams.get("minPriceNGN") ?? searchParams.get("minPrice");
  const maxRaw = searchParams.get("maxPriceNGN") ?? searchParams.get("maxPrice");
  const minP = minRaw ? parseFloat(minRaw) : NaN;
  const maxP = maxRaw ? parseFloat(maxRaw) : NaN;
  if (Number.isFinite(minP) || Number.isFinite(maxP)) {
    where.priceNGN = {};
    if (Number.isFinite(minP)) where.priceNGN.gte = minP;
    if (Number.isFinite(maxP)) where.priceNGN.lte = maxP;
  }

  const variantSome: Prisma.ProductVariantWhereInput = {};
  if (sizesList.length) variantSome.size = { in: sizesList };
  if (Object.keys(variantSome).length) {
    where.variants = { some: variantSome };
  }

  const publishedAtDesc: Prisma.ProductOrderByWithRelationInput = {
    publishedAt: { sort: "desc", nulls: "last" },
  };

  let orderBy: Prisma.ProductOrderByWithRelationInput[] | Prisma.ProductOrderByWithRelationInput = [
    { isFeatured: "desc" },
    publishedAtDesc,
  ];

  switch (sortParam) {
    case "price-asc":
      orderBy = { priceNGN: "asc" };
      break;
    case "price-desc":
      orderBy = { priceNGN: "desc" };
      break;
    case "bestsellers":
      orderBy = [{ isFeatured: "desc" }, publishedAtDesc];
      break;
    case "featured":
      orderBy = [{ isFeatured: "desc" }, publishedAtDesc];
      break;
    case "curated":
      orderBy = [{ isFeatured: "desc" }, { displayOrder: "asc" }, publishedAtDesc];
      break;
    case "newest":
    default:
      // Newest first: Featured pins, then publish date. Curated displayOrder is a different sort.
      orderBy = [{ isFeatured: "desc" }, publishedAtDesc];
  }

  const skip = (page - 1) * limit;

  const listSelect = {
    id: true,
    name: true,
    slug: true,
    category: true,
    type: true,
    basePriceNGN: true,
    priceUSD: true,
    priceGBP: true,
    isOnSale: true,
    isNewArrival: true,
    isBespokeAvail: true,
    customOffered: true,
    isFeatured: true,
    tags: true,
    images: {
      orderBy: { sortOrder: "asc" as const },
      take: GALLERY_GRID_IMAGE_TAKE,
      select: { url: true, alt: true, isPrimary: true },
    },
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
  } satisfies Prisma.ProductSelect;

  let rows: Prisma.ProductGetPayload<{ select: typeof listSelect }>[];
  let total: number;

  if (sortParam === "bestsellers") {
    const [idRows, units] = await Promise.all([
      prisma.product.findMany({ where, select: { id: true, publishedAt: true, createdAt: true } }),
      unitsSoldByProductId(),
    ]);
    idRows.sort((a, b) => {
      const ua = units.get(a.id) ?? 0;
      const ub = units.get(b.id) ?? 0;
      if (ub !== ua) return ub - ua;
      const ta = a.publishedAt?.getTime() ?? a.createdAt.getTime();
      const tb = b.publishedAt?.getTime() ?? b.createdAt.getTime();
      return tb - ta;
    });
    total = idRows.length;
    const pageIds = idRows.slice(skip, skip + limit).map((r) => r.id);
    const fetched = pageIds.length
      ? await prisma.product.findMany({ where: { id: { in: pageIds } }, select: listSelect })
      : [];
    const order = new Map(pageIds.map((id, i) => [id, i]));
    rows = fetched.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  } else {
    const [found, count] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        select: listSelect,
      }),
      prisma.product.count({ where }),
    ]);
    rows = found;
    total = count;
  }

  const products: ProductListItem[] = rows.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    description: "",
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
    customOffered: p.customOffered,
    isFeatured: p.isFeatured,
    tags: p.tags,
    images: p.images.map((im) => ({
      url: im.url,
      alt: im.alt,
      isPrimary: im.isPrimary,
    })),
    variants: p.variants.map((v) => ({
      id: v.id,
      size: v.size,
      priceNGN: v.priceNGN,
      salePriceNGN: v.salePriceNGN,
      priceUSD: v.priceUSD,
      priceGBP: v.priceGBP,
    })),
    colors: p.colors,
    optionGroup: mapListOptionGroup(p.optionGroup),
    _count: p._count,
  }));

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    products,
    total,
    page,
    limit,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
}
