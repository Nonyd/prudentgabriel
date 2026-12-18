import { mergeKey, type MergeLine } from "@/lib/cart-merge";
import { guestLineId } from "@/lib/bag-size";

type KeyedLine = Pick<MergeLine, "productId" | "variantId" | "colorId" | "sizeMode" | "optionId">;

/** The id a piece carries in this browser before it is saved to an account. */
export function unsavedLineId(line: {
  productId: string;
  variantId: string;
  colorId?: string | null;
  sizeMode?: string;
  optionId?: string | null;
}): string {
  return line.sizeMode === "CUSTOM"
    ? `custom:${line.productId}-${line.colorId ?? "none"}-${line.optionId ?? "none"}`
    : guestLineId(line.variantId, line.colorId, line.optionId);
}

/** Saved lines carry the database id, which never holds a dash; unsaved ids always do. */
export function isUnsavedLine(id: string): boolean {
  return id.includes("-");
}

/** Her saved bag, followed by anything in this browser that has not been saved yet. */
export function withUnsaved<T extends KeyedLine & { id: string }>(saved: T[], local: T[]): T[] {
  const keys = new Set(saved.map(mergeKey));
  return saved.concat(local.filter((l) => isUnsavedLine(l.id) && !keys.has(mergeKey(l))));
}

/**
 * Runs bag changes one at a time, in the order she made them. `isLast` is true
 * when nothing is waiting behind, so an older answer never replaces a newer one.
 */
export function createBagQueue() {
  let tail: Promise<unknown> = Promise.resolve();
  let waiting = 0;
  return function enqueue<T>(job: (isLast: () => boolean) => Promise<T>): Promise<T> {
    waiting += 1;
    const run = tail.then(() => job(() => waiting === 1)).finally(() => {
      waiting -= 1;
    });
    tail = run.catch(() => undefined);
    return run;
  };
}
