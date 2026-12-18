"use client";

import { useState } from "react";
import type { LoyaltyTier, PointsTransaction } from "@prisma/client";
import Link from "next/link";
import { Check } from "lucide-react";
import type { ClientTierStatus } from "@/lib/loyalty-tiers";
import { formatDate } from "@/lib/utils";

type TierCard = { tier: LoyaltyTier; label: string; minSpendNGN: number; perks: string[] };

type Props = {
  pointsBalance: number;
  pointsValueNGN: number;
  rateNGN: number;
  status: ClientTierStatus;
  tiers: TierCard[];
  copy: string;
  expiringPoints: number;
  expiringOn: string | null;
  history: PointsTransaction[];
  page: number;
  totalPages: number;
};

const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;

export function LoyaltyClient(props: Props) {
  const [page, setPage] = useState(props.page);
  const { status } = props;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="calm-account-rise">
        <h1 className="calm-account-title">Points and wallet</h1>
        <p className="calm-account-lede">
          Prudent Points: worth ₦{props.rateNGN} each on your next piece.
        </p>
      </header>

      <div className="calm-account-rise grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]" style={{ ["--d" as string]: "0.05s" }}>
        <section className="calm-account-dark px-6 py-5" aria-label="Your Prudent Points">
          <p className="font-sans text-sm text-cream/80">{status.tierLabel} member · Prudent Points</p>
          <p className="mt-1 font-display text-[44px] font-semibold leading-none">
            {props.pointsBalance.toLocaleString()}
          </p>
          <p className="mt-1.5 font-sans text-sm text-[#e2d1c2]">
            Worth {naira(props.pointsValueNGN)} off your next piece
          </p>
          {status.heldUntil ? (
            <p className="mt-1 font-sans text-[13px] text-[#e2d1c2]/80">
              Your {status.tierLabel} status runs to {status.heldUntil}.
            </p>
          ) : null}
          {status.nextTier ? (
            <>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-[rgba(247,242,236,0.2)]">
                <div
                  className="calm-progress h-full rounded-full bg-[#c9a84c]"
                  style={{ width: `${status.progressPercent}%` }}
                />
              </div>
              <p className="mt-2 font-sans text-[13px] text-[#e2d1c2]">
                {naira(status.spendThisYear)} spent this year. {naira(status.spendToNext)} more this year to reach{" "}
                {status.nextTierLabel}.
              </p>
            </>
          ) : null}
        </section>

        <div className="grid grid-cols-2 gap-3">
          <div className="calm-account-card px-[18px] py-3.5">
            <p className="font-sans text-[13px] text-text-mid">Tier</p>
            <p className="mt-0.5 font-display text-[30px] font-semibold leading-tight text-choc dark:text-cream">
              {status.tierLabel}
            </p>
            {status.nextTier ? (
              <p className="font-sans text-[13px] text-text-mid">
                {naira(status.spendToNext)} to {status.nextTierLabel}
              </p>
            ) : null}
          </div>
          <div className="calm-account-card px-[18px] py-3.5">
            <p className="font-sans text-[13px] text-text-mid">Expiring</p>
            <p className="mt-0.5 font-display text-[30px] font-semibold leading-tight text-[#6e5010] dark:text-[#e8c96a]">
              {props.expiringPoints > 0 ? props.expiringPoints.toLocaleString() : "None"}
            </p>
            <p className="font-sans text-[13px] text-text-mid">
              {props.expiringPoints > 0 && props.expiringOn
                ? formatDate(props.expiringOn, "dd MMM yyyy")
                : "in the next 30 days"}
            </p>
          </div>
        </div>
      </div>

      {props.expiringPoints > 0 && props.expiringOn ? (
        <p className="calm-account-rise rounded-[14px] border border-[#ead9b4] bg-[#f5edd6]/60 px-4 py-3 font-sans text-sm text-choc dark:text-cream">
          {props.expiringPoints.toLocaleString()} Prudent Points expire on{" "}
          {formatDate(props.expiringOn, "dd MMM yyyy")}. Use them on a piece before they lapse.
        </p>
      ) : null}

      <section className="calm-account-card calm-account-rise space-y-3 px-[22px] py-[18px]" style={{ ["--d" as string]: "0.1s" }}>
        <h2 className="calm-account-h2">The programme</h2>
        <p className="max-w-2xl font-sans text-[15px] leading-relaxed text-text-mid">{props.copy}</p>
        <p className="max-w-2xl font-sans text-[15px] leading-relaxed text-text-mid">
          Your tier follows what you spend with the house in a calendar year. A tier you reach is yours for the rest
          of that year and all of the next.
        </p>
      </section>

      <section className="calm-account-rise" style={{ ["--d" as string]: "0.14s" }}>
        <h2 className="calm-account-h2">Tier benefits</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {props.tiers.map((t) => {
            const current = t.tier === status.tier;
            return (
              <div
                key={t.tier}
                className={`calm-account-card px-4 py-4 ${current ? "ring-2 ring-[#c9a84c]/60" : ""}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-xl font-semibold text-choc dark:text-cream">{t.label}</p>
                  {current ? (
                    <span className="calm-chip" data-tone="needs">
                      You
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 font-sans text-[13px] text-text-mid">
                  {t.minSpendNGN > 0 ? `${naira(t.minSpendNGN)} a year` : "Every client"}
                </p>
                <ul className="mt-3 space-y-1.5 font-sans text-sm text-choc dark:text-cream">
                  {t.perks.map((perk) => (
                    <li key={perk} className="flex gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2f5e3d]" strokeWidth={2.25} aria-hidden />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      <section className="calm-account-card calm-account-rise px-[22px] py-[18px]" style={{ ["--d" as string]: "0.18s" }}>
        <h2 className="calm-account-h2">Points history</h2>
        {props.history.length === 0 ? (
          <p className="mt-3 font-sans text-sm text-text-mid">No points yet. They arrive with your first paid order.</p>
        ) : (
          <ul className="mt-2" role="list">
            {props.history.map((tx, i) => (
              <li
                key={tx.id}
                className={`flex flex-wrap items-center gap-x-4 gap-y-1 py-3 font-sans text-sm ${
                  i > 0 ? "border-t border-sand/50" : ""
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-choc dark:text-cream">
                    {tx.description ?? tx.type}
                    {tx.orderId ? (
                      <>
                        {" "}
                        <Link
                          href={`/account/orders/${tx.orderId}`}
                          className="font-normal text-nut underline underline-offset-2"
                        >
                          Order
                        </Link>
                      </>
                    ) : null}
                  </p>
                  <p className="mt-0.5 text-[13px] text-text-mid">
                    {formatDate(tx.createdAt, "dd MMM yyyy")} · {tx.type.replace(/_/g, " ").toLowerCase()}
                    {tx.balanceAfter != null ? ` · balance ${tx.balanceAfter.toLocaleString()}` : ""}
                  </p>
                </div>
                <span className="text-right text-[13px] text-text-mid">
                  ₦
                  {Math.round(
                    Math.abs(tx.amount) * (tx.rateNGN && tx.rateNGN > 0 ? tx.rateNGN : props.rateNGN),
                  ).toLocaleString("en-NG")}
                </span>
                <span className="calm-chip" data-tone={tx.amount >= 0 ? "done" : "wine"}>
                  {tx.amount >= 0 ? "+" : "−"}
                  {Math.abs(tx.amount).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
        {props.totalPages > 1 ? (
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="calm-account-btn-ghost"
            >
              Previous
            </button>
            <Link href={`/account/loyalty?page=${page + 1}`} className="calm-account-btn-ghost">
              Next
            </Link>
          </div>
        ) : null}
      </section>
    </div>
  );
}
