import Link from "next/link";
import { Search } from "lucide-react";
import { OrderStatus, PaymentStatus, Prisma, ShippingQuoteStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { bulkShipBlock } from "@/lib/order-ship-rules";
import { AdminOrdersCsvExport } from "@/components/admin/AdminOrdersCsvExport";
import { AdminOrdersListClient, type AdminOrderListRow } from "@/components/admin/AdminOrdersListClient";
import {
  REFUND_REQUIRED_ATTENTION,
  QUOTE_PENDING_ATTENTION,
  QUOTE_PENDING_ALL_ATTENTION,
  GUEST_CUSTOM_ATTENTION,
  BANK_TRANSFER_PENDING_ATTENTION,
  ABANDONED_ATTEMPTS_ATTENTION,
  applyAdminOrdersListWhere,
  abandonedCheckoutAttemptWhere,
} from "@/lib/admin-orders-filter";

const PAGE = 20;

type SP = Record<string, string | string[] | undefined>;

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(Array.isArray(sp.page) ? sp.page[0] : sp.page) || 1);
  const search = (Array.isArray(sp.search) ? sp.search[0] : sp.search)?.trim() ?? "";
  const status = (Array.isArray(sp.status) ? sp.status[0] : sp.status) ?? "";
  const paymentStatus = (Array.isArray(sp.paymentStatus) ? sp.paymentStatus[0] : sp.paymentStatus) ?? "";
  const attention = (Array.isArray(sp.attention) ? sp.attention[0] : sp.attention) ?? "";

  let where: Prisma.OrderWhereInput = {};
  if (search) {
    where.OR = [
      { orderNumber: { contains: search, mode: "insensitive" } },
      { guestEmail: { contains: search, mode: "insensitive" } },
      { user: { email: { contains: search, mode: "insensitive" } } },
    ];
  }
  if (status && (Object.values(OrderStatus) as string[]).includes(status)) {
    where.status = status as OrderStatus;
  }
  if (paymentStatus && (Object.values(PaymentStatus) as string[]).includes(paymentStatus)) {
    where.paymentStatus = paymentStatus as PaymentStatus;
  }
  where = applyAdminOrdersListWhere(where, attention, {
    explicitStatus: Boolean(status),
    explicitPayment: Boolean(paymentStatus),
  });

  const [
    total,
    orders,
    refundRequiredCount,
    quoteReadyCount,
    quotePendingAllCount,
    guestCustomCount,
    bankTransferCount,
    abandonedAttemptsCount,
  ] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE,
      take: PAGE,
      include: {
        user: { select: { name: true, email: true, phone: true } },
        _count: { select: { items: true } },
        items: { take: 1, include: { product: { select: { name: true } } } },
      },
    }),
    prisma.order.count({
      where: { status: OrderStatus.CANCELLED, paymentStatus: PaymentStatus.PAID, refundRecordedAt: null },
    }),
    prisma.order.count({
      where: { shippingQuoteStatus: ShippingQuoteStatus.QUOTE_PENDING, status: OrderStatus.PROCESSING },
    }),
    prisma.order.count({
      where: { shippingQuoteStatus: ShippingQuoteStatus.QUOTE_PENDING },
    }),
    prisma.order.count({
      where: { guestCustom: true },
    }),
    prisma.order.count({
      where: { paymentGateway: "BANK_TRANSFER", paymentStatus: PaymentStatus.PENDING },
    }),
    prisma.order.count({ where: abandonedCheckoutAttemptWhere() }),
  ]);

  function pageHref(p: number) {
    const q = new URLSearchParams();
    if (search) q.set("search", search);
    if (status) q.set("status", status);
    if (paymentStatus) q.set("paymentStatus", paymentStatus);
    if (attention) q.set("attention", attention);
    q.set("page", String(p));
    return `/admin/orders?${q.toString()}`;
  }

  const exportQuery = new URLSearchParams();
  if (search) exportQuery.set("search", search);
  if (status) exportQuery.set("status", status);
  if (paymentStatus) exportQuery.set("paymentStatus", paymentStatus);
  if (attention) exportQuery.set("attention", attention);

  const listRows: AdminOrderListRow[] = orders.map((o) => {
    const email = o.user?.email ?? o.guestEmail ?? "";
    const name = o.user?.name ?? o.guestName ?? "Guest";
    const first = o.items[0]?.product.name ?? "—";
    const snap = o.addressSnapshot as { phone?: string } | null;
    const phone = o.user?.phone || o.guestPhone || snap?.phone || null;
    return {
      id: o.id,
      orderNumber: o.orderNumber,
      customerName: name,
      customerEmail: email,
      customerPhone: phone,
      itemCount: o._count.items,
      firstItemName: first,
      total: o.total,
      paymentGateway: o.paymentGateway,
      paymentStatus: o.paymentStatus,
      status: o.status,
      createdAt: o.createdAt.toISOString(),
      trackingNumber: o.trackingNumber,
      carrier: o.carrier,
      shipBlock: bulkShipBlock(o)?.reason ?? null,
    };
  });

  const tiles = [
    { key: BANK_TRANSFER_PENDING_ATTENTION, label: "Bank proof to check", n: bankTransferCount, tone: "wine" },
    { key: QUOTE_PENDING_ATTENTION, label: "Ready to quote", n: quoteReadyCount, tone: undefined },
    { key: REFUND_REQUIRED_ATTENTION, label: "Refund required", n: refundRequiredCount, tone: "wine" },
    { key: ABANDONED_ATTEMPTS_ATTENTION, label: "Abandoned attempts", n: abandonedAttemptsCount, tone: undefined },
  ] as const;

  const chips = [
    { key: "", label: "All orders", n: null as number | null },
    { key: QUOTE_PENDING_ALL_ATTENTION, label: "All awaiting quote", n: quotePendingAllCount },
    { key: GUEST_CUSTOM_ATTENTION, label: "Guest custom", n: guestCustomCount },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-ink">Orders</h1>
          <p className="calm-ops-sub">
            Ready-to-wear and shop orders · {total.toLocaleString("en-NG")} {total === 1 ? "order" : "orders"}
            {attention ? " in this view" : ""}
          </p>
        </div>
        <AdminOrdersCsvExport query={exportQuery.toString()} />
      </div>

      <nav aria-label="Orders that need you" className="calm-ops-kpis">
        {tiles.map((t) => (
          <Link
            key={t.key}
            href={attention === t.key ? "/admin/orders" : `/admin/orders?attention=${t.key}`}
            aria-current={attention === t.key ? "true" : undefined}
            className="calm-ops-kpi"
          >
            <span className="calm-ops-kpi-label">{t.label}</span>
            <span className="calm-ops-kpi-value" data-tone={t.n > 0 ? t.tone : undefined}>
              {t.n.toLocaleString("en-NG")}
            </span>
          </Link>
        ))}
      </nav>

      <div className="space-y-3">
        <div className="calm-ops-chips" role="list" aria-label="Order views">
          {chips.map((c) => (
            <Link
              key={c.key || "all"}
              role="listitem"
              href={c.key ? `/admin/orders?attention=${c.key}` : "/admin/orders"}
              aria-current={attention === c.key ? "true" : undefined}
              className="calm-ops-chip"
            >
              {c.label}
              {c.n ? <span className="calm-ops-chip-count">{c.n}</span> : null}
            </Link>
          ))}
        </div>

        <form className="flex flex-wrap items-center gap-2" method="get">
          <label className="calm-ops-search min-w-[220px] flex-1 sm:max-w-sm">
            <Search className="h-4 w-4 shrink-0" aria-hidden />
            <input name="search" defaultValue={search} placeholder="Order number or email" aria-label="Search orders" />
          </label>
          <select name="status" defaultValue={status} aria-label="Order status" className="calm-ops-field">
            <option value="">All statuses</option>
            {Object.values(OrderStatus).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select name="paymentStatus" defaultValue={paymentStatus} aria-label="Payment status" className="calm-ops-field">
            <option value="">All payments</option>
            {Object.values(PaymentStatus).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input type="hidden" name="attention" value={attention} />
          <button type="submit" className="calm-ops-btn">
            Filter
          </button>
          {attention || search || status || paymentStatus ? (
            <Link href="/admin/orders" className="calm-ops-btn" data-variant="ghost">
              Clear filter
            </Link>
          ) : null}
        </form>
      </div>

      {attention === ABANDONED_ATTEMPTS_ATTENTION ? (
        <p className="max-w-2xl font-sans text-sm text-text-mid">
          Unpaid checkout attempts. Live holds still say Pending; after the reservation window (24 hours for cards,
          7 days for bank transfer) they are marked Abandoned so an old attempt does not look like one from five
          minutes ago.
        </p>
      ) : null}

      <AdminOrdersListClient orders={listRows} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-sans text-sm text-text-light">
          {total} orders · page {page} of {Math.max(1, Math.ceil(total / PAGE))}
          {attention !== ABANDONED_ATTEMPTS_ATTENTION && abandonedAttemptsCount > 0
            ? ` · ${abandonedAttemptsCount} abandoned attempt${abandonedAttemptsCount === 1 ? "" : "s"} hidden`
            : ""}
        </p>
        <div className="flex gap-2">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="calm-ops-btn" data-variant="ghost" data-size="sm">
              Previous
            </Link>
          ) : null}
          {page * PAGE < total ? (
            <Link href={pageHref(page + 1)} className="calm-ops-btn" data-variant="ghost" data-size="sm">
              Next
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
