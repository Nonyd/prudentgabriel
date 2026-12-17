import {
  InvoiceStatus,
  PaymentMethod,
  PaymentPurpose,
  PaymentStatus,
  Prisma,
  type Payment,
  type PaymentGateway,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/notifications";
import { logActivity } from "@/lib/logger";
import { getSetting } from "@/lib/settings";
import { depositIsSatisfied, roundToKobo } from "@/lib/money";
import { syncIntakeStageNotes } from "@/lib/atelier/intake-notes-sync";

export type PaymentSummary = {
  total: Prisma.Decimal;
  confirmed: Prisma.Decimal;
  pending: Prisma.Decimal;
  /** total − confirmed (pending does NOT reduce balance) */
  balance: Prisma.Decimal;
  depositRequired: Prisma.Decimal;
  depositSatisfied: boolean;
  isFullyPaid: boolean;
};

const D = Prisma.Decimal;
const ZERO = new D(0);

export function dec(n: number | string | Prisma.Decimal): Prisma.Decimal {
  return n instanceof D ? n : new D(n);
}

export function toNumber(d: Prisma.Decimal): number {
  return Number(d.toFixed(2));
}

export function gatewayToPaymentMethod(gateway: PaymentGateway | null | undefined): PaymentMethod {
  switch (gateway) {
    case "PAYSTACK":
      return PaymentMethod.PAYSTACK;
    case "FLUTTERWAVE":
      return PaymentMethod.FLUTTERWAVE;
    case "STRIPE":
      return PaymentMethod.STRIPE;
    case "MONNIFY":
      return PaymentMethod.MONNIFY;
    case "ROLLAPAY":
      return PaymentMethod.ROLLAPAY;
    case "BANK_TRANSFER":
      return PaymentMethod.BANK_TRANSFER;
    default:
      return PaymentMethod.MANUAL;
  }
}

/** CMS-managed default atelier deposit %. Per-quotation / per-invoice values override this. RTW is unaffected. */
export async function getBespokeDepositPercent(): Promise<number> {
  const raw = await getSetting("bespoke_deposit_percent");
  const n = raw != null ? Number.parseFloat(raw) : 70;
  if (!Number.isFinite(n) || n < 0 || n > 100) return 70;
  return n;
}

export function buildDepositPaymentTerms(params: {
  total: number;
  depositPercent: number;
  currency?: string;
}): string {
  const pct = params.depositPercent;
  const total = params.total;
  const deposit = roundToKobo(total * (pct / 100));
  const balance = roundToKobo(total - deposit);
  const fmt = (n: number) =>
    params.currency === "USD"
      ? `$${n.toLocaleString("en-US")}`
      : params.currency === "GBP"
        ? `£${n.toLocaleString("en-GB")}`
        : params.currency === "EUR"
          ? `€${n.toLocaleString("en-IE")}`
          : `₦${n.toLocaleString("en-NG")}`;

  return `PAYMENT TERMS\n\nOption A: ${pct}% Deposit\nPay ${fmt(deposit)} now to begin production.\nRemaining ${fmt(balance)} due before delivery.\n\nOption B: Full Payment\nPay ${fmt(total)} in full.`;
}

function sumAmounts(rows: { amount: Prisma.Decimal }[]): Prisma.Decimal {
  return rows.reduce((acc, r) => acc.plus(r.amount), ZERO);
}

function buildSummary(params: {
  total: Prisma.Decimal;
  confirmed: Prisma.Decimal;
  pending: Prisma.Decimal;
  depositRequired: Prisma.Decimal;
}): PaymentSummary {
  const total = params.total.toDecimalPlaces(2);
  const confirmed = params.confirmed.toDecimalPlaces(2);
  const pending = params.pending.toDecimalPlaces(2);
  const depositRequired = params.depositRequired.toDecimalPlaces(2);
  const balance = Prisma.Decimal.max(ZERO, total.minus(confirmed));
  const depositSatisfied = depositIsSatisfied(toNumber(confirmed), toNumber(depositRequired));
  const isFullyPaid = confirmed.gte(total) && total.gt(ZERO);
  return {
    total,
    confirmed,
    pending,
    balance,
    depositRequired,
    depositSatisfied,
    isFullyPaid,
  };
}

async function resolveOrderDepositRequired(
  bespokeOrderId: string,
  total: Prisma.Decimal,
): Promise<Prisma.Decimal> {
  const order = await prisma.bespokeOrder.findUnique({
    where: { id: bespokeOrderId },
    select: { quotationId: true },
  });
  if (order?.quotationId) {
    const invoice = await prisma.invoice.findFirst({
      where: { quotationId: order.quotationId },
      orderBy: { createdAt: "desc" },
      select: { depositRequired: true, exchangeRate: true },
    });
    if (invoice) {
      const rate = invoice.exchangeRate > 0 ? invoice.exchangeRate : 1;
      return dec(invoice.depositRequired).mul(rate).toDecimalPlaces(2);
    }
  }
  const pct = await getBespokeDepositPercent();
  return total.mul(pct).div(100).toDecimalPlaces(2);
}

/**
 * Authoritative payment summary for a bespoke order.
 * Balance is derived from Payment rows — never from BespokeOrder.amountPaid.
 */
export async function getOrderPaymentSummary(bespokeOrderId: string): Promise<PaymentSummary> {
  const order = await prisma.bespokeOrder.findUnique({
    where: { id: bespokeOrderId },
    select: { id: true, totalAmount: true },
  });
  if (!order) {
    throw new Error(`BespokeOrder not found: ${bespokeOrderId}`);
  }

  const total = dec(order.totalAmount).toDecimalPlaces(2);
  const depositRequired = await resolveOrderDepositRequired(bespokeOrderId, total);

  const [confirmedRows, pendingRows] = await Promise.all([
    prisma.payment.findMany({
      where: { bespokeOrderId, status: PaymentStatus.CONFIRMED },
      select: { amount: true },
    }),
    prisma.payment.findMany({
      where: { bespokeOrderId, status: PaymentStatus.PENDING },
      select: { amount: true },
    }),
  ]);

  return buildSummary({
    total,
    confirmed: sumAmounts(confirmedRows),
    pending: sumAmounts(pendingRows),
    depositRequired,
  });
}

/**
 * Authoritative payment summary for an invoice.
 * Confirmed total comes from Payment rows, not Invoice.depositPaid.
 */
export async function getInvoicePaymentSummary(invoiceId: string): Promise<PaymentSummary> {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    select: { id: true, total: true, depositRequired: true, exchangeRate: true },
  });
  if (!invoice) {
    throw new Error(`Invoice not found: ${invoiceId}`);
  }

  const rate = invoice.exchangeRate > 0 ? invoice.exchangeRate : 1;
  const total = dec(invoice.total).mul(rate).toDecimalPlaces(2);
  const depositRequired = dec(invoice.depositRequired).mul(rate).toDecimalPlaces(2);

  const [confirmedRows, pendingRows] = await Promise.all([
    prisma.payment.findMany({
      where: { invoiceId, status: PaymentStatus.CONFIRMED },
      select: { amount: true },
    }),
    prisma.payment.findMany({
      where: { invoiceId, status: PaymentStatus.PENDING },
      select: { amount: true },
    }),
  ]);

  return buildSummary({
    total,
    confirmed: sumAmounts(confirmedRows),
    pending: sumAmounts(pendingRows),
    depositRequired,
  });
}

