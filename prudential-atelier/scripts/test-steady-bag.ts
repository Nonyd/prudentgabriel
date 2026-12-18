/** The bag: changes run in order, saved copies never come back, unsaved pieces are never lost. */
import assert from "node:assert/strict";
import { createBagQueue, isUnsavedLine, unsavedLineId, withUnsaved } from "../src/lib/bag-lines";
import { planGuestServerMerge } from "../src/lib/cart-merge";
import { bagState, useCartStore, type CartItem } from "../src/store/cartStore";

const line = (id: string, variantId: string, quantity = 1, extra: Partial<CartItem> = {}): CartItem => ({
  id, variantId, quantity, productId: `p${variantId}`, productName: variantId, productSlug: variantId,
  size: "10", imageUrl: "", priceNGN: 100, priceUSD: 1, priceGBP: 1, ...extra,
});

async function main() {
  const saved = line("cmxsskq300007re8xpcyt6d4a", "v1");
  assert.equal(isUnsavedLine(saved.id), false, "a saved line is known as saved");
  for (const l of [line("", "v1"), line("", "v1", 1, { optionId: "o", colorId: "c" }), line("", "v1", 1, { sizeMode: "CUSTOM" })])
    assert.equal(isUnsavedLine(unsavedLineId(l)), true, "every browser id is known as unsaved");

  const fresh = line(unsavedLineId(line("", "v2")), "v2", 2);
  assert.deepEqual(withUnsaved([], [saved, fresh]).map((i) => i.variantId), ["v2"], "a removed or paid piece stays gone, an unsaved one stays");
  assert.deepEqual(withUnsaved([{ ...saved, id: "cmx2", variantId: "v2", productId: "pv2" }], [fresh]).length, 1, "a piece saved meanwhile is not doubled");
  assert.deepEqual(planGuestServerMerge([fresh], [saved]).create.map((i) => i.variantId), ["v2"]);

  const enqueue = createBagQueue();
  const done: string[] = [];
  const job = (n: string, ms: number, fail = false) =>
    enqueue(async (isLast) => {
      await new Promise((r) => setTimeout(r, ms));
      done.push(n + (isLast() ? " last" : ""));
      if (fail) throw new Error(n);
    });
  await Promise.all([job("a", 30), job("b", 10, true).catch(() => undefined), job("c", 1)]);
  assert.deepEqual(done, ["a", "b", "c last"], "slow answers keep her order, a failure blocks nothing, only the last refreshes");

  const s = useCartStore.getState();
  s.replaceItems([saved]);
  s.addItem({ ...line(unsavedLineId(saved), "v1", 2), productId: saved.productId }, { open: false });
  const now = useCartStore.getState();
  assert.equal(now.items.length, 1, "signed out, the same piece joins the line already there");
  assert.equal(now.totalItems, 3, "the count matches the pieces");
  assert.deepEqual(bagState([]), { items: [], totalItems: 0, totalNGN: 0 });
  console.log("test-steady-bag: ok");
}
void main().catch((e) => { console.error(e); process.exit(1); });
