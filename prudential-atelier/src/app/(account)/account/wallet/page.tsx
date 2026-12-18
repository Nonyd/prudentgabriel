import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getExchangeRates, convertFromNGN, formatPrice } from "@/lib/currency";
import { getPointRateNGN, pointsToNaira } from "@/lib/points";
import Link from "next/link";

export default async function WalletPage() {
  const session = await auth();
  const userId = session!.user!.id!;
  const [user, txs, rateNGN] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { pointsBalance: true } }),
    prisma.pointsTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    getPointRateNGN(),
  ]);
  const pts = user?.pointsBalance ?? 0;
  const valueNGN = pointsToNaira(pts, rateNGN);
  const rates = await getExchangeRates();
  const usd = convertFromNGN(valueNGN, "USD", rates);
  const gbp = convertFromNGN(valueNGN, "GBP", rates);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="calm-account-rise flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="calm-account-title">Points and wallet</h1>
          <p className="calm-account-lede">Your Prudent Points and how they move</p>
        </div>
        <Link href="/rtw" className="calm-account-btn">
          Shop and earn more
        </Link>
      </header>

      <section
        className="calm-account-dark calm-account-rise px-6 py-5"
        style={{ ["--d" as string]: "0.05s" }}
        aria-label="Your Prudent Points"
      >
        <p className="font-sans text-sm text-[#e2d1c2]">Prudent Points</p>
        <p className="mt-1 font-display text-[44px] font-semibold leading-none">{pts.toLocaleString()}</p>
        <p className="mt-2 font-sans text-[15px]">
          = ₦{Math.round(valueNGN).toLocaleString("en-NG")} at ₦{rateNGN} per point
        </p>
        <p className="mt-0.5 font-sans text-[13px] text-[#e2d1c2]">
          ≈ {formatPrice(usd, "USD")} · {formatPrice(gbp, "GBP")}
        </p>
      </section>

      <section
        className="calm-account-card calm-account-rise px-[22px] py-[18px]"
        style={{ ["--d" as string]: "0.1s" }}
      >
        <h2 className="calm-account-h2">How points work</h2>
        <ul className="mt-3 space-y-2.5 font-sans text-[15px] text-text-mid">
          <li className="flex gap-3">
            <span className="calm-account-dot" data-tone="now" aria-hidden />
            Earn points per ₦100 of garment spend. The rate is set in the atelier.
          </li>
          <li className="flex gap-3">
            <span className="calm-account-dot" data-tone="done" aria-hidden />
            Referral points arrive when your friend completes their first paid order.
          </li>
          <li className="flex gap-3">
            <span className="calm-account-dot" data-tone="done" aria-hidden />
            Points cover the garment, never shipping, and may pay an order in full.
          </li>
        </ul>
      </section>

      <section
        className="calm-account-card calm-account-rise px-[22px] py-[18px]"
        style={{ ["--d" as string]: "0.14s" }}
      >
        <h2 className="calm-account-h2">Points history</h2>
        {txs.length === 0 ? (
          <p className="mt-3 font-sans text-sm text-text-mid">No transactions yet.</p>
        ) : (
          <ul className="mt-2" role="list">
            {txs.map((t, i) => (
              <li
                key={t.id}
                className={`flex items-center gap-3 py-3 font-sans text-sm ${i > 0 ? "border-t border-sand/50" : ""}`}
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-choc dark:text-cream">{t.description}</p>
                  <p className="mt-0.5 text-[13px] text-text-mid">
                    {new Date(t.createdAt).toLocaleString()}
                    {t.balanceAfter != null ? ` · balance ${t.balanceAfter}` : ""}
                  </p>
                </div>
                <span className="calm-chip" data-tone={t.amount >= 0 ? "done" : "wine"}>
                  {t.amount >= 0 ? "+" : ""}
                  {t.amount}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
