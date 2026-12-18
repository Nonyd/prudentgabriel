"use client";

import toast from "react-hot-toast";
import { createBagQueue, isUnsavedLine, withUnsaved } from "@/lib/bag-lines";
import { mergeKey, planGuestServerMerge } from "@/lib/cart-merge";
import { bagErrorMessage } from "@/lib/quick-add";
import { bagState, useCartStore, type CartItem } from "@/store/cartStore";
import { effectiveUnitNGN, variantAmountInCurrency } from "@/lib/pricing";

type ServerCartRow = {
  id: string;
  quantity: number;
  productId: string;
  variantId: string | null;
  colorId: string | null;
  sizeMode?: "STANDARD" | "CUSTOM";
  measurements?: CartItem["measurements"];
  typedUnit?: string | null;
  surchargeNGN?: number;
  optionId?: string | null;
  option?: { id: string; label: string; priceAdjustmentNGN: number } | null;
  product: {
    id: string;
    name: string;
    slug: string;
    category: string;
    isOnSale: boolean;
    priceNGN?: number;
    priceUSD: number | null;
    priceGBP: number | null;
    customLeadTimeDays?: number | null;
    customReturnable?: boolean | null;
    images: { url: string }[];
    variants?: {
      priceNGN: number;
      salePriceNGN: number | null;
      priceUSD: number | null;
      priceGBP: number | null;
    }[];
  };
  variant: {
    id: string;
    size: string;
    priceNGN: number;
    salePriceNGN: number | null;
    priceUSD: number | null;
    priceGBP: number | null;
  } | null;
  color: { name: string; hex: string } | null;
};

function serverRowToCartItem(
  row: ServerCartRow,
  rates: { NGN: number; USD: number; GBP: number },
): CartItem {
  const sizeMode = row.sizeMode === "CUSTOM" ? "CUSTOM" : "STANDARD";
  const priceSource = row.variant ?? row.product.variants?.[0];
  const optionAdj = row.option?.priceAdjustmentNGN ?? 0;
  const unitBase = priceSource
    ? effectiveUnitNGN(priceSource, row.product.isOnSale, optionAdj)
    : (row.product.priceNGN ?? 0) + optionAdj;
  const unit = unitBase + (row.surchargeNGN ?? 0);
  const img = row.product.images[0]?.url ?? "";
  const priced = { isOnSale: row.product.isOnSale, priceUSD: row.product.priceUSD, priceGBP: row.product.priceGBP };
  return {
    id: row.id,
    productId: row.productId,
    productName: row.product.name,
    productSlug: row.product.slug,
    variantId: row.variantId ?? `custom:${row.productId}`,
    size: sizeMode === "CUSTOM" ? "Custom" : (row.variant?.size ?? ""),
    colorId: row.colorId ?? undefined,
    color: row.color?.name,
    colorHex: row.color?.hex,
    imageUrl: img,
    priceNGN: unit,
    priceUSD: priceSource
      ? variantAmountInCurrency(priceSource, priced, "USD", rates, optionAdj) + (row.surchargeNGN ?? 0) * rates.USD
      : unit * rates.USD,
    priceGBP: priceSource
      ? variantAmountInCurrency(priceSource, priced, "GBP", rates, optionAdj) + (row.surchargeNGN ?? 0) * rates.GBP
      : unit * rates.GBP,
    quantity: row.quantity,
    category: row.product.category,
    sizeMode,
    measurements: row.measurements,
    typedUnit: row.typedUnit ?? undefined,
    surchargeNGN: row.surchargeNGN,
    customLeadTimeDays: row.product.customLeadTimeDays ?? undefined,
    customReturnable: row.product.customReturnable ?? undefined,
    optionId: row.optionId ?? row.option?.id ?? undefined,
    optionLabel: row.option?.label,
    optionAdjustmentNGN: optionAdj,
  };
}

async function loadRates(): Promise<{ NGN: number; USD: number; GBP: number }> {
  try {
    const ratesRes = await fetch("/api/currency/rates");
    const rates = (await ratesRes.json()) as { NGN: number; USD: number; GBP: number };
    return {
      NGN: 1,
      USD: rates.USD > 0 ? rates.USD : 0.00065,
      GBP: rates.GBP > 0 ? rates.GBP : 0.00052,
    };
  } catch {
    return { NGN: 1, USD: 0.00065, GBP: 0.00052 };
  }
}

type BagResult = { ok: boolean; error?: string };
type Reply = { ok: boolean; status: number; error?: string };

const enqueue = createBagQueue();

