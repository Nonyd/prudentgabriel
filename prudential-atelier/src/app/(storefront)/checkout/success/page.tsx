"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Check, ShoppingBag } from "lucide-react";
import { useCartStore } from "@/store/cartStore";
import { formatPrice } from "@/lib/utils";
import { rtwTrackerStatusLabel } from "@/lib/rtw-tracker";
import { CheckoutTop } from "@/components/checkout/CheckoutTop";
import type { PublicRtwOrderDto } from "@/lib/public-pii-dtos";

function SuccessInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { status } = useSession();
  const orderNumber = searchParams.get("order");
  const emailParam = searchParams.get("email") ?? "";

  const [order, setOrder] = useState<PublicRtwOrderDto | null>(null);
  const [lookupFailed, setLookupFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!orderNumber) {
      router.replace("/rtw");
      return;
    }
    const q = emailParam ? `?email=${encodeURIComponent(emailParam)}` : "";
    void fetch(`/api/orders/${encodeURIComponent(orderNumber)}${q}`)
      .then(async (r) => {
        if (!r.ok) {
          setLookupFailed(true);
          setOrder(null);
          setLoaded(true);
          return;
        }
        const j = (await r.json()) as { order?: PublicRtwOrderDto | null };
        const next = j.order ?? null;
        setOrder(next);
        setLookupFailed(!next);
        setLoaded(true);
        if (next?.paymentStatus === "PAID") {
          useCartStore.getState().clearCart();
        }
      })
      .catch(() => {
        setLookupFailed(true);
        setOrder(null);
        setLoaded(true);
      });
  }, [orderNumber, emailParam, router]);

  // Only a paid order is celebrated; one still waiting for its transfer is not.
  useEffect(() => {
    if (order?.paymentStatus !== "PAID") return;
    void import("canvas-confetti").then((m) =>
      m.default({ particleCount: 100, spread: 70, colors: ["#442913", "#C9A84C", "#F7F2EC"], origin: { y: 0.3 }, disableForReducedMotion: true }),
    );
  }, [order?.paymentStatus]);

  if (!orderNumber) return null;

  const paidLabel =
    order?.paid != null
      ? formatPrice(order.paid.amount, order.paid.currency)
      : null;

  const paid = order?.paymentStatus === "PAID";

  return (
    <div className="ckc-done">
      <div className="ckc-done-card">
        <span className={paid ? "ckc-done-mark" : "ckc-done-mark is-wait"}>
          {paid ? <Check size={30} strokeWidth={2.4} aria-hidden /> : <ShoppingBag size={28} strokeWidth={1.6} aria-hidden />}
        </span>
        <h1 className="ckc-h1">{paid ? "Thank you" : "Your order"}</h1>
        <p className="ckc-lede">
          Order {orderNumber}
          {order ? ` · ${rtwTrackerStatusLabel(order.status, order.paymentStatus)}` : ""}
        </p>
        {emailParam && order ? <p className="ckc-lede">A confirmation is on its way to {emailParam}.</p> : null}

        {lookupFailed && !order ? (
          <p className="ckc-err" role="alert">
            We could not open this order. Use the link in your email.
          </p>
        ) : null}

        {loaded && order ? (
          <ul className="ckc-done-items">
            {order.items.map((it, i) => (
              <li key={i}>
                <span>{[it.name, it.size].filter(Boolean).join(" · ")}</span>
                <span>×{it.quantity}</span>
              </li>
            ))}
            {paidLabel ? (
              <li>
                <strong>{paid ? "Paid" : "Total"}</strong>
                <strong>{paidLabel}</strong>
              </li>
            ) : null}
          </ul>
        ) : null}

        <div className="ckc-done-act">
          <Link href="/rtw" className="ckc-btn">
            Keep shopping
          </Link>
          {status === "authenticated" ? (
            <Link href="/account/orders" className="ckc-btn is-go">
              See my orders
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <div className="ckc">
      <CheckoutTop />
      <Suspense fallback={<div className="ckc-done">Loading…</div>}>
        <SuccessInner />
      </Suspense>
    </div>
  );
}
