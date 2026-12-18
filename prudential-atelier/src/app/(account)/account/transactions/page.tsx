import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { auth } from "@/auth";
import {
  formatGateway,
  formatTransactionStatus,
  getClientTransactions,
} from "@/lib/client-transactions";
import { formatPrice } from "@/lib/utils";
import { provenEmail } from "@/lib/email-verification";

function formatWhen(date: Date): string {
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  });
}

export default async function AccountTransactionsPage() {
  const session = await auth();
  const userId = session!.user!.id!;
  const email = await provenEmail(userId);

  const transactions = await getClientTransactions(userId, email);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="calm-account-rise">
        <h1 className="calm-account-title">Transactions</h1>
        <p className="calm-account-lede">
          {transactions.length === 0
            ? "No payment activity yet"
            : `${transactions.length} transaction${transactions.length === 1 ? "" : "s"}`}
        </p>
      </header>

      {transactions.length === 0 ? (
        <div className="calm-account-card calm-account-rise px-6 py-12 text-center">
          <p className="font-display text-2xl text-choc dark:text-cream">Nothing here yet</p>
          <p className="mx-auto mt-2 max-w-md font-sans text-sm text-text-mid">
            When you pay for consultations, commissions, or ready-to-wear orders, they will appear here.
          </p>
          <Link href="/rtw" className="calm-account-btn mt-6">
            Browse the collection
          </Link>
        </div>
      ) : (
        <ul className="space-y-2.5" role="list">
          {transactions.map((tx) => {
            const status = formatTransactionStatus(tx.status);
            const s = status.toLowerCase();
            const tone = /fail|cancel|refund|declin|expire/.test(s)
              ? "wine"
              : /pend|await|process|partial/.test(s)
                ? "needs"
                : /paid|success|complete|confirm|receiv/.test(s)
                  ? "done"
                  : "neutral";
            return (
              <li key={tx.id} className="calm-account-row flex-wrap sm:flex-nowrap">
                <div className="min-w-0 flex-1 basis-full sm:basis-auto">
                  <p className="truncate font-sans text-[15px] font-medium text-choc dark:text-cream">
                    {tx.href ? (
                      <Link href={tx.href} className="hover:underline">
                        {tx.label}
                      </Link>
                    ) : (
                      tx.label
                    )}
                  </p>
                  {tx.detail ? <p className="truncate font-sans text-[13px] text-text-mid">{tx.detail}</p> : null}
                </div>
                <div className="min-w-0 font-sans text-[13px] text-text-mid sm:w-[200px]">
                  <p>{formatWhen(tx.date)}</p>
                  <p className="truncate" title={tx.reference ?? undefined}>
                    {formatGateway(tx.gateway)}
                    {tx.reference ? ` · Ref: ${tx.reference}` : ""}
                  </p>
                </div>
                <p className="ml-auto whitespace-nowrap text-right font-sans text-[15px] font-medium text-choc dark:text-cream sm:w-[130px]">
                  {formatPrice(tx.amount, tx.currency as "NGN" | "USD" | "GBP")}
                </p>
                <span className="calm-chip whitespace-nowrap" data-tone={tone}>
                  {status}
                </span>
                {tx.href ? (
                  <span className="pill-chevron" aria-hidden>
                    <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
