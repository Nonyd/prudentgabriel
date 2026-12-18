"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useCartStore } from "@/store/cartStore";

/**
 * False until the bag is really known: this browser's copy is read and, when
 * signed in, the saved bag has answered. Say "empty" only once this is true.
 */
export function useBagReady(): boolean {
  const { status } = useSession();
  const synced = useCartStore((s) => s.synced);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted && (status === "unauthenticated" || (status === "authenticated" && synced));
}
