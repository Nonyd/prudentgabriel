import Link from "next/link";
import { notFound } from "next/navigation";
import { Role } from "@prisma/client";
import { ChevronRight } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { AdminCustomerPointsForm } from "@/components/admin/AdminCustomerPointsForm";
import { AdminCustomerWalletForm } from "@/components/admin/AdminCustomerWalletForm";
import { requireAdminApi } from "@/lib/admin-auth";
import { getWalletView } from "@/lib/wallet";
import { getPointRateNGN, pointsToNaira } from "@/lib/points";
import { CalmKpis, CalmPageHeader, calmCard, calmLabel } from "@/components/admin/calm/CalmKit";

export default async function AdminCustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await prisma.user.findFirst({
    where: { id, role: Role.CUSTOMER },
    include: {
      orders: { orderBy: { createdAt: "desc" }, take: 10 },
      pointsHistory: { orderBy: { createdAt: "desc" }, take: 15 },
      addresses: true,
    },
  });
  if (!user) notFound();

  const [spent, rateNGN, wallet, money] = await Promise.all([
    prisma.order.aggregate({
      where: { userId: id, paymentStatus: "PAID" },
      _sum: { total: true },
    }),
    getPointRateNGN(),
    getWalletView(id, 15),
    // Saving to the wallet needs the payments permission; the route checks it again.
    requireAdminApi("payments"),
  ]);

  const spentTotal = Math.round(spent._sum.total ?? 0);
  const since = user.createdAt.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  return (
    <div className="space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/clients", label: "Clients" }}
        title={user.name ?? user.email}
        sub={
          <>
            {user.email} · customer since {since}
          </>
        }
        tags={
          <>
            <span className="calm-chip" data-tone="neutral">
              {user.orders.length} {user.orders.length === 1 ? "order" : "orders"}
            </span>
            <span className="calm-chip" data-tone="needs">
              {user.pointsBalance.toLocaleString()} points
            </span>
          </>
        }
      />

      <CalmKpis
        items={[
          { label: "Spent", value: `₦${spentTotal.toLocaleString("en-NG")}` },
          { label: "Recent orders", value: String(user.orders.length) },
          {
            label: "Points",
            value: user.pointsBalance.toLocaleString(),
            hint: `Worth ₦${Math.round(pointsToNaira(user.pointsBalance, rateNGN)).toLocaleString("en-NG")}`,
          },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <section className={`${calmCard} p-5 sm:p-6`}>
            <h2 className={calmLabel}>Orders</h2>
            {user.orders.length === 0 ? (
              <p className="mt-3 font-sans text-sm text-text-mid">No orders yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {user.orders.map((o) => (
                  <li
                    key={o.id}
                    className="calm-card calm-catalogue-row relative flex items-center gap-3 rounded-full border border-sand px-4 py-2.5"
                  >
                    <div className="min-w-0 flex-1 font-sans text-sm">
                      <Link
                        href={`/admin/orders/${o.id}`}
                        className="text-ink after:absolute after:inset-0 after:rounded-full focus-visible:outline-none"
                      >
                        {o.orderNumber}
                      </Link>
                      <span className="ml-2 text-xs text-text-light">
                        {o.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                      </span>
                    </div>
                    <span className="calm-chip" data-tone="neutral">
                      {o.status.replace(/_/g, " ").toLowerCase()}
                    </span>
                    <span className="font-sans text-sm tabular-nums text-ink">
                      ₦{Math.round(o.total).toLocaleString("en-NG")}
                    </span>
                    <span className="pill-chevron" aria-hidden>
                      <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {user.addresses.length > 0 ? (
            <section className={`${calmCard} p-5 sm:p-6`}>
              <h2 className={calmLabel}>Saved addresses</h2>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {user.addresses.map((a) => (
                  <li key={a.id} className="rounded-2xl border border-sand/70 p-4 font-sans text-sm">
                    <p className="text-text-mid">
                      {a.label ?? "Address"}
                      {a.isDefault ? <span className="calm-tag ml-2">Default</span> : null}
                    </p>
                    <p className="mt-1 text-ink">
                      {a.street}
                      {a.addressLine2 ? `, ${a.addressLine2}` : ""}, {a.city}, {a.state}, {a.country}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {wallet && money.ok ? <AdminCustomerWalletForm userId={user.id} balanceNGN={wallet.balanceNGN} /> : null}
          <AdminCustomerPointsForm userId={user.id} currentBalance={user.pointsBalance} />
        </div>

        <aside className="space-y-5">
          {wallet ? (
            <section className={`${calmCard} p-5`}>
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-display text-[22px] font-semibold text-ink">Wallet</h2>
                <span className="font-sans text-sm tabular-nums text-ink">
                  ₦{wallet.balanceNGN.toLocaleString("en-NG")}
                </span>
              </div>
              {wallet.entries.length === 0 ? (
                <p className="mt-3 font-sans text-sm text-text-mid">Nothing yet.</p>
              ) : (
                <ol className="mt-3 space-y-3">
                  {wallet.entries.map((w) => (
                    <li key={w.id} className="flex gap-3 font-sans text-sm">
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${w.amountNGN >= 0 ? "bg-success" : "bg-gold"}`}
                        aria-hidden
                      />
                      <div className="min-w-0">
                        <p className="text-ink">
                          {w.amountNGN >= 0 ? "+" : "−"}₦{Math.abs(w.amountNGN).toLocaleString("en-NG")} {w.description}
                          {w.orderRef ? ` (${w.orderRef})` : ""}
                        </p>
                        <p className="text-xs text-text-light">
                          {w.createdByName ?? "Staff"} ·{" "}
                          {w.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          ) : null}
          <section className={`${calmCard} p-5`}>
            <h2 className="font-display text-[22px] font-semibold text-ink">Points</h2>
            {user.pointsHistory.length === 0 ? (
              <p className="mt-3 font-sans text-sm text-text-mid">Nothing yet.</p>
            ) : (
              <ol className="mt-3 space-y-3">
                {user.pointsHistory.map((p) => (
                  <li key={p.id} className="flex gap-3 font-sans text-sm">
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${p.amount >= 0 ? "bg-success" : "bg-gold"}`}
                      aria-hidden
                    />
                    <div className="min-w-0">
                      <p className="text-ink">
                        {p.amount >= 0 ? "+" : "−"}
                        {Math.abs(p.amount).toLocaleString()} {p.description}
                      </p>
                      <p className="text-xs text-text-light">
                        {p.type.replace(/_/g, " ").toLowerCase()} ·{" "}
                        {p.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
