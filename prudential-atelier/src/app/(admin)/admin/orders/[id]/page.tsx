import Link from "next/link";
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
          <dt className="w-14 shrink-0 text-11px uppercase tracking-wide text-text-light">{r.label}</dt>
          <dd className="font-medium text-charcoal">{r.value}</dd>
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

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <Link href="/admin/orders" className="text-sm text-text-light hover:text-gold">
        ← Orders
      </Link>
      <div className="glass-1 glass-panel px-5 py-4">
        <h1 className="font-display text-3xl text-wine">{order.orderNumber}</h1>
        <p className="mt-1 text-sm text-text-light">
          {order.paymentStatus} · {order.status} · {order.paymentGateway ?? "—"}
          {order.fulfilmentKind !== "STOCK" ? " · Made to order" : ""}
        </p>
        {order.guestCustom ? (
          <p className="mt-3 border border-border bg-warning-soft px-3 py-2 text-sm text-warning">
            Guest custom order — call before cutting. No account, no measurement history.
          </p>
        ) : null}
        {order.refundRecordedAt ? (
          <p className="mt-3 border border-olive/30 bg-olive/5 px-3 py-2 text-sm text-olive">
            Refund recorded {order.refundRecordedAt.toLocaleString("en-GB")}
            {order.refundRecordedByName ? ` by ${order.refundRecordedByName}` : ""}
            {order.refundRecordedAmountNGN != null
              ? ` — ₦${Math.round(order.refundRecordedAmountNGN).toLocaleString("en-NG")}`
              : ""}
            . PSP refund is still issued in the gateway dashboard.
          </p>
        ) : null}
        <div className="mt-3 print:hidden">
          <PrintGuideButton />
        </div>
      </div>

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

      <div className="rounded-sm border border-sand bg-canvas p-6">
        <OrderTimeline
          status={order.status}
          pickup={order.shippingMethodKind === "PICKUP"}
          madeToOrder={order.fulfilmentKind === "MADE_TO_ORDER" || order.fulfilmentKind === "MIXED"}
        />
      </div>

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
      ) : order.shippingQuoteStatus === ShippingQuoteStatus.PAID ? (
        <div className="glass-opaque p-6">
          <p className="font-label text-xs uppercase text-text-light">Shipping</p>
          <p className="mt-1 font-body text-sm text-ink">
            Paid · ₦{Math.round(order.shippingAmount).toLocaleString("en-NG")}
            {order.carrier ? ` · ${order.carrier}` : ""}
          </p>
        </div>
      ) : null}

      <OrderMeasurementsBlock items={order.items} />

      <div className="overflow-x-auto glass-opaque p-6">
        <table className="w-full text-left text-sm">
          <thead className="text-text-light">
            <tr>
              <th className="pb-2">Item</th>
              <th className="pb-2">What she chose</th>
              <th className="pb-2">Qty</th>
              <th className="pb-2 text-right">Line</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((it) => {
              const img = it.product.images.find((i) => i.isPrimary) ?? it.product.images[0];
              return (
                <tr key={it.id} className="border-t border-sand">
                  <td className="flex items-center gap-3 py-3">
                    {img?.url ? (
                      <Image src={img.url} alt="" width={48} height={60} className="rounded-sm object-cover" />
                    ) : null}
                    <span className="text-charcoal">{it.product.name}</span>
                  </td>
                  <td className="py-3 align-top">
                    <ItemChoices item={it} />
                    {it.variant?.sku ? (
                      <span className="mt-1 block text-10px uppercase tracking-wide">
                        {buildWorkroomSku({
                          variantSku: it.variant.sku,
                          includeInSku: it.option?.group.includeInSku ?? Boolean(it.optionLabel),
                          optionLabel: it.optionLabel,
                          skuPart: it.option?.skuPart,
                        })}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-3">{it.quantity}</td>
                  <td className="py-3 text-right">₦{Math.round(it.lineTotal).toLocaleString("en-NG")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-sm border border-sand bg-canvas p-6 text-sm text-charcoal">
          <h2 className="font-display text-lg text-gold">Pricing</h2>
          <p className="mt-2">Subtotal: ₦{Math.round(order.subtotal).toLocaleString("en-NG")}</p>
          <p>Shipping: ₦{Math.round(order.shippingAmount).toLocaleString("en-NG")}</p>
          <p>Discount: ₦{Math.round(order.discount).toLocaleString("en-NG")}</p>
          <p>Points: ₦{Math.round(order.pointsDiscountNGN).toLocaleString("en-NG")}
            {order.pointsUsed > 0 ? ` (${order.pointsUsed.toLocaleString()} pts` : ""}
            {order.pointsRateLocked != null ? ` at ₦${order.pointsRateLocked}/pt)` : order.pointsUsed > 0 ? ")" : ""}
          </p>
          <p className="mt-2 font-display text-xl text-gold">₦{Math.round(order.total).toLocaleString("en-NG")}</p>
          {earned && earned.amount > 0 ? (
            <p className="mt-2 text-sm text-choc">This purchase earned {earned.amount.toLocaleString()} Prudent Points.</p>
          ) : order.pointsUsed > 0 ? (
            <p className="mt-2 text-sm text-choc">Paid with Prudent Points — no points earned on this order.</p>
          ) : null}
          {order.paymentRef ? <p className="mt-3 text-xs text-text-mid">Payment ref: {order.paymentRef}</p> : null}
          {order.fxRateLocked != null ? (
            <p className="mt-1 text-xs text-text-mid">
              FX locked: ₦1 = ${order.fxRateLocked.toFixed(6)}
              {order.fxRateStale ? " (stale — feed unavailable at checkout)" : ""}
              {order.fxRateSource ? ` · ${order.fxRateSource}` : ""}
            </p>
          ) : null}
          {order.collectionCode ? <p className="mt-1 text-xs text-text-mid">Collection code: {order.collectionCode}</p> : null}
          {order.balance > 0.01 ? (
            <p className="mt-2 text-xs text-warning">Balance owing ₦{Math.round(order.balance).toLocaleString("en-NG")}</p>
          ) : null}
        </div>
        <div className="rounded-sm border border-sand bg-canvas p-6 text-sm text-charcoal">
          <h2 className="font-display text-lg text-gold">Customer</h2>
          {order.user ? (
            <>
              <p className="mt-2">{order.user.name}</p>
              <p>{order.user.email}</p>
              <p>{order.user.phone}</p>
              {order.preferredContactMethod ? (
                <p className="mt-1 text-xs text-text-mid">Reach via {order.preferredContactMethod.toLowerCase()}</p>
              ) : null}
              {wa ? (
                <a href={wa} target="_blank" rel="noreferrer" className="mt-2 inline-block text-gold hover:underline">
                  WhatsApp about this order
                </a>
              ) : null}
              <Link href={`/admin/customers/${order.user.id}`} className="mt-2 block text-gold hover:underline">
                View customer
              </Link>
            </>
          ) : (
            <>
              <p className="mt-2">Guest · {order.guestEmail}</p>
              {order.guestPhone ? <p>{order.guestPhone}</p> : null}
              {order.preferredContactMethod ? (
                <p className="mt-1 text-xs text-text-mid">Reach via {order.preferredContactMethod.toLowerCase()}</p>
              ) : null}
              {wa ? (
                <a href={wa} target="_blank" rel="noreferrer" className="mt-2 inline-block text-gold hover:underline">
                  WhatsApp about this order
                </a>
              ) : null}
            </>
          )}
        </div>
      </div>

      {order.isGift ? (
        <div className="rounded-sm border border-sand bg-canvas p-6 text-sm text-charcoal">
          <h2 className="font-display text-lg text-gold">Gift</h2>
          <p className="mt-2">{order.giftMessage?.trim() || "This order is marked as a gift."}</p>
        </div>
      ) : null}

      {snap && (
        <div className="rounded-sm border border-sand bg-canvas p-6 text-sm text-charcoal">
          <h2 className="font-display text-lg text-gold">Address</h2>
          <pre className="mt-2 whitespace-pre-wrap font-body text-base leading-7 text-charcoal">{formatAddress(snap)}</pre>
        </div>
      )}
    </div>
  );
}
