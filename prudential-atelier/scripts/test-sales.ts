/**
 * Timed sales (Admin → Sales): price maths and the shape of the admin input.
 * No database. The start/end round trip is checked on staging.
 *
 *   pnpm exec tsx --tsconfig tsconfig.scripts.json --import ./scripts/test-db-guard.ts scripts/test-sales.ts
 */
import "./preload-test-env";
import { salePriceFor } from "../src/lib/sales";
import { effectiveUnitNGN, resolveCurrencyOverride, variantAmountInCurrency } from "../src/lib/pricing";
import { saleAdminSchema } from "../src/validations/sale";
import { CRON_CATALOG } from "../src/lib/cron/catalog";

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(`FAIL: ${message}`);
}

// 1. % off → whole-naira sale price, clamped to 1–90%.
assert(salePriceFor(200_000, 50) === 100_000, "50% of ₦200,000 is ₦100,000");
assert(salePriceFor(185_500, 30) === 129_850, "30% of ₦185,500 is ₦129,850");
assert(salePriceFor(99_999, 15) === 84_999, "rounds to whole naira");
assert(salePriceFor(100_000, 0) === 99_000, "below 1% is treated as 1%");
assert(salePriceFor(100_000, 100) === 10_000, "above 90% is treated as 90%");

// 2. The sale figure only counts while isOnSale (what a sale writes).
const v = { priceNGN: 200_000, salePriceNGN: 100_000, priceUSD: 180, priceGBP: null };
assert(effectiveUnitNGN(v, true) === 100_000, "on sale → sale price");
assert(effectiveUnitNGN(v, false) === 200_000, "off sale → list price");

// 3. A USD/GBP override gets the same share off while on sale, and is untouched otherwise.
const onSale = { isOnSale: true, priceUSD: null, priceGBP: 150 };
const offSale = { ...onSale, isOnSale: false };
assert(resolveCurrencyOverride("USD", v, onSale) === 90, "variant USD override halves on a 50% sale");
assert(resolveCurrencyOverride("USD", v, offSale) === 180, "variant USD override is the list price off sale");
assert(resolveCurrencyOverride("GBP", v, onSale) === 75, "product GBP override halves on a 50% sale");
assert(resolveCurrencyOverride("NGN", v, onSale) === null, "NGN has no override");
const noSaleFigure = { priceNGN: 200_000, salePriceNGN: null, priceUSD: 180 };
assert(resolveCurrencyOverride("USD", noSaleFigure, onSale) === 180, "no sale figure → no cut");
const rates = { USD: 1500, GBP: 1900 } as unknown as Parameters<typeof variantAmountInCurrency>[3];
assert(variantAmountInCurrency(v, onSale, "USD", rates) === 90, "charged USD amount follows the sale");

// 4. Admin input.
const ok = saleAdminSchema.safeParse({
  name: "End-of-Year Sale",
  percentOff: 50,
  startsAt: "2026-12-10T23:00:00.000Z",
  endsAt: "2026-12-12T22:59:00.000Z",
  products: [
    { productId: "a", percentOff: 50 },
    { productId: "b", percentOff: 30 },
  ],
});
assert(ok.success, "a normal sale parses");
const backwards = saleAdminSchema.safeParse({
  name: "X sale",
  percentOff: 10,
  startsAt: "2026-12-12T00:00:00.000Z",
  endsAt: "2026-12-11T00:00:00.000Z",
  products: [{ productId: "a", percentOff: 10 }],
});
assert(!backwards.success, "end before start is refused");
const dup = saleAdminSchema.safeParse({
  name: "X sale",
  percentOff: 10,
  startsAt: "2026-12-11T00:00:00.000Z",
  endsAt: "2026-12-12T00:00:00.000Z",
  products: [
    { productId: "a", percentOff: 10 },
    { productId: "a", percentOff: 20 },
  ],
});
assert(!dup.success, "the same product twice is refused");
const empty = saleAdminSchema.safeParse({
  name: "X sale",
  percentOff: 10,
  startsAt: "2026-12-11T00:00:00.000Z",
  endsAt: "2026-12-12T00:00:00.000Z",
  products: [],
});
assert(!empty.success, "a sale with no products is refused");
const tooMuch = saleAdminSchema.safeParse({
  name: "X sale",
  percentOff: 95,
  startsAt: "2026-12-11T00:00:00.000Z",
  endsAt: "2026-12-12T00:00:00.000Z",
  products: [{ productId: "a", percentOff: 95 }],
});
assert(!tooMuch.success, "over 90% off is refused");

// 5. The cron job is registered every minute.
const job = CRON_CATALOG.find((j) => j.name === "sale-campaigns");
assert(job && job.schedule === "* * * * *", "sale-campaigns runs every minute");

console.log("test-sales: all checks passed");
