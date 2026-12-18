"use client";

import { useCallback } from "react";
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import { deleteCartLine, patchCartLine, postCartLine } from "@/lib/cart-client";
import {
  applyGuestSizeChange,
  capGuestQuantity,
  type BagSizeOption,
} from "@/lib/bag-size";
import { isUnsavedLine, unsavedLineId } from "@/lib/bag-lines";
import { bagErrorMessage } from "@/lib/quick-add";
import { effectiveUnitNGN, variantAmountInCurrency } from "@/lib/pricing";
import { useCartStore, type CartItem } from "@/store/cartStore";
import { useCurrencyStore } from "@/store/currencyStore";
import { sendAddToBagEvent } from "@/components/analytics/PageBeacon";

export type AddToBagResult = { ok: true } | { ok: false; error: string };

export type AddToBagOptions = {
  toastOnError?: boolean;
  openOnSuccess?: boolean;
};

export function useBagActions() {
  const { status } = useSession();
  const addItem = useCartStore((s) => s.addItem);
  const removeItem = useCartStore((s) => s.removeItem);
  const replaceItems = useCartStore((s) => s.replaceItems);
  const openCart = useCartStore((s) => s.openCart);
  const authenticated = status === "authenticated";
  const rates = useCurrencyStore((s) => s.rates);
  // While the sign-in is still being read, a line with a saved id belongs to an account.
  const isSaved = (id: string) => authenticated || (status === "loading" && !isUnsavedLine(id));

  const addToBag = async (
    item: Omit<CartItem, "id"> & { id?: string },
    opts?: AddToBagOptions,
  ): Promise<AddToBagResult> => {
    const toastOnError = opts?.toastOnError !== false;
    const openOnSuccess = opts?.openOnSuccess !== false;
    if (!authenticated) {
      if (item.sizeMode === "CUSTOM") {
        const gate = await fetch("/api/shop/custom-gate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId: item.productId }),
        });
        const body = (await gate.json().catch(() => ({}))) as { error?: string };
        if (!gate.ok) {
          const message = bagErrorMessage(body.error);
          if (toastOnError) toast.error(message);
          return { ok: false, error: message };
        }
      }
      addItem(
        {
          ...item,
          id:
            item.id ?? unsavedLineId(item),
        },
        { open: openOnSuccess },
      );
      sendAddToBagEvent();
      return { ok: true };
    }
    const result = await postCartLine({
      productId: item.productId,
      variantId: item.sizeMode === "CUSTOM" ? null : item.variantId,
      colorId: item.colorId ?? null,
      quantity: item.quantity,
      sizeMode: item.sizeMode,
      measurements: item.measurements?.map((m) => ({
        key: m.key,
        value: m.typedValue,
        unit: m.typedUnit,
      })),
      typedUnit: item.typedUnit === "in" || item.typedUnit === "cm" ? item.typedUnit : undefined,
      optionId: item.optionId ?? null,
    });
    if (!result.ok) {
      const message = bagErrorMessage(result.error);
      if (toastOnError) toast.error(message);
      return { ok: false, error: message };
    }
    if (openOnSuccess) openCart();
    sendAddToBagEvent();
    return { ok: true };
  };

  const changeQty = async (id: string, qty: number) => {
    if (qty < 1) {
      return removeFromBag(id);
    }
    if (!isSaved(id)) {
      // Changed while signed out, so it is now this browser's own line.
      replaceItems(
        useCartStore
          .getState()
          .items.map((i) => (i.id === id ? { ...i, id: unsavedLineId(i), quantity: capGuestQuantity(qty) } : i)),
      );
      return true;
    }
    const result = await patchCartLine(id, { quantity: qty });
    if (!result.ok) {
      toast.error(result.error ?? "Could not update quantity");
    }
    return result.ok;
  };

  const changeSize = async (id: string, option: BagSizeOption, isOnSale = false): Promise<boolean> => {
    if (!isSaved(id)) {
      const items = useCartStore.getState().items;
      const line = items.find((i) => i.id === id);
      if (!line || line.sizeMode === "CUSTOM") return false;
      const priced = applyGuestSizeChange(line, option);
      const product = { isOnSale, priceUSD: option.priceUSD, priceGBP: option.priceGBP };
      const adj = line.optionAdjustmentNGN ?? 0;
      const withPrices: CartItem = {
        ...priced,
        priceNGN: effectiveUnitNGN(option, isOnSale, adj),
        priceUSD: variantAmountInCurrency(option, product, "USD", rates, adj),
        priceGBP: variantAmountInCurrency(option, product, "GBP", rates, adj),
      };
      const rest = items.filter((i) => i.id !== id);
      const clash = rest.find((i) => i.id === withPrices.id);
      if (clash) {
        const merged = capGuestQuantity(clash.quantity + withPrices.quantity);
        replaceItems(
          rest
            .filter((i) => i.id !== clash.id)
            .concat({ ...clash, ...withPrices, quantity: merged }),
        );
      } else {
        replaceItems(rest.concat(withPrices));
      }
      return true;
    }
    const result = await patchCartLine(id, { variantId: option.id });
    if (!result.ok) {
      toast.error(bagErrorMessage(result.error));
      return false;
    }
    return true;
  };

  const refreshGuestStock = useCallback(async () => {
    if (status !== "unauthenticated") return;
  }, [status]);

  const removeFromBag = async (id: string) => {
    if (!isSaved(id)) {
      removeItem(id);
      return true;
    }
    const result = await deleteCartLine(id);
    if (!result.ok) {
      toast.error(result.error ?? "Could not remove item");
      return false;
    }
    return true;
  };

  return { addToBag, changeQty, changeSize, refreshGuestStock, removeFromBag, authenticated };
}