/**
 * Keep productionUnlockedAt in sync with the ledger-derived deposit.
 * Unlock when depositSatisfied first becomes true (and confirmed > 0).
 * Relock when depositSatisfied becomes false — do not silently unset:
 * write PRODUCTION_RELOCK activity + PRODUCTION_RELOCKED admin notice.
 *
 * Already-completed stages stay completed. The stage gate reads
 * productionUnlockedAt, so further production stages block until relocked
 * money is restored. No auto-revert.
 */
async function syncProductionUnlock(
  bespokeOrderId: string,
  summary: PaymentSummary,
): Promise<void> {
  const order = await prisma.bespokeOrder.findUnique({
    where: { id: bespokeOrderId },
    select: {
      id: true,
      orderRef: true,
      clientName: true,
      productionUnlockedAt: true,
    },
  });
  if (!order) return;

  const depositOk = summary.depositSatisfied && summary.confirmed.gt(ZERO);

  if (depositOk && !order.productionUnlockedAt) {
    const earliest = await prisma.payment.findFirst({
      where: { bespokeOrderId, status: PaymentStatus.CONFIRMED },
      orderBy: { confirmedAt: "asc" },
      select: { confirmedAt: true, createdAt: true },
    });
    if (!earliest) return;
    const unlockedAt = earliest.confirmedAt ?? earliest.createdAt;
    await prisma.bespokeOrder.update({
      where: { id: bespokeOrderId },
      data: { productionUnlockedAt: unlockedAt },
    });
    void createNotification({
      type: "PRODUCTION_UNLOCKED",
      title: "Production unlocked",
      message: `${order.orderRef} — deposit satisfied for ${order.clientName}. Production may begin.`,
      link: `/admin/bespoke/${order.id}`,
      entityId: order.id,
    }).catch(() => {});
    return;
  }

  if (!depositOk && order.productionUnlockedAt) {
    await prisma.bespokeOrder.update({
      where: { id: bespokeOrderId },
      data: { productionUnlockedAt: null },
    });
    await logActivity({
      action: "PRODUCTION_RELOCK",
      module: "payments",
      description: `${order.orderRef} — production relocked; confirmed receipts no longer cover the deposit.`,
      recordId: order.id,
      recordType: "BespokeOrder",
    });
    void createNotification({
      type: "PRODUCTION_RELOCKED",
      title: "Production relocked",
      message: `${order.orderRef} — deposit is no longer satisfied. Further production stages are blocked until the deposit is restored. Completed stages were not reverted.`,
      link: `/admin/bespoke/${order.id}`,
      entityId: order.id,
    }).catch(() => {});
  }
}

