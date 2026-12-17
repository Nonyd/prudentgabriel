import { OrderStatus, PaymentGateway, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logError } from "@/lib/logger";
import { lockedFxFromOrder } from "@/lib/fx";
import { consultationChargeIn, expectedConsultationBind } from "@/lib/consultation-fees";
import { fulfillPaidConsultationBooking } from "@/lib/consultation-payment";
import { fulfillPaidOrder } from "@/lib/order-payment";
import { markRtwOrderPaymentFailed, prepareRtwPaymentAttempt } from "@/lib/checkout-reservations";
import { notifyPaymentFailed } from "@/lib/notifications";
import { assertPspChargeBinds, expectedAmountInPspUnits, PaymentBindError } from "@/lib/payment-bind";
import { rtwChargeAmountForeign, rtwChargeAmountNGN, rtwHasOutstandingBalance } from "@/lib/payments/rtw-totals";
import { completeBespokePayment } from "@/lib/payments/complete-bespoke";
import {
  readRollapayCharge,
  rollapayPaidMajor,
  verifyTransaction,
  type RollapayCharge,
} from "@/lib/payments/rollapay";

const GATEWAY = PaymentGateway.ROLLAPAY;

export type RollapaySettlement =
  /** On our books, now or already. */
  | { state: "paid"; charge: RollapayCharge }
  /** The client has not finished paying, or her transfer has not landed. */
  | { state: "pending"; charge: RollapayCharge }
  | { state: "failed"; charge: RollapayCharge }
  /** Rolla took the money but we could not apply it. Staff have been alerted. */
  | { state: "review"; charge: RollapayCharge }
  /** Not a charge this site started. */
  | { state: "unmatched"; charge: null };

type PaidCharge = { reference: string; amount: number; currency: string };

/**
 * Ask Rolla what became of a reference and apply it. The return page and the
 * webhook both come here, in either order and any number of times.
 * Throws when Rolla cannot say: the caller must not treat that as a failure.
 */
export async function settleRollapayReference(reference: string): Promise<RollapaySettlement> {
  const tx = await verifyTransaction(reference);
  const charge = readRollapayCharge(tx.reference, tx.metadata) ?? (await chargeFromStoredReference(tx));
  if (!charge) {
    // Money Rolla took that nothing here claims. A payment from another site on the same
    // Rolla account is fine to ignore, but one of ours that lost its details must be seen.
    if (tx.status === "successful" && /^PA-/.test(tx.reference)) {
      await logError({
        severity: "CRITICAL",
        errorType: "ROLLAPAY_PAYMENT_UNMATCHED",
        message: `Rolla Pay took ${tx.currency} ${tx.amount} (${tx.reference}) but no order, consultation or commission holds that reference. Find it in the Rolla dashboard and record it by hand.`,
      });
    }
    return { state: "unmatched", charge: null };
  }

  if (tx.status === "failed") {
    await applyFailure(tx.reference, charge);
    return { state: "failed", charge };
  }
  if (tx.status !== "successful") return { state: "pending", charge };

  const recorded = async () =>
    Boolean(
      await prisma.payment.findFirst({
        where: { reference: tx.reference, status: PaymentStatus.CONFIRMED },
        select: { id: true },
      }),
    );
  if (await recorded()) return { state: "paid", charge };

  const paid: PaidCharge = {
    reference: tx.reference,
    amount: rollapayPaidMajor(tx.amount, charge.amount),
    currency: tx.currency,
  };
  try {
    const applied =
      charge.kind === "order"
        ? await applyOrder(charge, paid)
        : charge.kind === "consultation"
          ? await applyConsultation(charge, paid)
          : await applyBespoke(charge, paid);
    if (applied) return { state: "paid", charge };
  } catch (e) {
    // assertPspChargeBinds has already raised the alert for these.
    if (e instanceof PaymentBindError) return { state: "review", charge };
    // The return page and the webhook can arrive together; the loser hits the unique reference.
    if (await recorded()) return { state: "paid", charge };
    throw e;
  }
  if (await recorded()) return { state: "paid", charge };

  await logError({
    severity: "CRITICAL",
    errorType: "ROLLAPAY_PAYMENT_NOT_APPLIED",
    message: `Rolla Pay took ${paid.currency} ${paid.amount} (${paid.reference}) for ${charge.kind} ${charge.entityId}, but it could not be applied. The ${charge.kind} may be cancelled or already paid. Record it by hand or refund it in the Rolla dashboard.`,
    orderId: charge.entityId,
  });
  return { state: "review", charge };
}

/**
 * The popup carries our signed metadata through Rolla, but should a payment come
 * back without it, the order whose current reference this is still owns it. The
 * amount is worked out again here, never taken from Rolla.
 */
