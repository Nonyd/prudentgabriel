/**
 * She places an order, then changes her bag or delivery before paying: the first
 * order is closed and gives back its coupon and points, unless money or a receipt is on it.
 *
 *   pnpm test:checkout-replace   (the database part needs ALLOW_FIXTURES=true and a throwaway database)
 */
import "./preload-test-env";
import { readFileSync } from "node:fs";
import { CouponType, OrderStatus, PaymentGateway, PaymentStatus, PointsType, Role } from "@prisma/client";
import { prisma } from "../src/lib/prisma";
import { addCalendarMonths, reservePoints } from "../src/lib/points";
import { reserveCouponUsage, validateCoupon } from "../src/lib/coupon";
import { prepareRtwPaymentAttempt } from "../src/lib/checkout-reservations";
import { retireReplacedOrder } from "../src/lib/checkout-replace";
import { fulfillPaidOrder } from "../src/lib/order-payment";

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(`FAIL: ${message}`);
}
const src = (p: string) => readFileSync(p, "utf8");
const stamp = `cr-${Date.now()}`;

function runPure() {
  const create = src("src/app/api/orders/create/route.ts");
  assert(
    create.indexOf("retireReplacedOrder(") > 0 && create.indexOf("retireReplacedOrder(") < create.indexOf("await validateCoupon("),
    "the old order lets go of its coupon before the new one checks it",
  );
  const page = src("src/components/checkout/CheckoutClient.tsx");
  assert(page.includes("createdOrder?.choices === choices ? createdOrder : null"), "an order is reused only when nothing changed");
  assert(page.includes("orderOutdated ? null : rolla.panel"), "the old account to pay into is not shown for a changed order");
}

async function runDb() {
  const email = `${stamp}@test.test`;
  const user = await prisma.user.create({ data: { email, name: "Replace", role: Role.CUSTOMER, pointsBalance: 5_000 } });
  await prisma.pointsTransaction.create({
    data: { userId: user.id, type: PointsType.ADJUSTED_ADMIN, amount: 5_000, remaining: 5_000, expiresAt: addCalendarMonths(new Date(), 24), balanceAfter: 5_000, description: "seed" },
  });
  const coupon = await prisma.coupon.create({
    data: { code: stamp.toUpperCase(), type: CouponType.PERCENTAGE, value: 10, maxUsesTotal: 1, maxUsesPerUser: 1, isActive: true },
  });
  const points = async () => (await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).pointsBalance;
  let n = 0;
  const make = (data: object = {}) =>
    prisma.order.create({ data: { orderNumber: `${stamp}-${++n}`, userId: user.id, subtotal: 100_000, total: 100_000, balance: 100_000, paymentGateway: PaymentGateway.ROLLAPAY, ...data } });
  const row = (id: string) => prisma.order.findUniqueOrThrow({ where: { id } });
  const answers = (state: string) => async () => ({ state });
  const mustNotAsk = async (): Promise<{ state: string }> => {
    throw new Error("Rolla was asked");
  };

  // 1. Unpaid: closed, coupon and points returned, and safe to repeat.
  const first = await make({ paymentRef: `PA-RTW-${stamp}`, pointsUsed: 2_000, couponId: coupon.id });
  await prisma.$transaction(async (tx) => {
    await reserveCouponUsage(tx, { couponId: coupon.id, userId: user.id, email, orderId: first.id });
    await reservePoints(user.id, 2_000, first.id, tx, 1);
  });
  assert((await points()) === 3_000, "points are held by the first order");
  assert(!(await validateCoupon(coupon.code, 100_000, email, user.id, [])).valid, "the held coupon reads as used");
  const own = await validateCoupon(coupon.code, 200_000, email, user.id, [], first.id);
  assert(own.valid && own.discountNGN === 20_000, "her own hold does not block her, and the discount follows the new bag");
  assert(!(await validateCoupon(coupon.code, 1, "other@test.test", null, [], first.id)).valid, "nobody else can lean on her hold");

  assert((await retireReplacedOrder({ orderId: first.id, userId: "someone-else" }, mustNotAsk)).state === "clear", "a stranger gets no answer");
  assert((await row(first.id)).status === OrderStatus.PENDING, "a stranger cannot close her order");

  const broken = await retireReplacedOrder({ orderId: first.id, userId: user.id }, mustNotAsk);
  assert(broken.state === "unknown" && (await row(first.id)).status === OrderStatus.PENDING, "no answer from Rolla changes nothing");

  for (let i = 0; i < 2; i++) {
    assert((await retireReplacedOrder({ orderId: first.id, userId: user.id }, answers("pending"))).state === "clear", "unpaid order clears");
  }
  assert((await row(first.id)).status === OrderStatus.ABANDONED, "unpaid order is closed");
  assert((await points()) === 5_000, "points come back once");
  assert((await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } })).usedCount === 0, "coupon comes back once");
  assert((await validateCoupon(coupon.code, 100_000, email, user.id, [])).valid, "the new order can use the coupon");

  // 2. A closed order can neither start nor take a payment, and staff hear about late money.
  assert((await prepareRtwPaymentAttempt(first.id)).error, "no payment starts on a closed order");
  assert((await fulfillPaidOrder({ orderId: first.id, paymentRef: `late-${stamp}` })) === false, "late money does not reopen it");
  assert(await prisma.errorLog.findFirst({ where: { errorType: "PAYMENT_FOR_CLOSED_CHECKOUT", message: { contains: first.orderNumber } } }), "late money raises an alert");

  // 3. Money or a receipt already on it: left alone.
  for (const state of ["paid", "review"]) {
    const o = await make({ paymentRef: `PA-RTW-${state}-${stamp}` });
    const out = await retireReplacedOrder({ orderId: o.id, userId: user.id }, answers(state));
    assert(out.state === "paid" && out.orderNumber === o.orderNumber && (await row(o.id)).status === OrderStatus.PENDING, `${state} stands`);
  }
  const paid = await make({ paymentStatus: PaymentStatus.PAID, status: OrderStatus.CONFIRMED });
  assert((await retireReplacedOrder({ orderId: paid.id, userId: user.id }, mustNotAsk)).state === "paid", "a paid order stands");
  const receipt = await make({ paymentGateway: PaymentGateway.BANK_TRANSFER, paymentReceiptUrl: "https://x.test/r.jpg" });
  assert((await retireReplacedOrder({ orderId: receipt.id, userId: user.id }, mustNotAsk)).state === "paid", "an order with a receipt stands");

  // 4. Guests: only the email it was placed with.
  const guest = await make({ userId: null, guestEmail: `g-${email}` });
  await retireReplacedOrder({ orderId: guest.id, userId: null, guestEmail: "wrong@test.test" }, mustNotAsk);
  assert((await row(guest.id)).status === OrderStatus.PENDING, "a wrong email closes nothing");
  await retireReplacedOrder({ orderId: guest.id, userId: null, guestEmail: `G-${email}` }, mustNotAsk);
  assert((await row(guest.id)).status === OrderStatus.ABANDONED, "the right email closes it");
}

async function main() {
  runPure();
  if (process.env.TEST_DB_GUARD === "open") await runDb();
  else console.log("database part skipped: no throwaway database");
  console.log("test-checkout-replace: ok");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
