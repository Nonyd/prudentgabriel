/**
 * Timed sales set up in admin (Admin → Commerce setup → Sales).
 *
 * A sale does not change how prices are worked out. When it starts it writes
 * each chosen product's per-size sale price, turns isOnSale on and sets
 * saleEndsAt (the countdown). It keeps what was there before and puts it back
 * when the sale ends. So every price path (pricing.ts) keeps reading the same
 * columns.
 *
 * Start and end happen in syncSales(). It runs from the sale-campaigns cron
 * job and, throttled, from the shop's own reads (product pages, lists, bag,
 * checkout). So the switch does not depend on the host crontab being installed.
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { derivedCatalogMinNGN } from "@/lib/pricing";

type Tx = Prisma.TransactionClient | PrismaClient;

export const SALE_MIN_PERCENT = 1;
export const SALE_MAX_PERCENT = 90;

/** Naira sale price for a list price at a % off. Whole naira. */
export function salePriceFor(priceNGN: number, percentOff: number): number {
  const pct = Math.min(SALE_MAX_PERCENT, Math.max(SALE_MIN_PERCENT, percentOff));
  return Math.round((priceNGN * (100 - pct)) / 100);
}

async function loadProductForSale(tx: Tx, productId: string) {
  return tx.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      isOnSale: true,
      saleEndsAt: true,
      variants: { select: { id: true, priceNGN: true, salePriceNGN: true } },
      optionGroup: { select: { options: { select: { priceAdjustmentNGN: true } } } },
    },
  });
}

async function applyEntry(
  tx: Tx,
  entry: { id: string; productId: string; percentOff: number },
  endsAt: Date,
): Promise<void> {
  const product = await loadProductForSale(tx, entry.productId);
  if (!product) return;
  const prevVariantSales: Record<string, number | null> = {};
  for (const v of product.variants) prevVariantSales[v.id] = v.salePriceNGN;

  await tx.saleProduct.update({
    where: { id: entry.id },
    data: {
      prevIsOnSale: product.isOnSale,
      prevSaleEndsAt: product.saleEndsAt,
      prevVariantSales,
    },
  });

  const nextVariants = product.variants.map((v) => ({
    ...v,
    salePriceNGN: salePriceFor(v.priceNGN, entry.percentOff),
  }));
  for (const v of nextVariants) {
    await tx.productVariant.update({ where: { id: v.id }, data: { salePriceNGN: v.salePriceNGN } });
  }
  const min = derivedCatalogMinNGN(nextVariants, true, product.optionGroup?.options);
  await tx.product.update({
    where: { id: product.id },
    data: {
      isOnSale: true,
      saleEndsAt: endsAt,
      ...(nextVariants.length ? { priceNGN: min, basePriceNGN: min } : {}),
    },
  });
}

async function restoreEntry(
  tx: Tx,
  entry: {
    productId: string;
    prevIsOnSale: boolean | null;
    prevSaleEndsAt: Date | null;
    prevVariantSales: Prisma.JsonValue | null;
  },
): Promise<void> {
  const product = await loadProductForSale(tx, entry.productId);
  if (!product) return;
  const prev =
    entry.prevVariantSales && typeof entry.prevVariantSales === "object" && !Array.isArray(entry.prevVariantSales)
      ? (entry.prevVariantSales as Record<string, number | null>)
      : {};
  const nextVariants = product.variants.map((v) => {
    // A size added during the sale keeps what admin gave it.
    if (!(v.id in prev)) return v;
    const old = prev[v.id];
    return { ...v, salePriceNGN: typeof old === "number" && Number.isFinite(old) ? old : null };
  });
  for (const v of nextVariants) {
    await tx.productVariant.update({ where: { id: v.id }, data: { salePriceNGN: v.salePriceNGN } });
  }
  const isOnSale = entry.prevIsOnSale ?? false;
  const min = derivedCatalogMinNGN(nextVariants, isOnSale, product.optionGroup?.options);
  await tx.product.update({
    where: { id: product.id },
    data: {
      isOnSale,
      saleEndsAt: entry.prevSaleEndsAt ?? null,
      ...(nextVariants.length ? { priceNGN: min, basePriceNGN: min } : {}),
    },
  });
}

/** SCHEDULED → LIVE. Returns false when another runner got there first. */
export async function startSale(saleId: string, now = new Date()): Promise<boolean> {
  return prisma.$transaction(
    async (tx) => {
      const claimed = await tx.sale.updateMany({
        where: { id: saleId, status: "SCHEDULED" },
        data: { status: "LIVE", startedAt: now },
      });
      if (claimed.count !== 1) return false;
      const sale = await tx.sale.findUniqueOrThrow({
        where: { id: saleId },
        select: { endsAt: true, products: { select: { id: true, productId: true, percentOff: true } } },
      });
      for (const entry of sale.products) await applyEntry(tx, entry, sale.endsAt);
      return true;
    },
    { timeout: 60_000 },
  );
}

/** LIVE → ENDED, putting every product back. Returns false when it was not LIVE. */
export async function endSale(saleId: string, now = new Date()): Promise<boolean> {
  return prisma.$transaction(
    async (tx) => {
      const claimed = await tx.sale.updateMany({
        where: { id: saleId, status: "LIVE" },
        data: { status: "ENDED", endedAt: now },
      });
      if (claimed.count !== 1) return false;
      const entries = await tx.saleProduct.findMany({
        where: { saleId },
        select: { productId: true, prevIsOnSale: true, prevSaleEndsAt: true, prevVariantSales: true },
      });
      for (const entry of entries) await restoreEntry(tx, entry);
      return true;
    },
    { timeout: 60_000 },
  );
}

