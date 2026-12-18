"use client";

import toast from "react-hot-toast";
import { Copy } from "lucide-react";
import { CopyReferralClient } from "@/components/account/CopyReferralClient";

type ReferralRow = {
  firstName: string;
  joinedAt: string;
  status: "Joined" | "Ordered";
};

const STEPS = [
  { text: "Share your unique link with friends", tone: "now" },
  { text: "They register and receive a welcome bonus", tone: "done" },
  { text: "You earn points when they join, and more when they order", tone: "done" },
] as const;

export function ReferralsClient({
  link,
  stats,
  referrals,
}: {
  link: string;
  stats: { totalReferred: number; converted: number; pointsEarned: number };
  referrals: ReferralRow[];
}) {
  const figures: { label: string; value: number; good?: boolean }[] = [
    { label: "Friends joined", value: stats.totalReferred },
    { label: "Bought", value: stats.converted, good: true },
    { label: "Points earned", value: stats.pointsEarned, good: true },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="calm-account-rise flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="calm-account-title">Refer a friend</h1>
          <p className="calm-account-lede">Share your link and earn rewards when friends join and shop.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(link);
            toast.success("Link copied");
          }}
          className="calm-account-btn"
        >
          <Copy className="h-4 w-4" strokeWidth={1.75} aria-hidden />
          Copy link
        </button>
      </header>

      <div className="calm-account-rise grid grid-cols-1 gap-3 sm:grid-cols-3" style={{ ["--d" as string]: "0.05s" }}>
        {figures.map((f) => (
          <div key={f.label} className="calm-account-card px-[18px] py-3.5">
            <p className="font-sans text-[13px] text-text-mid">{f.label}</p>
            <p
              className={`mt-0.5 font-display text-[30px] font-semibold leading-tight ${
                f.good && f.value > 0 ? "text-[#2f5e3d] dark:text-[#9fd0ad]" : "text-choc dark:text-cream"
              }`}
            >
              {f.value.toLocaleString()}
            </p>
          </div>
        ))}
      </div>

      <div className="calm-account-rise flex flex-col gap-5 lg:flex-row" style={{ ["--d" as string]: "0.1s" }}>
        <div className="min-w-0 flex-1 space-y-4">
          <section className="calm-account-card space-y-3 px-[22px] py-[18px]">
            <h2 className="calm-account-h2">Your link</h2>
            <p className="calm-account-inset break-all px-4 py-3 font-sans text-[15px] text-choc dark:text-cream">
              {link}
            </p>
            <CopyReferralClient link={link} />
          </section>

          <section className="calm-account-card px-[22px] py-[18px]">
            <h2 className="calm-account-h2">Friends</h2>
            {referrals.length === 0 ? (
              <p className="mt-3 font-sans text-sm text-text-mid">Share your link to start earning.</p>
            ) : (
              <ul className="mt-2" role="list">
                {referrals.map((r, i) => (
                  <li
                    key={i}
                    className={`flex items-center gap-3 py-3 font-sans text-sm ${i > 0 ? "border-t border-sand/50" : ""}`}
                  >
                    <span className="min-w-0 font-medium text-choc dark:text-cream">{r.firstName}</span>
                    <span className="flex-1 text-text-mid">
                      Joined {new Date(r.joinedAt).toLocaleDateString("en-GB")}
                    </span>
                    <span className="calm-chip" data-tone={r.status === "Ordered" ? "done" : "needs"}>
                      {r.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="w-full shrink-0 lg:w-[330px]">
          <section className="calm-account-card space-y-3.5 px-[22px] py-[18px]">
            <h2 className="calm-account-h2">How it works</h2>
            <ol className="space-y-3.5" role="list">
              {STEPS.map((s, i) => (
                <li key={s.text} className="flex gap-3 font-sans text-sm">
                  <span className="calm-account-dot" data-tone={s.tone} aria-hidden />
                  <div>
                    <p className="leading-snug text-choc dark:text-cream">{s.text}</p>
                    <p className="mt-0.5 text-xs text-text-mid">Step {i + 1}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
