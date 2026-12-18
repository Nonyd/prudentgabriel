"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";
import { Heart } from "lucide-react";
import { formatPrice } from "@/lib/utils";

export type WishlistItemView = {
  id: string;
  productId: string;
  name: string;
  slug: string;
  price: number;
  imageUrl: string | null;
  defaultVariantId: string | null;
  defaultSize: string | null;
};

export function WishlistClient({ items: initial }: { items: WishlistItemView[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function remove(productId: string) {
    setBusyId(productId);
    try {
      const res = await fetch(`/api/account/wishlist/${productId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed");
      setItems((list) => list.filter((i) => i.productId !== productId));
      toast.success("Removed from wishlist");
      router.refresh();
    } catch {
      toast.error("Could not remove item");
    } finally {
      setBusyId(null);
    }
  }

  if (items.length === 0) {
    return (
      <div className="calm-account-card flex flex-col items-center px-6 py-14 text-center">
        <Heart className="h-9 w-9 text-sand" strokeWidth={1.25} aria-hidden />
        <p className="mt-4 font-display text-2xl text-choc dark:text-cream">Your wishlist is empty</p>
        <p className="mt-1 font-sans text-sm text-text-mid">Save pieces you love while you browse.</p>
        <Link href="/rtw" className="calm-account-btn mt-6">
          Browse the collection
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item, i) => (
        <article
          key={item.id}
          className="calm-account-card calm-account-lift calm-account-rise relative flex flex-col overflow-hidden"
          style={{ "--d": `${0.1 + Math.min(i, 8) * 0.04}s` } as React.CSSProperties}
        >
          <div className="calm-account-swatch relative aspect-[4/5]" data-tone={(i + 1) % 5}>
            {item.imageUrl ? (
              <Image src={item.imageUrl} alt="" fill className="object-cover" sizes="(max-width:640px) 100vw, 360px" />
            ) : null}
          </div>
          <div className="flex items-center gap-3 px-3.5 py-3">
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-sans text-[15px] font-medium text-choc dark:text-cream">
                <Link
                  href={`/shop/${item.slug}`}
                  className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
                >
                  {item.name}
                </Link>
              </h2>
              <p className="font-sans text-[13px] text-text-mid">{formatPrice(item.price, "NGN")}</p>
            </div>
            <button
              type="button"
              disabled={busyId === item.productId}
              onClick={() => remove(item.productId)}
              className="relative z-[1] inline-flex min-h-[40px] shrink-0 items-center rounded-full border border-sand px-3.5 font-sans text-[13px] text-text-mid transition-colors hover:border-nut hover:text-choc disabled:opacity-50 dark:text-cream"
              aria-label={`Remove ${item.name} from wishlist`}
            >
              {busyId === item.productId ? "Removing…" : "Remove"}
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
