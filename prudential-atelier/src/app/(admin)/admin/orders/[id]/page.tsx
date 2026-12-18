import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { avatarTone, getInitials } from "@/lib/utils";
import { getFabricPromiseHours } from "@/lib/fabric-promise";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ShippingQuoteStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { OrderTimeline } from "@/components/account/OrderTimeline";
import { AdminOrderToolbar } from "@/components/admin/AdminOrderToolbar";
import { ShippingQuotePanel } from "@/components/admin/ShippingQuotePanel";
import { orderWhatsAppUrl, phoneFromOrder } from "@/lib/shipping/whatsapp";
import { shippingPayUrl } from "@/lib/shipping/pay-link";
import { findPendingShippingReceipt } from "@/lib/shipping/due";
import { AdminShippingReceipt } from "@/components/admin/AdminShippingReceipt";
import { adminReceiptSrc } from "@/lib/media/admin-receipt-src";
import { OrderMeasurementsBlock } from "@/components/admin/OrderMeasurementsBlock";
import { PrintGuideButton } from "@/components/admin/PrintGuideButton";
import { buildWorkroomSku } from "@/lib/product-options";
import { parseSnapshot } from "@/lib/custom-size";
import { AdminBankTransferProof } from "@/components/admin/AdminBankTransferProof";

function formatAddress(snap: Record<string, string>) {
  const lines = [
    snap.dispatchPickup ? `Collects at dispatch office: ${snap.dispatchOffice}` : null,
    [snap.firstName, snap.lastName].filter(Boolean).join(" "),
    snap.dispatchPickup && snap.line1 === snap.dispatchOffice ? null : snap.line1,
    snap.line2,
    [snap.city, snap.state].filter(Boolean).join(", "),
    snap.country,
    snap.postalCode,
    snap.phone,
  ].filter((v) => v && String(v).trim());
  return lines.join("\n");
}