/**
 * Once money is confirmed on a commission she is a client: give her an account
 * and client profile and attach the commission, whichever path the payment took
 * (gateway callback, webhook, invoice bank transfer, admin confirm).
 */
async function ensureCommissionClient(bespokeOrderId: string): Promise<void> {
  const order = await prisma.bespokeOrder.findUnique({
    where: { id: bespokeOrderId },
    select: { id: true, clientProfileId: true, clientName: true, clientEmail: true, clientPhone: true },
  });
  if (!order || order.clientProfileId || !order.clientEmail?.trim()) return;
  const { autoOnboardClient } = await import("@/lib/client-onboarding");
  await autoOnboardClient({
    name: order.clientName,
    email: order.clientEmail,
    phone: order.clientPhone ?? undefined,
    source: "BESPOKE_ORDER",
    sourceId: order.id,
  });
}

/**
 * Only writer allowed to set BespokeOrder.amountPaid / balance (denormalised cache).
 * Also sets / clears productionUnlockedAt when depositSatisfied changes.
 */
export async function recomputeOrderTotals(bespokeOrderId: string): Promise<PaymentSummary> {
  const summary = await getOrderPaymentSummary(bespokeOrderId);
  const totalKobo = roundToKobo(toNumber(summary.total));
  await prisma.bespokeOrder.update({
    where: { id: bespokeOrderId },
    data: {
      totalAmount: totalKobo,
      amountPaid: toNumber(summary.confirmed),
      balance: toNumber(summary.balance),
    },
  });
  await syncProductionUnlock(bespokeOrderId, summary);
  await syncIntakeStageNotes(bespokeOrderId, summary.depositSatisfied).catch(() => undefined);
  if (summary.confirmed.gt(ZERO)) await ensureCommissionClient(bespokeOrderId).catch(() => undefined);
  if (summary.isFullyPaid || toNumber(summary.balance) <= 0.01) {
    const { maybeArchiveBespokeOrder } = await import("@/lib/bespoke-archive");
    await maybeArchiveBespokeOrder(bespokeOrderId).catch(() => undefined);
  }
  return summary;
}

/**
 * Only writer allowed to set Invoice.depositPaid / balanceDue (denormalised cache).
 */
export async function recomputeInvoiceTotals(invoiceId: string): Promise<PaymentSummary> {
  const summary = await getInvoicePaymentSummary(invoiceId);
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    select: { exchangeRate: true },
  });
  const rate = invoice && invoice.exchangeRate > 0 ? invoice.exchangeRate : 1;
  const confirmed = toNumber(summary.confirmed);
  const balanceDue = toNumber(summary.balance);

  let status: InvoiceStatus | undefined;
  if (summary.isFullyPaid) {
    status = InvoiceStatus.PAID;
  } else if (summary.confirmed.gt(ZERO)) {
    status = InvoiceStatus.PARTIALLY_PAID;
  }

  await prisma.invoice.update({
    where: { id: invoiceId },
    data: {
      depositPaid: confirmed / rate,
      balanceDue: balanceDue / rate,
      ...(status
        ? {
            status,
            paidAt: status === InvoiceStatus.PAID ? new Date() : undefined,
          }
        : {}),
    },
  });

  return summary;
}

export type CreatePaymentInput = {
  reference: string;
  amount: number | string | Prisma.Decimal;
  currency?: string;
  method: PaymentMethod;
  status: PaymentStatus;
  purpose: PaymentPurpose;
  receiptUrl?: string | null;
  gatewayPayload?: Prisma.InputJsonValue;
  invoiceId?: string | null;
  bespokeOrderId?: string | null;
  consultationId?: string | null;
  orderId?: string | null;
  clientId: string;
  confirmedById?: string | null;
  confirmedAt?: Date | null;
  rejectedReason?: string | null;
  createdAt?: Date;
};