async function chargeFromStoredReference(tx: { reference: string; currency: string }): Promise<RollapayCharge | null> {
  const currency = tx.currency.toUpperCase();
  if (currency !== "NGN" && currency !== "USD") return null;

  const order = await prisma.order.findFirst({ where: { paymentRef: tx.reference, paymentGateway: GATEWAY } });
  if (order) {
    const amountNGN = rtwChargeAmountNGN(order);
    return {
      kind: "order",
      entityId: order.id,
      amount: currency === "USD" ? rtwChargeAmountForeign(order, "USD", lockedFxFromOrder(order)) : amountNGN,
      currency,
      amountNGN,
    };
  }

  const booking = await prisma.consultationBooking.findFirst({ where: { paymentRef: tx.reference } });
  if (booking) {
    const charge = await consultationChargeIn(booking, currency);
    if (!charge) return null;
    return { kind: "consultation", entityId: booking.id, amount: charge.major, currency, amountNGN: booking.feeNGN };
  }
  return null;
}

async function applyOrder(charge: RollapayCharge, paid: PaidCharge): Promise<boolean> {
  let order = await prisma.order.findUnique({ where: { id: charge.entityId } });
  if (!order || order.status === OrderStatus.ABANDONED || order.status === OrderStatus.CANCELLED) return false;

  // An earlier attempt failed and released her points and coupon: hold them again before settling.
  if (order.paymentStatus === PaymentStatus.FAILED) {
    const prep = await prepareRtwPaymentAttempt(order.id);
    if (prep.error) return false;
    order = await prisma.order.findUnique({ where: { id: charge.entityId } });
    if (!order) return false;
  }
  // Paid twice, from two open checkouts: never swallow the second one.
  if (order.paymentStatus === PaymentStatus.PAID && !rtwHasOutstandingBalance(order)) return false;

  const major =
    charge.currency === "USD" || charge.currency === "GBP"
      ? rtwChargeAmountForeign(order, charge.currency, lockedFxFromOrder(order))
      : rtwChargeAmountNGN(order);
  assertPspChargeBinds(
    {
      id: order.id,
      storedReference: order.paymentRef,
      expectedAmount: expectedAmountInPspUnits(GATEWAY, major),
      expectedCurrency: charge.currency,
    },
    { gateway: GATEWAY, ...paid, metadataEntityId: charge.entityId },
  );
  return fulfillPaidOrder({ orderId: order.id, paymentRef: paid.reference, gateway: GATEWAY });
}

async function applyConsultation(charge: RollapayCharge, paid: PaidCharge): Promise<boolean> {
  const booking = await prisma.consultationBooking.findUnique({ where: { id: charge.entityId } });
  if (!booking) return false;
  if (booking.paymentStatus === PaymentStatus.PAID) return booking.paymentRef === paid.reference;

  const expected = await expectedConsultationBind(GATEWAY, booking, charge.currency);
  assertPspChargeBinds(
    {
      id: booking.id,
      storedReference: booking.paymentRef,
      expectedAmount: expected.amount,
      expectedCurrency: expected.currency,
    },
    { gateway: GATEWAY, ...paid, metadataEntityId: charge.entityId },
  );
  // An earlier attempt on this booking failed; this one went through.
  await prisma.consultationBooking.updateMany({
    where: { id: booking.id, paymentStatus: PaymentStatus.FAILED },
    data: { paymentStatus: PaymentStatus.PENDING },
  });
  if (await fulfillPaidConsultationBooking({ bookingId: booking.id, paymentRef: paid.reference, gateway: GATEWAY })) {
    return true;
  }
  const now = await prisma.consultationBooking.findUnique({
    where: { id: booking.id },
    select: { paymentStatus: true, paymentRef: true },
  });
  return now?.paymentStatus === PaymentStatus.PAID && now.paymentRef === paid.reference;
}

async function applyBespoke(charge: RollapayCharge, paid: PaidCharge): Promise<boolean> {
  // Part payments are allowed, so the charge must cover what it was started for, not the whole balance.
  assertPspChargeBinds(
    {
      id: charge.entityId,
      storedReference: null,
      expectedAmount: expectedAmountInPspUnits(GATEWAY, charge.amount),
      expectedCurrency: charge.currency,
    },
    { gateway: GATEWAY, ...paid, metadataEntityId: charge.entityId },
  );
  return completeBespokePayment({
    orderId: charge.entityId,
    paymentRef: paid.reference,
    amountNGN: charge.amountNGN,
    gateway: GATEWAY,
  });
}

/** Only the attempt currently on the order can fail it; an abandoned earlier checkout expiring must not. */
async function applyFailure(reference: string, charge: RollapayCharge): Promise<void> {
  if (charge.kind === "order") {
    const order = await prisma.order.findUnique({
      where: { id: charge.entityId },
      select: { id: true, orderNumber: true, paymentRef: true, paymentStatus: true },
    });
    if (order?.paymentRef !== reference || order.paymentStatus !== PaymentStatus.PENDING) return;
    if (await markRtwOrderPaymentFailed(order.id)) {
      void notifyPaymentFailed({ id: order.id, orderNumber: order.orderNumber });
    }
  } else if (charge.kind === "consultation") {
    await prisma.consultationBooking.updateMany({
      where: { id: charge.entityId, paymentRef: reference, paymentStatus: PaymentStatus.PENDING },
      data: { paymentStatus: PaymentStatus.FAILED },
    });
  }
}