/** Everything the customer picked for one item, one labelled line each, so nothing is missed. */
function ItemChoices({
  item,
}: {
  item: {
    color: string | null;
    colorHex: string | null;
    size: string | null;
    sizeMode: string;
    optionLabel: string | null;
    measurements: unknown;
    variant: { size: string } | null;
  };
}) {
  const custom = item.sizeMode === "CUSTOM";
  const size = item.size ?? item.variant?.size ?? null;
  const measured = custom ? parseSnapshot(item.measurements).length : 0;
  const hex = item.colorHex && /^#[0-9a-f]{3,8}$/i.test(item.colorHex) ? item.colorHex : null;
  const rows: { label: string; value: React.ReactNode }[] = [
    {
      label: "Colour",
      value: item.color ? (
        <span className="inline-flex items-center gap-2">
          {hex ? <span aria-hidden className="h-3.5 w-3.5 rounded-full border border-sand" style={{ backgroundColor: hex }} /> : null}
          {item.color}
        </span>
      ) : (
        <span className="text-text-light">Not chosen</span>
      ),
    },
    {
      label: "Size",
      value: custom ? (
        <span>
          Custom size —{" "}
          {measured ? (
            <a href="#workroom-measurements" className="underline underline-offset-2">
              {measured} measurement{measured === 1 ? "" : "s"} below
            </a>
          ) : (
            <span className="text-error">no measurements were saved</span>
          )}
        </span>
      ) : (
        size ?? <span className="text-text-light">Not chosen</span>
      ),
    },
  ];
  if (item.optionLabel?.trim()) rows.push({ label: "Option", value: item.optionLabel.trim() });
  return (
    <dl className="space-y-1 text-sm">
      {rows.map((r) => (
        <div key={r.label} className="flex gap-2">
          <dt className="w-14 shrink-0 text-12px text-text-light">{r.label}</dt>
          <dd className="font-medium text-ink">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function AdminOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      items: { include: { product: { include: { images: true } }, variant: true, option: { select: { skuPart: true, group: { select: { includeInSku: true } } } } } },
      user: true,
      shippingZone: true,
      coupon: true,
    },
  });
  if (!order) notFound();

  const earned = await prisma.pointsTransaction.findFirst({
    where: { orderId: order.id, type: "EARNED_PURCHASE" },
    select: { amount: true },
  });

  const snap = order.addressSnapshot as Record<string, string> | null;
  const phone = phoneFromOrder(order);
  const wa = orderWhatsAppUrl(phone, order.orderNumber);
  const shippingReceipt =
    order.shippingQuoteStatus === ShippingQuoteStatus.QUOTED ? await findPendingShippingReceipt(order.id) : null;

  const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
  const customerName = order.user?.name ?? order.guestName ?? "Guest";
  const paid = order.paymentStatus === "PAID";
  const refundDue = paid && order.status === "CANCELLED";
  const statusTone =
    refundDue ? "wine" : order.status === "DELIVERED" ? "done" : order.status === "CANCELLED" || order.status === "ABANDONED" ? "neutral" : "needs";
  const payTone = paid ? "done" : order.paymentStatus === "FAILED" ? "wine" : "needs";
  const human = (v: string) => {
    const t = v.replace(/_/g, " ").toLowerCase();
    return t.charAt(0).toUpperCase() + t.slice(1);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link
        href="/admin/orders"
        className="inline-flex min-h-[40px] items-center gap-1 rounded-full font-sans text-sm text-text-mid hover:text-ink"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden />
        Orders
      </Link>

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-ink">Order {order.orderNumber}</h1>
          <p className="calm-ops-sub">
            {customerName} · placed{" "}
            {order.createdAt.toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            {order.paymentGateway ? ` · ${human(order.paymentGateway)}` : ""}
            {order.fulfilmentKind !== "STOCK" ? " · Made to order" : ""}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="calm-chip" data-tone={statusTone}>
              {refundDue ? "Refund required" : human(order.status)}
            </span>
            <span className="calm-chip" data-tone={payTone}>
              {human(order.paymentStatus)}
            </span>
          </div>
        </div>
        <div className="print:hidden">
          <PrintGuideButton />
        </div>
      </header>

      {order.guestCustom ? (
        <p className="calm-ops-card font-sans text-sm text-warning" data-accent="gold">
          Guest custom order — call before cutting. No account, no measurement history.
        </p>
      ) : null}
      {order.refundRecordedAt ? (
        <p className="calm-ops-card font-sans text-sm text-success">
          Refund recorded {order.refundRecordedAt.toLocaleString("en-GB")}
          {order.refundRecordedByName ? ` by ${order.refundRecordedByName}` : ""}
          {order.refundRecordedAmountNGN != null ? ` — ${naira(order.refundRecordedAmountNGN)}` : ""}
          . PSP refund is still issued in the gateway dashboard.
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <AdminBankTransferProof
            orderId={order.id}
            orderNumber={order.orderNumber}
            paymentStatus={order.paymentStatus}
            paymentGateway={order.paymentGateway}
            receiptUrl={order.paymentReceiptUrl}
            amountNGN={order.total}
            currency={String(order.currency)}
          />

          <AdminOrderToolbar
            fabricPromiseHours={await getFabricPromiseHours()}
            order={{
              id: order.id,
              orderNumber: order.orderNumber,
              status: order.status,
              paymentStatus: order.paymentStatus,
              adminNotes: order.adminNotes,
              totalNGN: order.total,
              paymentGateway: order.paymentGateway,
              shippingMethodKind: order.shippingMethodKind,
              fulfilmentKind: order.fulfilmentKind,
              carrier: order.carrier,
              balance: order.balance,
              collectionCode: order.collectionCode,
              fabricUnavailableAt: order.fabricUnavailableAt,
              fabricUnavailableChoice: order.fabricUnavailableChoice,
              fabricUnavailableByName: order.fabricUnavailableByName,
              fabricUnavailableNote: order.fabricUnavailableNote,
            }}
          />

          <section className="calm-ops-card" aria-labelledby="order-items">
            <h2 id="order-items" className="calm-ops-h2">
              Items
            </h2>
            <ul className="mt-4 space-y-3">
              {order.items.map((it) => {
                const img = it.product.images.find((i) => i.isPrimary) ?? it.product.images[0];
                return (
                  <li
                    key={it.id}
                    className="flex flex-wrap items-start gap-4 rounded-2xl border border-sand/70 p-3 font-sans text-sm"
                  >
                    {img?.url ? (
                      <Image src={img.url} alt="" width={56} height={70} className="rounded-lg object-cover" />
                    ) : null}
                    <div className="min-w-[180px] flex-1 space-y-2">
                      <p className="text-base font-medium text-ink">{it.product.name}</p>
                      <ItemChoices item={it} />
                      {it.variant?.sku ? (
                        <span className="calm-tag">
                          {buildWorkroomSku({
                            variantSku: it.variant.sku,
                            includeInSku: it.option?.group.includeInSku ?? Boolean(it.optionLabel),
                            optionLabel: it.optionLabel,
                            skuPart: it.option?.skuPart,
                          })}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-right">
                      <p className="text-text-mid">
                        Qty {it.quantity}
                      </p>
                      <p className="font-medium tabular-nums text-ink">{naira(it.lineTotal)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="calm-ops-card" aria-label="Order progress">
            <OrderTimeline
              status={order.status}
              pickup={order.shippingMethodKind === "PICKUP"}
              madeToOrder={order.fulfilmentKind === "MADE_TO_ORDER" || order.fulfilmentKind === "MIXED"}
            />
          </section>

          {shippingReceipt?.receiptUrl ? (
            <AdminShippingReceipt
              paymentId={shippingReceipt.id}
              orderNumber={order.orderNumber}
              amountNGN={Number(shippingReceipt.amount)}
              receiptSrc={adminReceiptSrc(shippingReceipt.receiptUrl)}
              submittedAt={shippingReceipt.createdAt.toISOString()}
            />
          ) : null}

          {order.shippingQuoteStatus === ShippingQuoteStatus.QUOTE_PENDING ||
          order.shippingQuoteStatus === ShippingQuoteStatus.QUOTED ||
          // A ₦0 quote was closed as paid with nothing collected: let the house quote it properly.
          (order.shippingQuoteStatus === ShippingQuoteStatus.PAID && order.shippingAmount <= 0.01) ? (
            <ShippingQuotePanel
              orderId={order.id}
              currentShipping={order.shippingAmount}
              currentCarrier={order.carrier}
              currentNote={order.shippingQuoteNote}
              orderStatus={order.status}
              preferredContact={order.preferredContactMethod}
              whatsappUrl={wa}
              payUrl={order.shippingQuoteStatus === ShippingQuoteStatus.QUOTED ? shippingPayUrl(order.id) : null}
              reminderCount={
                Number((order.shippingQuoteLocked as { reminderCount?: number } | null)?.reminderCount ?? 0) || 0
              }
            />
          ) : null}

          <OrderMeasurementsBlock items={order.items} />
        </div>

        <aside className="min-w-0 space-y-6">
          <section className="calm-ops-card font-sans text-sm text-ink" aria-labelledby="order-payment">
            <h2 id="order-payment" className="calm-ops-h2">
              Payment
            </h2>
            <dl className="mt-4 space-y-2">
              <div className="flex justify-between gap-3">
                <dt className="text-text-mid">Subtotal</dt>
                <dd className="tabular-nums">{naira(order.subtotal)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-text-mid">Shipping</dt>
                <dd className="tabular-nums">
                  {naira(order.shippingAmount)}
                  {order.shippingQuoteStatus === ShippingQuoteStatus.PAID ? " · paid" : ""}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-text-mid">Discount</dt>
                <dd className="tabular-nums">{naira(order.discount)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-text-mid">Points</dt>
                <dd className="text-right tabular-nums">
                  {naira(order.pointsDiscountNGN)}
                  {order.pointsUsed > 0 ? ` (${order.pointsUsed.toLocaleString()} pts` : ""}
                  {order.pointsRateLocked != null ? ` at ₦${order.pointsRateLocked}/pt)` : order.pointsUsed > 0 ? ")" : ""}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 border-t border-sand/70 pt-3">
                <dt className="font-medium">Total</dt>
                <dd className="font-display text-28px font-semibold tabular-nums text-ink">{naira(order.total)}</dd>
              </div>
            </dl>
            {order.balance > 0.01 ? (
              <p className="mt-3">
                <span className="calm-chip" data-tone="wine">
                  Balance owing {naira(order.balance)}
                </span>
              </p>
            ) : null}
            {earned && earned.amount > 0 ? (
              <p className="mt-3 text-text-mid">This purchase earned {earned.amount.toLocaleString()} Prudent Points.</p>
            ) : order.pointsUsed > 0 ? (
              <p className="mt-3 text-text-mid">Paid with Prudent Points — no points earned on this order.</p>
            ) : null}
            <div className="mt-3 space-y-1 text-xs text-text-light">
              {order.paymentRef ? <p className="break-all">Payment ref: {order.paymentRef}</p> : null}
              {order.fxRateLocked != null ? (
                <p>
                  FX locked: ₦1 = ${order.fxRateLocked.toFixed(6)}
                  {order.fxRateStale ? " (stale — feed unavailable at checkout)" : ""}
                  {order.fxRateSource ? ` · ${order.fxRateSource}` : ""}
                </p>
              ) : null}
              {order.collectionCode ? <p>Collection code: {order.collectionCode}</p> : null}
              {order.shippingQuoteStatus === ShippingQuoteStatus.PAID && order.carrier ? (
                <p>Carrier: {order.carrier}</p>
              ) : null}
            </div>
          </section>

          <section className="calm-ops-card font-sans text-sm text-ink" aria-labelledby="order-customer">
            <h2 id="order-customer" className="calm-ops-h2">
              Client
            </h2>
            <div className="mt-4 flex items-center gap-3">
              <span className="calm-avatar" data-tone={avatarTone(customerName)} aria-hidden>
                {getInitials(customerName) || "G"}
              </span>
              <div className="min-w-0">
                <p className="truncate text-base font-medium">{order.user ? order.user.name : "Guest"}</p>
                <p className="truncate text-text-mid">{order.user ? order.user.email : order.guestEmail}</p>
                {order.user?.phone || order.guestPhone ? (
                  <p className="text-text-mid">{order.user ? order.user.phone : order.guestPhone}</p>
                ) : null}
              </div>
            </div>
            {order.preferredContactMethod ? (
              <p className="mt-3 text-xs text-text-light">Reach via {order.preferredContactMethod.toLowerCase()}</p>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-2">
              {wa ? (
                <a href={wa} target="_blank" rel="noreferrer" className="calm-ops-btn" data-variant="ghost" data-size="sm">
                  WhatsApp about this order
                </a>
              ) : null}
              {order.user ? (
                <Link
                  href={`/admin/customers/${order.user.id}`}
                  className="calm-ops-btn"
                  data-variant="ghost"
                  data-size="sm"
                >
                  View customer
                </Link>
              ) : null}
            </div>
          </section>

          {snap ? (
            <section className="calm-ops-card font-sans text-sm text-ink" aria-labelledby="order-address">
              <h2 id="order-address" className="calm-ops-h2">
                Deliver to
              </h2>
              <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-6 text-ink">{formatAddress(snap)}</pre>
            </section>
          ) : null}

          {order.isGift ? (
            <section className="calm-ops-card font-sans text-sm text-ink" data-accent="gold" aria-labelledby="order-gift">
              <h2 id="order-gift" className="calm-ops-h2">
                Gift
              </h2>
              <p className="mt-2">{order.giftMessage?.trim() || "This order is marked as a gift."}</p>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