/**
 * A gateway payload may carry a reusable card authorisation (Paystack
 * authorization.authorization_code). The ledger keeps evidence, not the
 * authority to charge: the code is removed; Paystack's card signature stays.
 */
export function withoutChargeAuthority(payload: Prisma.InputJsonValue | undefined): Prisma.InputJsonValue | undefined {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return payload;
  const strip = (o: Record<string, unknown>) => {
    const { authorization_code: _a, authorizationCode: _b, ...rest } = o;
    void _a;
    void _b;
    return rest;
  };
  const top = strip(payload as Record<string, unknown>);
  const auth = top.authorization;
  if (auth && typeof auth === "object" && !Array.isArray(auth)) top.authorization = strip(auth as Record<string, unknown>);
  return top as Prisma.InputJsonValue;
}

/**
 * Append a Payment row. Never mutates amount on an existing row —
 * pass a new reference for corrections / refunds.
 */
/** Atelier points and the client's tier follow the ledger. Never blocks or fails the payment. */
function notifyLoyalty(paymentId: string): void {
  void import("@/lib/loyalty-tiers")
    .then((m) => m.onLedgerPaymentChanged(paymentId))
    .catch((e) => console.warn("[ledger] loyalty", e));
}

export async function appendPayment(input: CreatePaymentInput): Promise<Payment> {
  const amount = dec(input.amount);
  if (amount.isZero()) {
    throw new Error("Payment amount must be non-zero");
  }

  const payment = await prisma.payment.create({
    data: {
      reference: input.reference,
      amount,
      currency: input.currency ?? "NGN",
      method: input.method,
      status: input.status,
      purpose: input.purpose,
      receiptUrl: input.receiptUrl ?? null,
      gatewayPayload: withoutChargeAuthority(input.gatewayPayload) ?? undefined,
      invoiceId: input.invoiceId ?? null,
      bespokeOrderId: input.bespokeOrderId ?? null,
      consultationId: input.consultationId ?? null,
      orderId: input.orderId ?? null,
      clientId: input.clientId,
      confirmedById: input.confirmedById ?? null,
      confirmedAt: input.confirmedAt ?? (input.status === PaymentStatus.CONFIRMED ? new Date() : null),
      rejectedReason: input.rejectedReason ?? null,
      ...(input.createdAt ? { createdAt: input.createdAt } : {}),
    },
  });

  // Dispatch by FK. recomputeOrderTotals writes BespokeOrder caches;
  // recomputeRtwOrderTotals writes Order caches — different tables, no overlap.
  if (payment.bespokeOrderId) {
    await recomputeOrderTotals(payment.bespokeOrderId);
  }
  if (payment.invoiceId) {
    await recomputeInvoiceTotals(payment.invoiceId);
  }
  if (payment.orderId) {
    // RTW Order row — never BespokeOrder.amountPaid / balance.
    const { recomputeRtwOrderTotals } = await import("@/lib/payments/rtw-totals");
    await recomputeRtwOrderTotals(payment.orderId);
  }

  if (payment.status === PaymentStatus.CONFIRMED) notifyLoyalty(payment.id);

  return payment;
}

/** Confirm a PENDING Payment (status-only update — amount is never changed). */
export async function confirmPayment(params: {
  paymentId: string;
  confirmedById?: string | null;
}): Promise<Payment> {
  const existing = await prisma.payment.findUnique({ where: { id: params.paymentId } });
  if (!existing) throw new Error("Payment not found");
  if (existing.status === PaymentStatus.CONFIRMED) return existing;
  if (existing.status !== PaymentStatus.PENDING) {
    throw new Error(`Cannot confirm payment in status ${existing.status}`);
  }

  const payment = await prisma.payment.update({
    where: { id: params.paymentId },
    data: {
      status: PaymentStatus.CONFIRMED,
      confirmedAt: new Date(),
      confirmedById: params.confirmedById ?? null,
      rejectedReason: null,
    },
  });

  if (payment.bespokeOrderId) await recomputeOrderTotals(payment.bespokeOrderId);
  if (payment.invoiceId) await recomputeInvoiceTotals(payment.invoiceId);
  if (payment.orderId) {
    // RTW Order row — never BespokeOrder.amountPaid / balance.
    const { recomputeRtwOrderTotals } = await import("@/lib/payments/rtw-totals");
    await recomputeRtwOrderTotals(payment.orderId);
  }

  notifyLoyalty(payment.id);

  return payment;
}

