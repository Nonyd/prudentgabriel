import { prisma } from "@/lib/prisma";
import { avatarTone, formatPrice, getInitials } from "@/lib/utils";

export async function AdminOutstandingBalances() {
  const orders = await prisma.bespokeOrder.findMany({
    where: { balance: { gt: 0 } },
    orderBy: [{ balance: "desc" }, { deliveryDate: "asc" }],
    take: 25,
    select: {
      id: true,
      orderRef: true,
      clientName: true,
      totalAmount: true,
      amountPaid: true,
      balance: true,
      deliveryDate: true,
    },
  });

  if (orders.length === 0) return null;

  const totalOutstanding = orders.reduce((sum, o) => sum + o.balance, 0);

  return (
    <section className="calm-ops-card">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="calm-ops-h2">Outstanding balances</h2>
        <span className="font-sans text-sm text-text-mid">
          Total <span className="font-medium text-wine">{formatPrice(totalOutstanding, "NGN")}</span>
        </span>
      </div>
      <p className="mt-1 font-sans text-sm text-text-mid">Bespoke orders with a balance still due</p>
      <ul className="mt-4 space-y-3">
        {orders.map((o) => {
          const pct = o.totalAmount > 0 ? Math.min(100, Math.round((o.amountPaid / o.totalAmount) * 100)) : 0;
          return (
            <li key={o.id} className="calm-ops-row !rounded-2xl" data-shape="card">
              <span className="calm-avatar" data-tone={avatarTone(o.clientName)} aria-hidden>
                {getInitials(o.clientName)}
              </span>
              <div className="min-w-0 flex-1 font-sans text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="truncate font-medium text-ink">
                    {o.clientName} <span className="font-normal text-text-light">· {o.orderRef}</span>
                  </p>
                  <p className="font-medium tabular-nums text-wine">{formatPrice(o.balance, "NGN")}</p>
                </div>
                <div className="calm-ops-meter mt-2" aria-hidden>
                  <span style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-1 text-xs text-text-light">
                  Paid {formatPrice(o.amountPaid, "NGN")} of {formatPrice(o.totalAmount, "NGN")}
                  {o.deliveryDate ? ` · delivery ${o.deliveryDate.toLocaleDateString("en-GB", { dateStyle: "medium" })}` : ""}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
