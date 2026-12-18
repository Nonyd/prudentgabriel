"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { syncBag } from "@/lib/cart-client";
import { isUnsavedLine } from "@/lib/bag-lines";
import { ESSENTIAL_CART_STORAGE_KEY } from "@/lib/cookie-consent";
import { useCartStore } from "@/store/cartStore";

export function CartSyncProvider({ children }: { children: React.ReactNode }) {
  const { status } = useSession();
  const hasUnsaved = useCartStore((s) => s.items.some((i) => isUnsavedLine(i.id)));

  useEffect(() => {
    if (status === "unauthenticated") useCartStore.setState({ synced: false });
    if (status === "authenticated") void syncBag();
  }, [status, hasUnsaved]);

  // A change made in another tab shows here too.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === ESSENTIAL_CART_STORAGE_KEY) void useCartStore.persist.rehydrate();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return <>{children}</>;
}
