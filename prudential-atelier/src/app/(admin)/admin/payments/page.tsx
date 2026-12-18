import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { avatarTone, getInitials } from "@/lib/utils";
import { PaymentGateway, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AdminPendingBankTransfers } from "@/components/admin/AdminPendingBankTransfers";
import { AdminOutstandingBalances } from "@/components/admin/AdminOutstandingBalances";

const TAKE = 100;

type RowKind = "SHOP" | "CONSULTATION" | "BESPOKE";

type UnifiedRow = {
  kind: RowKind;
  id: string;
  ref: string;
  customer: string;
  amountNGN: number;
  statusLabel: string;
  gateway: PaymentGateway | null;
  paidAt: Date | null;
  createdAt: Date;
  href: string;
};

const GATEWAY_LABEL: Record<PaymentGateway, string> = {
  PAYSTACK: "Paystack",
  FLUTTERWAVE: "Flutterwave",
  STRIPE: "Stripe",
  MONNIFY: "Monnify",
  ROLLAPAY: "Rolla Pay",
  BANK_TRANSFER: "Bank transfer",
} as Record<PaymentGateway, string>;

function gatewayLabel(g: PaymentGateway | null): string {
  if (!g) return "—";
  return GATEWAY_LABEL[g] ?? g;
}

function statusTone(label: string): "done" | "needs" | "wine" | "neutral" {
  const u = label.toUpperCase();
  if (u.includes("FAILED")) return "wine";
  if (u.includes("PAID") || u.includes("SETTLED") || u.includes("CONFIRMED")) return "done";
  if (u.includes("PENDING")) return "needs";
  return "neutral";
}

