import { create } from "zustand";
import { persist } from "zustand/middleware";
import { capGuestQuantity } from "@/lib/bag-size";
import { mergeKey } from "@/lib/cart-merge";
import { ESSENTIAL_CART_STORAGE_KEY } from "@/lib/cookie-consent";

export interface CartItem {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  variantId: string;
  size: string;
  colorId?: string;
  color?: string;
  colorHex?: string;
  imageUrl: string;
  priceNGN: number;
  priceUSD: number;
  priceGBP: number;
  quantity: number;
  /** ShopCategory slug — coupon scope */
  category?: string;
  sizeMode?: "STANDARD" | "CUSTOM";
  measurements?: {
    key: string;
    label: string;
    valueCm: number;
    typedValue: number;
    typedUnit: "cm" | "in";
  }[];
  typedUnit?: string;
  surchargeNGN?: number;
  customLeadTimeDays?: number;
  customReturnable?: boolean;
  optionId?: string;
  optionLabel?: string;
  optionAdjustmentNGN?: number;
}

interface CartStore {
  items: CartItem[];
  /** Signed in: the saved bag has answered since this page opened. */
  synced: boolean;
  isOpen: boolean;
  isSearchOpen: boolean;
  totalItems: number;
  totalNGN: number;

  openCart: () => void;
  closeCart: () => void;
  openSearch: () => void;
  closeSearch: () => void;
  addItem: (item: CartItem, opts?: { open?: boolean }) => void;
  removeItem: (id: string) => void;
  updateQty: (id: string, qty: number) => void;
  clearCart: () => void;
  replaceItems: (items: CartItem[]) => void;
}

/** Pieces and their totals always change together. */
export function bagState(items: CartItem[]) {
  return {
    items,
    totalItems: items.reduce((sum, i) => sum + i.quantity, 0),
    totalNGN: items.reduce((sum, i) => sum + i.priceNGN * i.quantity, 0),
  };
}

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      synced: false,
      isOpen: false,
      isSearchOpen: false,
      totalItems: 0,
      totalNGN: 0,

      openCart: () => set({ isOpen: true }),
      closeCart: () => set({ isOpen: false }),
      openSearch: () => set({ isSearchOpen: true }),
      closeSearch: () => set({ isSearchOpen: false }),

      addItem: (item, opts) => {
        const { items } = get();
        const existing =
          items.find((i) => i.id === item.id) ?? items.find((i) => mergeKey(i) === mergeKey(item));
        let newItems: CartItem[];

        if (existing) {
          const nextQty =
            existing.sizeMode === "CUSTOM"
              ? item.quantity
              : capGuestQuantity(existing.quantity + item.quantity);
          newItems = items.map((i) =>
            i.id === existing.id ? { ...i, ...item, quantity: nextQty } : i,
          );
        } else {
          newItems = [
            ...items,
            {
              ...item,
              quantity: capGuestQuantity(item.quantity),
            },
          ];
        }

        set({
          items: newItems,
          totalItems: newItems.reduce((sum, i) => sum + i.quantity, 0),
          totalNGN: newItems.reduce((sum, i) => sum + i.priceNGN * i.quantity, 0),
          ...(opts?.open === false ? {} : { isOpen: true }),
        });
      },

      removeItem: (id) => {
        const newItems = get().items.filter((i) => i.id !== id);
        set({
          items: newItems,
          totalItems: newItems.reduce((sum, i) => sum + i.quantity, 0),
          totalNGN: newItems.reduce((sum, i) => sum + i.priceNGN * i.quantity, 0),
        });
      },

      updateQty: (id, qty) => {
        if (qty < 1) {
          get().removeItem(id);
          return;
        }
        const newItems = get().items.map((i) =>
          i.id === id ? { ...i, quantity: capGuestQuantity(qty) } : i,
        );
        set({
          items: newItems,
          totalItems: newItems.reduce((sum, i) => sum + i.quantity, 0),
          totalNGN: newItems.reduce((sum, i) => sum + i.priceNGN * i.quantity, 0),
        });
      },

      clearCart: () => set({ items: [], totalItems: 0, totalNGN: 0 }),
      replaceItems: (incoming: CartItem[]) => {
        const items = incoming.map((i) => ({
          ...i,
          quantity: capGuestQuantity(i.quantity),
        }));
        set({
          items,
          totalItems: items.reduce((sum, i) => sum + i.quantity, 0),
          totalNGN: items.reduce((sum, i) => sum + i.priceNGN * i.quantity, 0),
        });
      },
    }),
    {
      name: ESSENTIAL_CART_STORAGE_KEY,
      partialize: (state) => ({ items: state.items }),
      merge: (persisted, current) => {
        const stored = (persisted as { items?: CartItem[] } | undefined)?.items ?? [];
        return {
          ...current,
          ...bagState(stored.map((i) => ({ ...i, quantity: capGuestQuantity(i.quantity) }))),
        };
      },
    },
  ),
);
