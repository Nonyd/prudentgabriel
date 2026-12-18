import Link from "next/link";
import type { ShippingDueItem } from "@/lib/shipping/due";

/** "Shipping payment pending" on her dashboard and orders, one row per order, each with its pay button. */
export function ShippingDueBanner({ items, className }: { items: ShippingDueItem[]; className?: string }) {
  if (items.length === 0) return null;
  return (
    <section
      className={`calm-account-card border-l-[3px] !border-l-[#c9a84c] px-5 py-5 md:px-6 ${className ?? ""}`}
      aria-label="Shipping payment pending"
    >
      <span className="calm-chip" data-tone="needs">
        Shipping to pay
      </span>
      <ul className="mt-3 space-y-4">
        {items.map((it) => (
          <li key={it.orderId} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-display text-[22px] font-semibold leading-tight text-choc dark:text-cream">
                Shipping for order #{it.orderNumber}
              </p>
              <p className="mt-0.5 font-sans text-[14px] text-text-mid">
                {it.amountLabel} due{it.includesPiece ? " (your piece and shipping)" : ""}
                {it.carrier ? ` · ${it.carrier}` : ""}
              </p>
            </div>
            {it.underReview ? (
              <p className="calm-account-inset shrink-0 px-3 py-2 font-sans text-[13px] text-text-mid sm:max-w-[260px]">
                Receipt received. We are checking it and will email you once it is confirmed.
              </p>
            ) : (
              <Link href={it.payPath} className="calm-account-btn shrink-0 self-start sm:self-auto">
                Pay shipping
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