/** Add a product to a sale that is already live: snapshot and apply now. */
export async function applyLiveEntry(saleProductId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const entry = await tx.saleProduct.findUniqueOrThrow({
      where: { id: saleProductId },
      select: { id: true, productId: true, percentOff: true, sale: { select: { endsAt: true } } },
    });
    await applyEntry(tx, entry, entry.sale.endsAt);
  });
}

/** Take one product out of a live sale: put it back now. */
export async function restoreLiveEntry(saleProductId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const entry = await tx.saleProduct.findUniqueOrThrow({
      where: { id: saleProductId },
      select: { productId: true, prevIsOnSale: true, prevSaleEndsAt: true, prevVariantSales: true },
    });
    await restoreEntry(tx, entry);
  });
}

/** Re-price a product already in a live sale (new % or new end time). Keeps the first snapshot. */
export async function repriceLiveEntry(saleProductId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const entry = await tx.saleProduct.findUniqueOrThrow({
      where: { id: saleProductId },
      select: { productId: true, percentOff: true, sale: { select: { endsAt: true } } },
    });
    const product = await loadProductForSale(tx, entry.productId);
    if (!product) return;
    const nextVariants = product.variants.map((v) => ({
      ...v,
      salePriceNGN: salePriceFor(v.priceNGN, entry.percentOff),
    }));
    for (const v of nextVariants) {
      await tx.productVariant.update({ where: { id: v.id }, data: { salePriceNGN: v.salePriceNGN } });
    }
    const min = derivedCatalogMinNGN(nextVariants, true, product.optionGroup?.options);
    await tx.product.update({
      where: { id: product.id },
      data: {
        isOnSale: true,
        saleEndsAt: entry.sale.endsAt,
        ...(nextVariants.length ? { priceNGN: min, basePriceNGN: min } : {}),
      },
    });
  });
}

export type SaleSyncResult = { started: string[]; ended: string[] };

/** Start every sale whose start has come and end every one whose end has passed. Idempotent. */
export async function syncSales(now = new Date()): Promise<SaleSyncResult> {
  const result: SaleSyncResult = { started: [], ended: [] };
  // End first, so a product moving from one sale straight into the next is put back before it is re-priced.
  const toEnd = await prisma.sale.findMany({
    where: { status: "LIVE", endsAt: { lte: now } },
    select: { id: true },
  });
  for (const s of toEnd) {
    if (await endSale(s.id, now)) result.ended.push(s.id);
  }
  const toStart = await prisma.sale.findMany({
    where: { status: "SCHEDULED", startsAt: { lte: now } },
    orderBy: { startsAt: "asc" },
    select: { id: true, endsAt: true },
  });
  for (const s of toStart) {
    if (s.endsAt <= now) {
      // Its whole window passed while nothing ran. Never apply it.
      await prisma.sale.updateMany({
        where: { id: s.id, status: "SCHEDULED" },
        data: { status: "ENDED", endedAt: now },
      });
      continue;
    }
    if (await startSale(s.id, now)) result.started.push(s.id);
  }
  if (result.started.length || result.ended.length) {
    try {
      const { revalidatePath } = await import("next/cache");
      revalidatePath("/", "layout");
    } catch {
      /* called during a render, or outside Next: pages pick it up on their own revalidate */
    }
  }
  return result;
}

const SYNC_EVERY_MS = 15_000;
let lastSyncAt = 0;
let inFlight: Promise<unknown> | null = null;

/**
 * Cheap guard for the shop's reads. Runs syncSales at most every 15s per process.
 * Pass force for checkout, where the charged price must be right to the second.
 */
export async function ensureSalesCurrent(opts: { force?: boolean } = {}): Promise<void> {
  if (process.env.SKIP_DB_BUILD === "1") return;
  const now = Date.now();
  if (!opts.force && now - lastSyncAt < SYNC_EVERY_MS) return;
  lastSyncAt = now;
  if (inFlight) {
    await inFlight.catch(() => undefined);
    if (!opts.force) return;
  }
  inFlight = syncSales(new Date(now));
  try {
    await inFlight;
  } catch (err) {
    console.error(JSON.stringify({ sales: true, error: err instanceof Error ? err.message : String(err) }));
  } finally {
    inFlight = null;
  }
}

/**
 * Products already in another sale whose window overlaps [startsAt, endsAt).
 * One product, one sale at a time — two sales would fight over its prices.
 */
export async function overlappingSaleProducts(params: {
  productIds: string[];
  startsAt: Date;
  endsAt: Date;
  excludeSaleId?: string;
}): Promise<Array<{ productId: string; productName: string; saleName: string }>> {
  if (!params.productIds.length) return [];
  const rows = await prisma.saleProduct.findMany({
    where: {
      productId: { in: params.productIds },
      sale: {
        status: { in: ["SCHEDULED", "LIVE"] },
        ...(params.excludeSaleId ? { id: { not: params.excludeSaleId } } : {}),
        startsAt: { lt: params.endsAt },
        endsAt: { gt: params.startsAt },
      },
    },
    select: { productId: true, product: { select: { name: true } }, sale: { select: { name: true } } },
  });
  return rows.map((r) => ({ productId: r.productId, productName: r.product.name, saleName: r.sale.name }));
}
