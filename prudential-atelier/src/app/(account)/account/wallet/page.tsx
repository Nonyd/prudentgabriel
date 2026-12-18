import Link from "next/link";
import type { ReactNode } from "react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getClientTransactions } from "@/lib/client-transactions";
import { convertFromNGN, formatPrice, getExchangeRates } from "@/lib/currency";
import { provenEmail } from "@/lib/email-verification";
import { getClientTierStatus } from "@/lib/loyalty-tiers";
import { getPointRateNGN, pointsToNaira } from "@/lib/points";
import { formatPrice as formatAnyPrice } from "@/lib/utils";
import { getWalletView } from "@/lib/wallet";

const naira = (n: number) => `₦${n.toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
const shortDate = (d: Date) =>
  d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }),
    timeZone: "Africa/Lagos",
  });

function Tile({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "green" | "gold" }) {
  return (
    <div className="calm-account-card px-[18px] py-4">
      <p className="font-sans text-[13px] text-text-mid">{label}</p>
      <p
        className={`mt-1 font-display text-[30px] font-semibold leading-tight ${
          tone === "green" ? "text-success" : tone === "gold" ? "text-[#7a5c12] dark:text-gold" : "text-choc dark:text-cream"
        }`}
      >
        {value}
      </p>
      {hint ? <p className="mt-0.5 font-sans text-[13px] text-text-mid">{hint}</p> : null}
    </div>
  );
}

function Card({ title, delay, children }: { title: string; delay: number; children: ReactNode }) {
  return (
    <section
      className="calm-account-card calm-account-rise px-[22px] py-[18px]"
      style={{ ["--d" as string]: `${delay}s` }}
    >
      <h2 className="calm-account-h2">{title}</h2>
      {children}
    </section>
  );
}

export default async function WalletPage() {
  const session = await auth();
  const userId = session!.user!.id!;
  const now = new Date();
  const in30 = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const [user, txs, rateNGN, rates, wallet, status, expiring, payments] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { pointsBalance: true } }),
    prisma.pointsTransaction.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 50 }),
    getPointRateNGN(),
    getExchangeRates(),
    getWalletView(userId),
    getClientTierStatus(userId, { now }),
    prisma.pointsTransaction.aggregate({
      where: { userId, remaining: { gt: 0 }, expiresAt: { gt: now, lte: in30 } },
      _sum: { remaining: true },
      _min: { expiresAt: true },
    }),
    provenEmail(userId).then((email) => getClientTransactions(userId, email)),
  ]);
  const pts = user?.pointsBalance ?? 0;
  const valueNGN = pointsToNaira(pts, rateNGN);
  const usd = convertFromNGN(valueNGN, "USD", rates);
  const gbp = convertFromNGN(valueNGN, "GBP", rates);
  const expiringPoints = expiring._sum.remaining ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <header className="calm-account-rise flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="calm-account-title">Points and wallet</h1>
          <p className="calm-account-lede">
            You earn {status.pointsPer100} {status.pointsPer100 === 1 ? "point" : "points"} for every ₦100 you spend on garments
          </p>
        </div>
        <Link href="/rtw" className="calm-account-btn">
          Use points
        </Link>
      </header>

      <div
        className={`calm-account-rise grid grid-cols-2 gap-3 ${wallet ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}
        style={{ ["--d" as string]: "0.05s" }}
      >
        <Tile label="Points" value={pts.toLocaleString()} hint={`Worth ${naira(Math.round(valueNGN))}`} tone="green" />
        {wallet ? <Tile label="Wallet" value={naira(wallet.balanceNGN)} /> : null}
        <Tile
          label="Tier"
          value={status.tierLabel}
          hint={status.nextTierLabel ? `${naira(Math.round(status.spendToNext))} more for ${status.nextTierLabel}` : undefined}
        />
        <Tile
          label="Expiring soon"
          value={expiringPoints.toLocaleString()}
          hint={expiring._min.expiresAt ? `From ${shortDate(expiring._min.expiresAt)}` : "Nothing in the next 30 days"}
          tone={expiringPoints ? "gold" : undefined}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-start">
        <div className="min-w-0 space-y-4">
          <Card title="Points history" delay={0.1}>
            {txs.length === 0 ? (
              <p className="mt-3 font-sans text-sm text-text-mid">No points yet. They arrive with your first order.</p>
            ) : (
              <ul className="mt-2" role="list">
                {txs.map((t, i) => (
                  <li
                    key={t.id}
                    className={`flex items-center gap-3 py-3.5 font-sans text-[15px] ${i > 0 ? "border-t border-sand/50" : ""}`}
                  >
                    <p className="min-w-0 flex-1">
                      <span className="font-medium text-choc dark:text-cream">{t.description}</span>{" "}
                      <span className="ml-1 whitespace-nowrap text-sm text-text-mid">{shortDate(t.createdAt)}</span>
                    </p>
                    <span className="calm-chip" data-tone={t.amount >= 0 ? "done" : "wine"}>
                      {t.amount >= 0 ? "+" : "−"}
                      {Math.abs(t.amount).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            {wallet ? (
              <Card title="Wallet" delay={0.14}>
                <p className="mt-2 font-sans text-[15px] text-text-mid">
                  Money we are holding for you, such as a refund you chose to keep as credit. Tell us when you next order
                  and we will put it towards it.
                </p>
                {wallet.entries.length ? (
                  <ul className="mt-3" role="list">
                    {wallet.entries.map((w) => (
                      <li key={w.id} className="flex items-center gap-3 border-t border-sand/50 py-3 font-sans text-sm">
                        <p className="min-w-0 flex-1">
                          <span className="font-medium text-choc dark:text-cream">{w.description}</span>
                          <span className="mt-0.5 block text-[13px] text-text-mid">
                            {w.orderRef ? `${w.orderRef} · ` : ""}
                            {shortDate(w.createdAt)}
                          </span>
                        </p>
                        <span className="calm-chip" data-tone={w.amountNGN >= 0 ? "done" : "wine"}>
                          {w.amountNGN >= 0 ? "+" : "−"}
                          {naira(Math.abs(w.amountNGN))}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Card>
            ) : null}
            <Card title={`${status.tierLabel} perks`} delay={0.16}>
              {status.perks.length ? (
                <ul className="mt-2 space-y-1.5 font-sans text-[15px] text-text-mid">
                  {status.perks.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              ) : null}
              <Link href="/account/loyalty" className="mt-3 inline-flex min-h-[44px] items-center font-sans text-sm font-medium text-nut underline underline-offset-2">
                See every tier
              </Link>
            </Card>
          </div>

          <p className="calm-account-inset px-4 py-3 font-sans text-[14px] text-text-mid">
            Each point is worth {naira(rateNGN)}. Your points are about {formatPrice(usd, "USD")} or {formatPrice(gbp, "GBP")}.
            They cover the garment, never shipping, and may pay for an order in full.
          </p>
        </div>

        <Card title="Transactions" delay={0.12}>
          {payments.length === 0 ? (
            <p className="mt-3 font-sans text-sm text-text-mid">No payments yet.</p>
          ) : (
            <ul className="mt-3 space-y-3.5" role="list">
              {payments.slice(0, 6).map((p, i) => (
                <li key={p.id} className="flex gap-3">
                  <span className="calm-account-dot" data-tone={i === 0 ? "now" : "done"} aria-hidden />
                  <p className="min-w-0 font-sans text-[15px] text-choc dark:text-cream">
                    {formatAnyPrice(p.amount, p.currency)} · {p.label}
                    <span className="block text-[13px] text-text-mid">{shortDate(p.date)}</span>
                  </p>
                </li>
              ))}
            </ul>
          )}
          <Link href="/account/transactions" className="mt-3 inline-flex min-h-[44px] items-center font-sans text-sm font-medium text-nut underline underline-offset-2">
            See all
          </Link>
        </Card>
      </div>
    </div>
  );
}
