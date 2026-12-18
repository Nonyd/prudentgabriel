import { prisma } from "@/lib/prisma";
import { getSetting } from "@/lib/settings";
import { parseCartSnapshot, RECENT_MANUAL_WARN_MS } from "@/lib/checkout-session";
import { AbandonedCheckoutsClient } from "@/components/admin/AbandonedCheckoutsClient";

function whatsappUrl(number: string, email: string, value: string): string | null {
  const digits = number.replace(/\D/g, "");
  if (!digits) return null;
  const text = encodeURIComponent(`Hello, this is Prudential Atelier about the bag at ${email} (${value}).`);
  return `https://wa.me/${digits}?text=${text}`;
}

export default async function AdminAbandonedCheckoutsPage() {
  const [sessions, wa] = await Promise.all([
    prisma.checkoutSession.findMany({ take: 80 }),
    getSetting("social_whatsapp"),
  ]);

  const valued = sessions
    .map((s) => {
      const snap = parseCartSnapshot(s.cartSnapshot);
      return { s, snap, value: snap.subtotalNGN };
    })
    .sort((a, b) => b.value - a.value);

  const now = Date.now();
  const rows = valued.map(({ s, snap, value }) => {
    const valueLabel = `₦${Math.round(value).toLocaleString("en-NG")}`;
    const highValue = value >= 150_000;
    return {
      id: s.id,
      email: s.email,
      itemsLabel: snap.lines.map((l) => `${l.productName} ×${l.quantity}`).join(", ") || "—",
      valueLabel,
      furthestStep: s.furthestStep,
      lastActiveAt: s.lastActiveAt.toISOString().slice(0, 16).replace("T", " "),
      remindersSent: s.remindersSent,
      recovered: Boolean(s.recoveredAt),
      whatsappUrl: highValue ? whatsappUrl(wa ?? "", s.email, valueLabel) : null,
      recentWarning: Boolean(s.lastReminderAt && now - s.lastReminderAt.getTime() < RECENT_MANUAL_WARN_MS),
    };
  });

  const open = valued.filter(({ s }) => !s.recoveredAt);
  const leftBehind = open.reduce((sum, v) => sum + v.value, 0);
  const recoveredCount = valued.length - open.length;
  const naira = (n: number) =>
    n >= 1_000_000 ? `₦${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}m` : `₦${Math.round(n).toLocaleString("en-NG")}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-ink">Abandoned checkouts</h1>
        <p className="calm-ops-sub max-w-2xl">
          People who reached checkout but did not pay. Email captured at step 1, high value first. Two automatic
          reminders, then stop. No discount codes.
        </p>
      </div>
      <div className="calm-ops-kpis" style={{ ["--calm-ops-cols" as string]: 3 }}>
        <div className="calm-ops-kpi">
          <span className="calm-ops-kpi-label">Still waiting</span>
          <span className="calm-ops-kpi-value">{open.length}</span>
        </div>
        <div className="calm-ops-kpi">
          <span className="calm-ops-kpi-label">Value left behind</span>
          <span className="calm-ops-kpi-value" data-tone={leftBehind > 0 ? "wine" : undefined}>
            {naira(leftBehind)}
          </span>
        </div>
        <div className="calm-ops-kpi">
          <span className="calm-ops-kpi-label">Recovered</span>
          <span className="calm-ops-kpi-value" data-tone={recoveredCount > 0 ? "done" : undefined}>
            {recoveredCount}
          </span>
        </div>
      </div>
      <AbandonedCheckoutsClient rows={rows} />
    </div>
  );
}