/** Status 0 means the request never got an answer. */
async function send(url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown): Promise<Reply> {
  try {
    const res = await fetch(url, {
      method,
      ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: res.ok, status: res.status, error: data.error };
  } catch {
    return { ok: false, status: 0 };
  }
}

async function fetchSavedBag(): Promise<CartItem[] | null> {
  try {
    const [rates, res] = await Promise.all([loadRates(), fetch("/api/cart", { cache: "no-store" })]);
    if (!res.ok) return null;
    const json = (await res.json()) as { items?: ServerCartRow[]; removed?: string[] };
    if (json.removed?.length) {
      toast(`${json.removed.join(", ")} ${json.removed.length === 1 ? "is" : "are"} no longer available and ${json.removed.length === 1 ? "was" : "were"} taken out of your bag.`);
    }
    return (json.items ?? []).map((r) => serverRowToCartItem(r, rates));
  } catch {
    return null;
  }
}

function showBag(items: CartItem[]) {
  const same = JSON.stringify(items) === JSON.stringify(useCartStore.getState().items);
  if (!same) useCartStore.setState(bagState(items));
}

/** Show the saved bag, unless another change of hers is already waiting. */
async function refreshBag(isLast: () => boolean): Promise<boolean> {
  if (!isLast()) return true;
  const saved = await fetchSavedBag();
  if (!saved) return false;
  if (isLast()) showBag(withUnsaved(saved, useCartStore.getState().items));
  return true;
}

function lineBody(line: CartItem) {
  return {
    productId: line.productId,
    variantId: line.sizeMode === "CUSTOM" ? null : line.variantId,
    colorId: line.colorId ?? null,
    quantity: line.quantity,
    sizeMode: line.sizeMode,
    measurements: line.measurements?.map((m) => ({ key: m.key, value: m.typedValue, unit: m.typedUnit })),
    optionId: line.optionId ?? null,
  };
}

export async function postCartLine(line: {
  productId: string;
  variantId?: string | null;
  colorId?: string | null;
  quantity: number;
  sizeMode?: "STANDARD" | "CUSTOM";
  measurements?: { key: string; value: number; unit: "cm" | "in" }[];
  typedUnit?: "cm" | "in";
  optionId?: string | null;
}): Promise<BagResult> {
  return enqueue(async (isLast) => {
    const reply = await send("/api/cart", "POST", line);
    const shown = await refreshBag(isLast);
    if (!reply.ok) return { ok: false, error: bagErrorMessage(reply.error) };
    return shown ? { ok: true } : { ok: false, error: "Could not refresh bag" };
  });
}

/** The saved id of a line, even if it was saved only after she pressed the button. */
async function savedIdOf(line: CartItem): Promise<string | null> {
  if (!isUnsavedLine(line.id)) return line.id;
  const key = mergeKey(line);
  return (await fetchSavedBag())?.find((i) => mergeKey(i) === key)?.id ?? null;
}

async function changeSavedLine(
  itemId: string,
  optimistic: (items: CartItem[]) => CartItem[],
  request: (url: string) => Promise<Reply>,
  fallback: string,
): Promise<BagResult> {
  const before = useCartStore.getState().items;
  const line = before.find((i) => i.id === itemId);
  showBag(optimistic(before));
  return enqueue(async (isLast) => {
    const id = line ? await savedIdOf(line) : itemId;
    // Not saved yet: the change already stands in this browser and is saved with the piece.
    if (!id) return { ok: true };
    const reply = await request(`/api/cart/${encodeURIComponent(id)}`);
    const shown = await refreshBag(isLast);
    if (reply.ok) return { ok: true };
    if (!shown && isLast()) showBag(before);
    return { ok: false, error: reply.error ?? fallback };
  });
}

export async function patchCartLine(
  itemId: string,
  body: { quantity?: number; variantId?: string },
): Promise<BagResult> {
  return changeSavedLine(
    itemId,
    (items) =>
      body.quantity == null ? items : items.map((i) => (i.id === itemId ? { ...i, quantity: body.quantity! } : i)),
    (url) => send(url, "PATCH", body),
    "Could not update bag",
  );
}

export async function deleteCartLine(itemId: string): Promise<BagResult> {
  return changeSavedLine(
    itemId,
    (items) => items.filter((i) => i.id !== itemId),
    async (url) => {
      const reply = await send(url, "DELETE");
      // Already gone, for example removed on her phone.
      return reply.status === 404 ? { ok: true, status: 200 } : reply;
    },
    "Could not remove item",
  );
}

/**
 * Bring this browser in line with her saved bag. Only pieces added here before
 * they could be saved are sent up; copies of saved lines are never sent back,
 * so a piece she removed elsewhere, or already paid for, does not return.
 * Nothing on screen changes until the joined bag is known.
 */
export async function syncBag(): Promise<boolean> {
  return enqueue(async (isLast) => {
    const saved = await fetchSavedBag();
    if (!saved) {
      useCartStore.setState({ synced: true });
      return false;
    }
    const unsaved = useCartStore.getState().items.filter((i) => isUnsavedLine(i.id));
    const plan = planGuestServerMerge(unsaved, saved);
    const refused: string[] = [];
    let latest: CartItem[] | null = saved;
    if (plan.create.length || plan.setQty.length) {
      for (const line of plan.create as CartItem[]) {
        const reply = await send("/api/cart", "POST", { ...lineBody(line), joining: true });
        // 400, 404 and 409 are a firm no. Anything else is kept here and tried again later.
        if ([400, 404, 409].includes(reply.status)) {
          refused.push(line.id);
          toast.error(`${line.productName}: ${bagErrorMessage(reply.error)}`);
        }
      }
      for (const row of plan.setQty) await send(`/api/cart/${encodeURIComponent(row.id)}`, "PATCH", { quantity: row.quantity });
      latest = await fetchSavedBag();
    }
    if (latest && isLast()) {
      const local = useCartStore.getState().items.filter((i) => !refused.includes(i.id));
      showBag(withUnsaved(latest, local));
    }
    useCartStore.setState({ synced: true });
    return latest !== null;
  });
}

export { serverRowToCartItem };
export type { ServerCartRow };