/**
 * Reject a PENDING or CONFIRMED Payment (status-only — amount unchanged).
 * CONFIRMED → REJECTED is permitted by the append-only trigger and relocks
 * production via recomputeOrderTotals when the deposit is no longer covered.
 */
export async function rejectPayment(params: {
  paymentId: string;
  reason: string;
  confirmedById?: string | null;
}): Promise<Payment> {
  const existing = await prisma.payment.findUnique({ where: { id: params.paymentId } });
  if (!existing) throw new Error("Payment not found");
  if (existing.status === PaymentStatus.REJECTED) return existing;
  if (existing.status !== PaymentStatus.PENDING && existing.status !== PaymentStatus.CONFIRMED) {
    throw new Error(`Cannot reject payment in status ${existing.status}`);
  }

  const payment = await prisma.payment.update({
    where: { id: params.paymentId },
    data: {
      status: PaymentStatus.REJECTED,
      rejectedReason: params.reason,
      confirmedById: params.confirmedById ?? null,
      confirmedAt: null,
    },
  });

  if (payment.bespokeOrderId) await recomputeOrderTotals(payment.bespokeOrderId);
  if (payment.invoiceId) await recomputeInvoiceTotals(payment.invoiceId);
  if (payment.orderId) {
    // RTW Order row — never BespokeOrder.amountPaid / balance.
    const { recomputeRtwOrderTotals } = await import("@/lib/payments/rtw-totals");
    await recomputeRtwOrderTotals(payment.orderId);
  }

  if (existing.status === PaymentStatus.CONFIRMED) notifyLoyalty(payment.id);

  return payment;
}

export function inferBespokePurpose(params: {
  amount: number;
  balanceBefore: number;
  depositRequired: number;
  confirmedBefore: number;
}): PaymentPurpose {
  if (params.amount >= params.balanceBefore - 0.01) return PaymentPurpose.FULL;
  if (depositIsSatisfied(params.confirmedBefore, params.depositRequired)) {
    return PaymentPurpose.BALANCE;
  }
  if (params.confirmedBefore + params.amount + 0.01 >= params.depositRequired && params.confirmedBefore < params.depositRequired) {
    return PaymentPurpose.DEPOSIT;
  }
  return PaymentPurpose.DEPOSIT;
}

/** Resolve a stable clientId for ledger rows (User.id preferred). */
export async function resolveClientId(params: {
  userId?: string | null;
  email?: string | null;
}): Promise<string> {
  if (params.userId) return params.userId;
  if (params.email) {
    const user = await prisma.user.findUnique({
      where: { email: params.email.toLowerCase() },
      select: { id: true },
    });
    if (user) return user.id;
    return `email:${params.email.toLowerCase()}`;
  }
  return "unknown";
}

/**
 * Read-side counterpart to `resolveClientId`.
 *
 * A payment written while the client was a guest carries `email:<lowercase>`.
 * If that person later registers, their newer payments carry `User.id`. The
 * append-only trigger makes `clientId` immutable, so the old rows keep the
 * placeholder forever — reading by a single identifier would silently hide a
 * client's own payment history from them.
 *
 * Every client-scoped payment query must therefore filter on
 * `clientId: { in: await resolveClientIdentifiers(...) }`.
 */
export async function resolveClientIdentifiers(params: {
  userId?: string | null;
  email?: string | null;
}): Promise<string[]> {
  const ids = new Set<string>();
  if (params.userId) ids.add(params.userId);

  const email = params.email?.toLowerCase().trim();
  if (email) {
    ids.add(`email:${email}`);
    if (!params.userId) {
      const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
      if (user) ids.add(user.id);
    }
  } else if (params.userId) {
    const user = await prisma.user.findUnique({
      where: { id: params.userId },
      select: { email: true },
    });
    if (user?.email) ids.add(`email:${user.email.toLowerCase()}`);
  }

  return Array.from(ids);
}

/** All ledger rows belonging to a client, across guest and registered identities. */
export async function getClientPayments(params: {
  userId?: string | null;
  email?: string | null;
  statuses?: PaymentStatus[];
}) {
  const clientIds = await resolveClientIdentifiers(params);
  if (clientIds.length === 0) return [];
  return prisma.payment.findMany({
    where: {
      clientId: { in: clientIds },
      ...(params.statuses ? { status: { in: params.statuses } } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
}