function humanStatus(label: string): string {
  if (/^[A-Z_]+$/.test(label)) {
    const t = label.replace(/_/g, " ").toLowerCase();
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  return label;
}

export default async function AdminPaymentsPage() {
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [orders, bookings, bespokes] = await Promise.all([
    prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: TAKE,
      select: {
        id: true,
        orderNumber: true,
        total: true,
        paymentStatus: true,
        paymentGateway: true,
        paidAt: true,
        createdAt: true,
        guestEmail: true,
        guestName: true,
        user: { select: { name: true, email: true } },
        isBespoke: true,
      },
    }),
    prisma.consultationBooking.findMany({
      orderBy: { createdAt: "desc" },
      take: TAKE,
      select: {
        id: true,
        bookingNumber: true,
        feeNGN: true,
        paymentStatus: true,
        paymentGateway: true,
        paidAt: true,
        createdAt: true,
        clientEmail: true,
        clientName: true,
      },
    }),
    prisma.bespokeRequest.findMany({
      orderBy: { createdAt: "desc" },
      take: TAKE,
      select: {
        id: true,
        requestNumber: true,
        name: true,
        email: true,
        agreedPrice: true,
        depositPaid: true,
        paymentMethod: true,
        balancePaymentStatus: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
  ]);

  const rows: UnifiedRow[] = [];

  for (const o of orders) {
    const customer = o.user?.email ?? o.guestEmail ?? o.guestName ?? "—";
    rows.push({
      kind: "SHOP",
      id: o.id,
      ref: o.orderNumber,
      customer,
      amountNGN: o.total,
      statusLabel: o.paymentStatus,
      gateway: o.paymentGateway,
      paidAt: o.paidAt,
      createdAt: o.createdAt,
      href: `/admin/orders/${o.id}`,
    });
  }

  for (const b of bookings) {
    rows.push({
      kind: "CONSULTATION",
      id: b.id,
      ref: b.bookingNumber,
      customer: `${b.clientName} · ${b.clientEmail}`,
      amountNGN: b.feeNGN,
      statusLabel: b.paymentStatus,
      gateway: b.paymentGateway,
      paidAt: b.paidAt,
      createdAt: b.createdAt,
      href: `/admin/consultations/${b.id}`,
    });
  }

  for (const br of bespokes) {
    const agreed = br.agreedPrice ?? 0;
    const dep = br.depositPaid ?? 0;
    const balance = Math.max(0, agreed - dep);
    let statusLabel: string;
    let gateway: PaymentGateway | null = null;
    if (br.balancePaymentStatus === PaymentStatus.PAID) {
      statusLabel = "Balance paid (online)";
      gateway = PaymentGateway.PAYSTACK;
    } else if (br.balancePaymentStatus === PaymentStatus.PENDING) {
      statusLabel = "Balance link sent (pending)";
      gateway = PaymentGateway.PAYSTACK;
    } else if (br.balancePaymentStatus === PaymentStatus.FAILED) {
      statusLabel = "Online balance failed";
      gateway = PaymentGateway.PAYSTACK;
    } else if (agreed > 0 && dep >= agreed) {
      statusLabel = "Settled (deposit / offline)";
    } else {
      statusLabel = `${br.paymentMethod ?? "—"} · Bal ₦${Math.round(balance).toLocaleString("en-NG")}`;
    }

    rows.push({
      kind: "BESPOKE",
      id: br.id,
      ref: br.requestNumber,
      customer: `${br.name} · ${br.email}`,
      amountNGN: agreed || dep,
      statusLabel,
      gateway,
      paidAt: br.balancePaymentStatus === PaymentStatus.PAID ? br.updatedAt : null,
      createdAt: br.createdAt,
      href: `/admin/bespoke/${br.id}`,
    });
  }

  rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const paidRows = rows.filter((row) => row.statusLabel.toUpperCase().includes("PAID") || row.statusLabel.toUpperCase().includes("SETTLED"));
  const totalRevenue = paidRows.reduce((sum, row) => sum + row.amountNGN, 0);
  const monthRevenue = paidRows.filter((row) => row.createdAt >= monthStart).reduce((sum, row) => sum + row.amountNGN, 0);
  const avgOrderValue = paidRows.length ? totalRevenue / paidRows.length : 0;
  const refundsIssued = rows.filter((row) => row.statusLabel.toUpperCase().includes("REFUND")).reduce((sum, row) => sum + row.amountNGN, 0);
  const gateways: PaymentGateway[] = ["PAYSTACK", "FLUTTERWAVE", "STRIPE", "MONNIFY", "ROLLAPAY", "BANK_TRANSFER"];
  const gatewaySummary = gateways.map((gateway) => {
    const matches = rows.filter((row) => row.gateway === gateway);
    return {
      gateway,
      count: matches.length,
      total: matches.reduce((sum, row) => sum + row.amountNGN, 0),
    };
  });

  const kindLabel = (k: RowKind) => {
    if (k === "SHOP") return "Shop";
    if (k === "CONSULTATION") return "Consultation";
    return "Bespoke";
  };

  const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
  const usedGateways = gatewaySummary.filter((g) => g.count > 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-ink">Payments</h1>
        <p className="calm-ops-sub max-w-2xl">
          Rolla Pay and card payments confirm themselves. Bank transfers wait here for you — approve them here or on
          the order itself.
        </p>
      </div>

      <div className="calm-ops-kpis">
        <div className="calm-ops-kpi">
          <span className="calm-ops-kpi-label">Revenue this month</span>
          <span className="calm-ops-kpi-value">{naira(monthRevenue)}</span>
        </div>
        <div className="calm-ops-kpi">
          <span className="calm-ops-kpi-label">Total revenue</span>
          <span className="calm-ops-kpi-value">{naira(totalRevenue)}</span>
          <span className="calm-ops-kpi-note">Across the latest {TAKE} of each kind</span>
        </div>
        <div className="calm-ops-kpi">
          <span className="calm-ops-kpi-label">Average order value</span>
          <span className="calm-ops-kpi-value">{naira(avgOrderValue)}</span>
        </div>
        <div className="calm-ops-kpi">
          <span className="calm-ops-kpi-label">Refunds issued</span>
          <span className="calm-ops-kpi-value" data-tone={refundsIssued > 0 ? "wine" : undefined}>
            {naira(refundsIssued)}
          </span>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="min-w-0">
          <AdminPendingBankTransfers />
        </div>
        <div className="min-w-0 space-y-6">
          <AdminOutstandingBalances />
          <section className="calm-ops-card" aria-labelledby="pay-gateways">
            <h2 id="pay-gateways" className="calm-ops-h2">
              By payment method
            </h2>
            {usedGateways.length === 0 ? (
              <p className="mt-3 font-sans text-sm text-text-mid">No gateway activity yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {usedGateways.map((item) => {
                  const max = Math.max(...usedGateways.map((g) => g.total), 1);
                  return (
                    <li key={item.gateway} className="font-sans text-sm">
                      <div className="flex justify-between gap-3">
                        <span className="text-ink">{gatewayLabel(item.gateway)}</span>
                        <span className="tabular-nums text-text-mid">
                          {item.count} · <span className="font-medium text-ink">{naira(item.total)}</span>
                        </span>
                      </div>
                      <div className="calm-ops-meter mt-1.5" aria-hidden>
                        <span style={{ width: `${Math.round((item.total / max) * 100)}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      <section aria-labelledby="pay-recent" className="space-y-2">
        <h2 id="pay-recent" className="calm-ops-h2">
          Recent payments
        </h2>
        {rows.length === 0 ? (
          <p className="calm-ops-empty">No payment records yet.</p>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
            <table className="pill-rows w-full min-w-[760px] text-left font-sans text-sm text-ink">
              <thead className="text-13px text-text-light">
                <tr>
                  <th className="px-3 pb-1 font-normal">Client</th>
                  <th className="px-3 pb-1 font-normal">For</th>
                  <th className="px-3 pb-1 font-normal">Status</th>
                  <th className="hidden px-3 pb-1 font-normal md:table-cell">Method</th>
                  <th className="px-3 pb-1 text-right font-normal">Amount</th>
                  <th className="px-3 pb-1 font-normal">
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const name = r.customer.split(" · ")[0] || r.customer;
                  return (
                    <tr key={`${r.kind}-${r.id}`} className="pill-clickable">
                      <td className="relative rounded-l-full px-3 py-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="calm-avatar" data-tone={avatarTone(name)} aria-hidden>
                            {getInitials(name.replace(/@.*/, "")) || "?"}
                          </span>
                          <span className="max-w-[240px] truncate font-medium">{r.customer}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div>{r.ref}</div>
                        <div className="text-xs text-text-light">
                          {kindLabel(r.kind)} · {r.createdAt.toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <span className="calm-chip" data-tone={statusTone(r.statusLabel)}>
                          {humanStatus(r.statusLabel)}
                        </span>
                      </td>
                      <td className="hidden px-3 py-2 text-text-mid md:table-cell">{gatewayLabel(r.gateway)}</td>
                      <td className="px-3 py-2 text-right font-medium tabular-nums">{naira(r.amountNGN)}</td>
                      <td className="rounded-r-full px-3 py-2 text-right">
                        <Link href={r.href} aria-label={`Open ${r.ref}`} className="pill-chevron">
                          <ChevronRight className="h-4 w-4" aria-hidden />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
