import { PointsType, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { avatarTone, getInitials } from "@/lib/utils";
import { CalmEmpty, CalmKpis, CalmPageHeader, calmLabel } from "@/components/admin/calm/CalmKit";

export default async function AdminReferralsPage() {
  const [referrers, issued, redeemed] = await Promise.all([
    prisma.user.findMany({
      where: { role: Role.CUSTOMER },
      include: { _count: { select: { referrals: true } } },
    }),
    prisma.pointsTransaction.aggregate({
      where: {
        type: { in: [PointsType.EARNED_REFERRAL, PointsType.EARNED_SIGNUP] },
      },
      _sum: { amount: true },
    }),
    prisma.pointsTransaction.aggregate({
      where: { type: PointsType.REDEEMED },
      _sum: { amount: true },
    }),
  ]);

  const top = [...referrers].sort((a, b) => b._count.referrals - a._count.referrals).slice(0, 10);

  const referredTotal = referrers.reduce((n, u) => n + u._count.referrals, 0);

  return (
    <div className="space-y-6">
      <CalmPageHeader title="Referrals" sub="Who brought whom, and the points it earned" />

      <CalmKpis
        items={[
          { label: "People referred", value: referredTotal.toLocaleString() },
          { label: "Points given (referrals and sign-ups)", value: (issued._sum.amount ?? 0).toLocaleString(), tone: "done" },
          { label: "Points redeemed", value: Math.abs(redeemed._sum.amount ?? 0).toLocaleString(), tone: "wine" },
        ]}
      />

      <section className="space-y-3">
        <h2 className={calmLabel}>Top referrers</h2>
        {top.length === 0 ? (
          <CalmEmpty>No referrals yet.</CalmEmpty>
        ) : (
          <ol className="space-y-2.5">
            {top.map((u, i) => {
              const name = u.name ?? u.email;
              return (
                <li
                  key={u.id}
                  className="calm-catalogue-row flex items-center gap-4 rounded-full border border-sand bg-bg-card px-4 py-3"
                >
                  <span className="w-6 text-right font-display text-[20px] tabular-nums text-text-light">{i + 1}</span>
                  <span className="calm-avatar" data-tone={avatarTone(name)} aria-hidden>
                    {getInitials(name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-sans text-sm text-ink">{name}</p>
                    {u.name ? <p className="truncate font-sans text-xs text-text-light">{u.email}</p> : null}
                  </div>
                  <span className="calm-chip" data-tone={u._count.referrals > 0 ? "done" : "neutral"}>
                    {u._count.referrals} {u._count.referrals === 1 ? "referral" : "referrals"}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
