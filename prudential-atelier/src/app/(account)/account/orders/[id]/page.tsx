import Link from "next/link";
import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { PaymentStatus } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { OrderTimeline } from "@/components/account/OrderTimeline";
import { CustomerOrderDeleteButton } from "@/components/account/CustomerOrderDeleteButton";
import { formatSnapshotForDisplay, parseSnapshot } from "@/lib/custom-size";
import { ShippingDueBanner } from "@/components/account/ShippingDueBanner";
import { findPendingShippingReceipt, shippingAmountDueNGN, shippingDueLabel } from "@/lib/shipping/due";
import { shippingPayPath } from "@/lib/shipping/pay-link";

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  const order = await prisma.order.findFirst({
    where: { id, userId: session!.user!.id! },
    include: {
      items: { include: { product: { include: { images: true } }, variant: true } },
      shippingZone: true,
    },
  });

  if (!order) notFound();

  const earned = await prisma.pointsTransaction.findFirst({
    where: { orderId: order.id, type: "EARNED_PURCHASE" },
    select: { amount: true },
  });

  const shippingDueNGN = shippingAmountDueNGN(order);
  const shippingUnderReview = shippingDueNGN > 0 && Boolean(await findPendingShippingReceipt(order.id));
  const shippingDue =
    shippingDueNGN > 0
      ? [
          {
            orderId: order.id,
            orderNumber: order.orderNumber,
            amountNGN: shippingDueNGN,
            amountLabel: shippingDueLabel(order, shippingDueNGN),
            includesPiece: order.paymentStatus !== PaymentStatus.PAID,
            carrier: order.carrier,
            payPath: shippingPayPath(order.id),
            underReview: shippingUnderReview,
          },
        ]
      : [];

  const canDeleteOrder =
    order.paymentStatus === PaymentStatus.PENDING || order.paymentStatus === PaymentStatus.FAILED;

  const statusLabel = order.status.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());
  const statusTone =
    order.status === "CANCELLED" || order.status === "REFUNDED"
      ? "wine"
      : order.status === "DELIVERED" || order.status === "COLLECTED"
        ? "done"
        : order.paymentStatus === PaymentStatus.PENDING || order.paymentStatus === PaymentStatus.FAILED
          ? "needs"
          : "neutral";
  const placed = new Date(order.createdAt);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <Link href="/account/orders?tab=rtw" className="calm-account-back self-start">
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        Orders
      </Link>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <h1 className="calm-account-title">Order {order.orderNumber}</h1>
          <p className="calm-account-lede">
            Placed {placed.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} at{" "}
            {placed.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <span className="calm-chip" data-tone={statusTone}>
              {statusLabel}
            </span>
            {order.paymentStatus !== PaymentStatus.PAID ? (
              <span className="calm-chip" data-tone={order.paymentStatus === PaymentStatus.FAILED ? "wine" : "needs"}>
                Payment {order.paymentStatus.toLowerCase()}
              </span>
            ) : null}
          </div>
        </div>
        <a
          className="calm-account-btn-ghost shrink-0 self-start sm:self-auto"
          href={`mailto:hello@prudentgabriel.com?subject=Order%20${encodeURIComponent(order.orderNumber)}`}
        >
          Need help with this order?
        </a>
      </header>

      <ShippingDueBanner items={shippingDue} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="calm-account-card flex flex-col gap-4 px-5 py-5 sm:px-6">
            <h2 className="calm-account-h2">Where it is</h2>
            <OrderTimeline
              status={order.status}
              pickup={order.shippingMethodKind === "PICKUP"}
              madeToOrder={order.fulfilmentKind === "MADE_TO_ORDER" || order.fulfilmentKind === "MIXED"}
            />
            {order.shippingZone ? (
              <p className="font-sans text-sm text-text-mid">
                Shipping: {order.shippingZone.name} · {order.shippingZone.estimatedDays}
              </p>
            ) : null}
          </section>

          <section className="calm-account-card flex flex-col gap-3 px-5 py-5 sm:px-6">
            <h2 className="calm-account-h2">Items</h2>
            <ul className="flex flex-col divide-y divide-sand/60">
              {order.items.map((it) => {
                const img = it.product.images.find((i) => i.isPrimary) ?? it.product.images[0];
                const snapshot = parseSnapshot(it.measurements);
                return (
                  <li key={it.id} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
                    {img?.url ? (
                      <Image
                        src={img.url}
                        alt=""
                        width={56}
                        height={70}
                        className="h-[70px] w-14 shrink-0 rounded-[10px] object-cover"
                      />
                    ) : (
                      <span className="calm-account-swatch h-[70px] w-14 shrink-0 rounded-[10px]" aria-hidden />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-sans text-[15px] font-medium text-ink">{it.product.name}</p>
                      <p className="mt-0.5 font-sans text-[13px] text-text-mid">
                        {it.optionLabel ? (
                          <>
                            {it.optionLabel}
                            {it.sizeMode === "CUSTOM" || it.size ? " · " : ""}
                          </>
                        ) : null}
                        {it.sizeMode === "CUSTOM" ? "Made to your measurements" : it.size ? `Size ${it.size}` : null}
                        {" · "}Qty {it.quantity}
                      </p>
                      {it.sizeMode === "CUSTOM" && snapshot.length ? (
                        <p className="mt-0.5 font-sans text-xs text-text-light">{formatSnapshotForDisplay(snapshot)}</p>
                      ) : null}
                    </div>
                    <p className="shrink-0 font-sans text-[15px] text-ink">
                      ₦{Math.round(it.lineTotal).toLocaleString()}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <aside className="flex flex-col gap-4">
          <section className="calm-account-card flex flex-col gap-3 px-5 py-5">
            <h2 className="calm-account-h2">Paid</h2>
            <dl className="flex flex-col gap-1.5 font-sans text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-text-mid">Subtotal</dt>
                <dd className="text-ink">₦{Math.round(order.subtotal).toLocaleString()}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-text-mid">Shipping</dt>
                <dd className="text-ink">₦{Math.round(order.shippingAmount).toLocaleString()}</dd>
              </div>
              {order.discount > 0 ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-text-mid">Coupon</dt>
                  <dd className="text-ink">−₦{Math.round(order.discount).toLocaleString()}</dd>
                </div>
              ) : null}
              {order.pointsDiscountNGN > 0 ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-text-mid">
                    Points
                    {order.pointsUsed > 0 ? ` (${order.pointsUsed.toLocaleString()} pts` : ""}
                    {order.pointsRateLocked != null
                      ? ` at ₦${order.pointsRateLocked}/pt)`
                      : order.pointsUsed > 0
                        ? ")"
                        : ""}
                  </dt>
                  <dd className="text-ink">−₦{Math.round(order.pointsDiscountNGN).toLocaleString()}</dd>
                </div>
              ) : null}
            </dl>
            <div className="flex items-baseline justify-between gap-3 border-t border-sand/60 pt-3">
              <span className="font-sans text-sm text-text-mid">Total</span>
              <span className="font-display text-[30px] font-semibold leading-none text-choc dark:text-cream">
                ₦{Math.round(order.total).toLocaleString()}
              </span>
            </div>
            {order.currency === "USD" && order.fxRateLocked != null ? (
              <p className="font-sans text-xs text-text-mid">
                ${(order.total * order.fxRateLocked).toFixed(2)} at the rate locked on this order (₦1 = $
                {order.fxRateLocked.toFixed(6)})
              </p>
            ) : null}
            {earned && earned.amount > 0 ? (
              <p className="calm-account-inset px-4 py-3 font-sans text-sm text-ink">
                This purchase earned {earned.amount.toLocaleString()} Prudent Points.
              </p>
            ) : order.pointsUsed > 0 && order.paymentStatus === PaymentStatus.PAID ? (
              <p className="calm-account-inset px-4 py-3 font-sans text-sm text-ink">
                This purchase earned no Prudent Points because it was paid with points.
              </p>
            ) : null}
            {order.paymentRef ? (
              <p className="break-all font-sans text-xs text-text-mid">Payment reference: {order.paymentRef}</p>
            ) : null}
            {order.collectionCode ? (
              <p className="font-sans text-xs text-text-mid">Collection code: {order.collectionCode}</p>
            ) : null}
          </section>

          <CustomerOrderDeleteButton orderId={order.id} orderNumber={order.orderNumber} canDelete={canDeleteOrder} />
        </aside>
      </div>
    </div>
  );
}
