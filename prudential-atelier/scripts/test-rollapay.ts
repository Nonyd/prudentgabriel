/**
 * Rolla Pay: signed charges, amount units, webhook checks, settlement and the
 * return page, against a fake Rolla API and an in-memory database.
 *
 *   pnpm test:rollapay
 */
import "./preload-test-env";
import crypto from "node:crypto";

// CI sets this, and it makes every setting read as empty. The database here is in memory.
delete process.env.SKIP_DB_BUILD;
process.env.AUTH_SECRET = "test-auth-secret-for-rollapay";
process.env.NEXT_PUBLIC_APP_URL = "https://shop.test";
process.env.NEXTAUTH_URL = "https://shop.test";

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(`FAIL: ${message}`);
}

type Row = Record<string, any>;
const WEBHOOK_KEY = "rolla-signing-key";
const settings: Row = { rollapay_secret_key: "sk_test_abc123", rollapay_webhook_secret: WEBHOOK_KEY };
const tables: Record<string, Row[]> = {};
const rows = (model: string) => (tables[model] ??= []);

function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([k, v]) => {
    if (v && typeof v === "object" && "in" in v) return v.in.includes(row[k]);
    // Compound unique keys, e.g. currency_businessLine: { currency, businessLine }.
    if (v && typeof v === "object" && k.includes("_")) return Object.entries(v).every(([kk, vv]) => row[kk] === vv);
    return row[k] === v;
  });
}
function model(name: string): Row {
  const find = async ({ where }: Row = {}) => {
    const r = rows(name).find((x) => matches(x, where));
    return r ? { ...r } : null;
  };
  return {
    findUnique: find,
    findFirst: find,
    findMany: async ({ where }: Row = {}) => rows(name).filter((x) => matches(x, where)),
    create: async ({ data }: Row) => {
      if (data.reference && rows(name).some((x) => x.reference === data.reference)) throw new Error("P2002");
      const r = { id: `${name}-${rows(name).length + 1}`, ...data };
      rows(name).push(r);
      return r;
    },
    update: async ({ where, data }: Row) => Object.assign(rows(name).find((x) => matches(x, where)) ?? {}, data),
    updateMany: async ({ where, data }: Row) => {
      const hit = rows(name).filter((x) => matches(x, where));
      hit.forEach((x) => Object.assign(x, data));
      return { count: hit.length };
    },
    upsert: async ({ create }: Row) => create,
    deleteMany: async () => ({ count: 0 }),
    count: async () => 0,
    aggregate: async ({ where }: Row) => ({
      _sum: { amount: rows(name).filter((x) => matches(x, where)).reduce((s, x) => s + Number(x.amount), 0) },
    }),
  };
}
const db: any = new Proxy(
  {},
  {
    get(_t, key: string) {
      if (key === "then") return undefined;
      if (key === "$transaction") return async (w: any) => (typeof w === "function" ? w(db) : Promise.all(w));
      if (key === "siteSetting") {
        return {
          ...model(key),
          findUnique: async ({ where }: Row) =>
            settings[where.key] ? { value: settings[where.key], type: "TEXT" } : null,
        };
      }
      return model(key);
    },
  },
);
(globalThis as any).prisma = db;

/** What the fake Rolla says about each reference. */
const rolla: Record<string, Row> = {};
let rollaDown = false;
let lastCheckout: Row | null = null;
let lastInitiate: Row | null = null;
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  const u = String(url);
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  if (u.startsWith("https://payment.rollapay.com/api/checkout/merchant/")) {
    const pk = decodeURIComponent(u.split("/merchant/")[1] ?? "");
    if (pk === "pk_test_down") return reply(502, "bad gateway");
    return pk === "pk_test_ours"
      ? reply(200, { success: true, data: { merchant: { name: "Prudential Atelier" }, checkout: {} } })
      : reply(404, { success: false, status: 404, code: "NOT_FOUND", message: "Merchant not found" });
  }
  if (!u.startsWith("https://api.rollapay.com")) return reply(200, {});
  assert(new Headers(init?.headers).get("authorization") === "Bearer sk_test_abc123", "secret key is sent");
  if (rollaDown) return reply(500, { success: false, message: "down" });
  if (u.endsWith("/transaction/checkout")) {
    lastCheckout = JSON.parse(String(init?.body));
    const ref = lastCheckout!.reference;
    return reply(200, { success: true, data: { reference: ref, checkout_url: `https://pay.rollapay.com/checkout/${ref}` } });
  }
  if (u.endsWith("/transaction/initiate")) {
    lastInitiate = JSON.parse(String(init?.body));
    const ref = lastInitiate!.reference;
    if (lastInitiate!.currency !== "NGN") {
      return reply(400, { success: false, message: "channel: bank_transfer is only supported for NGN currency" });
    }
    return reply(200, {
      success: true,
      data: {
        reference: ref, status: "pending", account_number: "9002389673", bank_name: "NET Microfinance Bank",
        account_name: "Rolla Pay", account_type: "dynamic", amount: lastInitiate!.amount, expires_at: "2026-12-17T12:30:00.000Z",
      },
    });
  }
  const tx = rolla[decodeURIComponent(u.split("/verify/")[1] ?? "")];
  return tx
    ? reply(200, { success: true, data: tx })
    : reply(404, { success: false, code: "TRANSACTION_NOT_FOUND", message: "Transaction not found" });
}) as typeof fetch;

async function main() {
  const { prisma } = await import("../src/lib/prisma");
  assert((prisma as unknown) === db, "the in-memory database is in use");
  const { NextRequest } = await import("next/server");
  const lib = await import("../src/lib/payments/rollapay");
  const { settleRollapayReference: settle } = await import("../src/lib/payments/rollapay-settle");
  const { getSupportedGateways } = await import("../src/lib/payments/config");
  const { clearSettingCacheKey } = await import("../src/lib/settings");
  const webhook = await import("../src/app/api/payment/rollapay/webhook/route");
  const back = await import("../src/app/api/payment/rollapay/return/[kind]/[id]/route");

  const order = (id: string, over: Row = {}): Row => {
    const o = {
      id, orderNumber: `PA-${id}`, total: 50_000, subtotal: 50_000, discount: 0, shippingAmount: 0, balance: 50_000,
      amountPaid: 0, currency: "NGN", status: "PENDING", paymentStatus: "PENDING", paymentRef: null, userId: null,
      guestEmail: "guest@example.com", guestName: "Guest", pointsUsed: 0, pointsDiscountNGN: 0, items: [], user: null,
      createdAt: new Date(), ...over,
    };
    rows("order").push(o);
    return o;
  };
  const charge = (id: string, over: Row = {}) =>
    ({ kind: "order", entityId: id, amount: 50_000, currency: "NGN", amountNGN: 50_000, ...over }) as any;
  const pay = (ref: string, c: any, over: Row = {}) => {
    rolla[ref] = { reference: ref, status: "successful", amount: c.amount, currency: c.currency, metadata: lib.signRollapayCharge(ref, c), ...over };
  };
  const payments = (ref: string) => rows("payment").filter((p) => p.reference === ref).length;

  // Signed metadata
  const meta = lib.signRollapayCharge("R1", charge("o1"));
  assert(lib.readRollapayCharge("R1", meta)?.entityId === "o1", "our own charge reads back");
  assert(lib.readRollapayCharge("R2", meta) === null, "a signature cannot move to another reference");
  assert(lib.readRollapayCharge("R1", { ...meta, entityId: "o2" }) === null, "a signature cannot move to another order");
  assert(lib.readRollapayCharge("R1", { ...meta, amount: "1.00" }) === null, "the amount is signed");
  assert(lib.readRollapayCharge("R1", { orderId: "o1" }) === null, "unsigned metadata is nothing");

  // Naira or kobo
  assert(lib.rollapayPaidMajor(50_000, 50_000) === 50_000, "major units");
  assert(lib.rollapayPaidMajor(5_000_000, 50_000) === 50_000, "kobo");
  assert(lib.rollapayPaidMajor(4_950_000, 50_000) === 49_500, "a short payment in kobo stays short");

  // Offered only with both keys; dollars only when switched on; never pounds
  assert((await getSupportedGateways("NGN")).includes("ROLLAPAY"), "offered for naira");
  assert(!(await getSupportedGateways("USD")).includes("ROLLAPAY"), "dollars are off by default");
  assert(!(await getSupportedGateways("GBP")).includes("ROLLAPAY"), "no pounds");
  settings.rollapay_usd_enabled = "true";
  clearSettingCacheKey("rollapay_usd_enabled");
  assert((await getSupportedGateways("USD", "ATELIER")).includes("ROLLAPAY"), "dollars once switched on");
  settings.rollapay_webhook_secret = "";
  clearSettingCacheKey("rollapay_webhook_secret");
  assert(!(await getSupportedGateways("NGN")).includes("ROLLAPAY"), "not offered without the webhook key");
  settings.rollapay_webhook_secret = WEBHOOK_KEY;

  // Checkout request
  const init = await lib.initializeTransaction({
    reference: "RC", charge: charge("o1"), customer: { email: "a@b.co", name: "Ada <b>" }, description: "x",
  });
  assert(init.checkoutUrl.endsWith("/checkout/RC"), "checkout url");
  assert(lastCheckout!.amount === 50_000 && lastCheckout!.currency === "NGN", "amount goes out in naira");
  assert(!/[<>]/.test(lastCheckout!.customer.name), "Rolla refuses < and > in names");
  assert(lastCheckout!.callbackUrl === "https://shop.test/api/payment/rollapay/return/order/o1", "callback has no query of its own");

  // A one-off account for a transfer on our own page
  const acct = await lib.initiateBankTransfer({
    reference: "RT1", charge: charge("o1"), customer: { email: "a@b.co", name: "Ada" }, description: "x",
  });
  assert(acct.accountNumber === "9002389673" && acct.bankName && acct.amount === 50_000, "account to show");
  assert(lastInitiate!.channel === "bank_transfer" && lastInitiate!.currency === "NGN", "a naira bank transfer");
  assert(lib.readRollapayCharge("RT1", lastInitiate!.metadata)?.entityId === "o1", "it carries our signed charge");
  assert(lastInitiate!.callbackUrl === "https://shop.test/api/payment/rollapay/return/order/o1", "and the return page");
  let refused = false;
  await lib
    .initiateBankTransfer({ reference: "RT2", charge: charge("o1", { currency: "USD", amount: 40 }), customer: { email: "a@b.co", name: "A" }, description: "x" })
    .catch(() => (refused = true));
  assert(refused, "no bank transfer in dollars");

  // What the card window is opened with
  const pop = lib.popupTransaction({
    reference: "RP1", charge: charge("o1"), customer: { email: "a@b.co", name: "Ada <b> Obi", phone: "080" }, description: "x",
    publicKey: "pk_test_1",
  });
  assert(pop.key === "pk_test_1" && pop.ref === "RP1" && pop.amount === 50_000 && pop.currency === "NGN", "popup basics");
  assert(pop.firstName === "Ada" && !/[<>]/.test(pop.lastName), "names, cleaned");
  assert(lib.readRollapayCharge("RP1", pop.metadata)?.amount === 50_000, "the popup carries our signed charge");
  assert(!JSON.stringify(pop).includes("sk_test"), "never the secret key");
  assert((await lib.rollapayPublicKeyKnown("pk_test_ours")) === true, "Rolla knows our public key");
  assert((await lib.rollapayPublicKeyKnown("pk_test_stranger")) === false, "\"Merchant not found\" means a bad key");
  assert((await lib.rollapayPublicKeyKnown("pk_test_down")) === null, "Rolla unreachable: not a verdict on the key");

  // The receipt-upload transfer goes where Rolla covers the shop
  rows("bankAccount").push(
    ...["NGN", "USD", "GBP"].flatMap((currency) =>
      ["RTW", "ATELIER"].map((businessLine) => ({
        id: `${currency}-${businessLine}`, currency, businessLine, isActive: true,
        bankName: "Bank", accountName: "Prudential Atelier", accountNumber: "2034567891",
      })),
    ),
  );
  assert(!(await getSupportedGateways("NGN", "RTW")).includes("BANK_TRANSFER"), "naira shop: Rolla replaces receipts");
  assert((await getSupportedGateways("USD", "RTW")).includes("BANK_TRANSFER"), "dollar shop keeps receipts until Rolla's card window works");
  assert((await getSupportedGateways("GBP", "RTW")).includes("BANK_TRANSFER"), "pounds keep it: Rolla has none");
  assert((await getSupportedGateways("NGN", "ATELIER")).includes("BANK_TRANSFER"), "atelier payments are not changed yet");
  settings.rollapay_enabled = "false";
  clearSettingCacheKey("rollapay_enabled");
  assert((await getSupportedGateways("NGN", "RTW")).includes("BANK_TRANSFER"), "Rolla off: receipts come back");
  settings.rollapay_enabled = "true";
  clearSettingCacheKey("rollapay_enabled");

  // Public key reaches the page only when it is a real public key
  const { getPublicPaymentConfig } = await import("../src/lib/payments/config");
  assert((await getPublicPaymentConfig("RTW")).publicKeys.rollapay === "", "no key, no popup");
  settings.rollapay_public_key = "sk_test_wrong_field";
  clearSettingCacheKey("rollapay_public_key");
  assert((await getPublicPaymentConfig("RTW")).publicKeys.rollapay === "", "a secret key pasted in the wrong box is never sent out");
  settings.rollapay_public_key = "pk_test_stranger";
  clearSettingCacheKey("rollapay_public_key");
  assert((await getPublicPaymentConfig("RTW")).publicKeys.rollapay === "", "a key Rolla does not know: no card window");
  assert(!(await getSupportedGateways("USD", "RTW")).includes("ROLLAPAY"), "and no Rolla in dollars, which is card only");
  settings.rollapay_public_key = "pk_test_ours";
  clearSettingCacheKey("rollapay_public_key");
  assert((await getPublicPaymentConfig("RTW")).publicKeys.rollapay === "pk_test_ours", "public key for the popup");
  assert((await getSupportedGateways("USD", "RTW")).includes("ROLLAPAY"), "dollars by card once the key is known");
  assert(!(await getSupportedGateways("USD", "RTW")).includes("BANK_TRANSFER"), "and then receipts leave the dollar shop");

  // Settling an order, in either unit, once
  order("o1");
  pay("R1", charge("o1"));
  assert((await settle("R1")).state === "paid", "order paid");
  assert(rows("order")[0]!.paymentStatus === "PAID" && payments("R1") === 1, "order on the books");
  assert(rows("payment")[0]!.method === "ROLLAPAY", "ledger method");
  assert((await settle("R1")).state === "paid" && payments("R1") === 1, "settling again records nothing new");

  order("o2");
  pay("R2", charge("o2"), { amount: 5_000_000 });
  assert((await settle("R2")).state === "paid", "kobo figure settles too");

  // Underpaid, wrong currency, forged
  const o3 = order("o3");
  pay("R3", charge("o3"), { amount: 500 });
  assert((await settle("R3")).state === "review" && o3.paymentStatus === "PENDING", "underpayment refused");
  pay("R3b", charge("o3"), { currency: "USD" });
  assert((await settle("R3b")).state === "review" && o3.paymentStatus === "PENDING", "wrong currency refused");
  rolla.R3c = { reference: "R3c", status: "successful", amount: 50_000, currency: "NGN", metadata: { kind: "order", entityId: "o3", amount: "50000.00", currency: "NGN", amountNGN: "50000.00", sig: "forged" } };
  assert((await settle("R3c")).state === "unmatched" && o3.paymentStatus === "PENDING", "forged metadata refused");
  pay("R3d", charge("o3", { amount: 100, amountNGN: 100 }));
  assert((await settle("R3d")).state === "review" && o3.paymentStatus === "PENDING", "an old, smaller charge does not settle the order");

  // Retries: an earlier checkout still pays, and its expiry does not fail the current one
  const o4 = order("o4", { paymentRef: "R4-second" });
  pay("R4-first", charge("o4"), { status: "failed" });
  assert((await settle("R4-first")).state === "failed" && o4.paymentStatus === "PENDING", "a stale checkout cannot fail the order");
  pay("R4-second", charge("o4"), { status: "failed" });
  await settle("R4-second");
  assert((o4.paymentStatus as string) === "FAILED", "the current one can");
  pay("R4-third", charge("o4"));
  assert((await settle("R4-third")).state === "paid" && (o4.paymentStatus as string) === "PAID", "money after a failure is applied");
  pay("R4-fourth", charge("o4"));
  assert((await settle("R4-fourth")).state === "review", "a second payment is flagged, not swallowed");
  assert(rows("errorLog").some((e) => e.errorType === "ROLLAPAY_PAYMENT_NOT_APPLIED"), "staff are alerted");

  const o5 = order("o5", { status: "ABANDONED", paymentStatus: "FAILED" });
  pay("R5", charge("o5"));
  assert((await settle("R5")).state === "review" && o5.paymentStatus === "FAILED", "money for an abandoned order is flagged");

  // A popup payment that came back without our metadata: the order holding the reference owns it
  const o8 = order("o8", { paymentRef: "RP8", paymentGateway: "ROLLAPAY" });
  rolla.RP8 = { reference: "RP8", status: "successful", amount: 50_000, currency: "NGN", metadata: null };
  assert((await settle("RP8")).state === "paid" && (o8.paymentStatus as string) === "PAID", "matched by the stored reference");
  rolla.RP9 = { reference: "RP9", status: "successful", amount: 50_000, currency: "NGN", metadata: {} };
  assert((await settle("RP9")).state === "unmatched", "no order holds it: not ours");
  const o10 = order("o10", { paymentRef: "RP10", paymentGateway: "ROLLAPAY" });
  rolla.RP10 = { reference: "RP10", status: "successful", amount: 500, currency: "NGN", metadata: null };
  assert((await settle("RP10")).state === "review" && o10.paymentStatus === "PENDING", "still refuses an underpayment");

  // Who may ask about a shop order
  const { rtwOrderBelongsTo } = await import("../src/lib/payments/rollapay-rtw");
  assert(rtwOrderBelongsTo({ userId: null, guestEmail: "G@x.co" }, null, "g@x.co") === true, "guest, by email");
  assert(rtwOrderBelongsTo({ userId: null, guestEmail: "g@x.co" }, null, "h@x.co") !== true, "another email");
  assert(rtwOrderBelongsTo({ userId: null, guestEmail: "g@x.co" }, null, undefined) !== true, "no email");
  assert(rtwOrderBelongsTo({ userId: "u1", guestEmail: null }, "u1", undefined) === true, "her account");
  assert(rtwOrderBelongsTo({ userId: "u1", guestEmail: null }, "u2", undefined) !== true, "someone else's account");

  // Webhook
  const hook = (event: string, reference: string, over: { key?: string; at?: number } = {}) => {
    const body = JSON.stringify({ event, timestamp: new Date(over.at ?? Date.now()).toISOString(), data: { reference } });
    const sig = crypto.createHmac("sha256", over.key ?? WEBHOOK_KEY).update(body).digest("hex");
    return webhook.POST(new NextRequest("https://shop.test/w", { method: "POST", body, headers: { "x-rollapay-signature": sig } }));
  };
  const o6 = order("o6");
  pay("R6", charge("o6"));
  assert((await hook("payment.success", "R6", { key: "wrong" })).status === 401, "bad signature");
  assert((await hook("payment.success", "R6", { at: Date.now() - 6 * 60_000 })).status === 400, "replay");
  assert(o6.paymentStatus === "PENDING", "neither touched the order");
  rolla.R6!.status = "processing";
  assert((await hook("payment.success", "R6")).status === 503, "not final yet: ask Rolla to retry");
  rolla.R6!.status = "successful";
  assert((await hook("payment.success", "R6")).status === 200 && (o6.paymentStatus as string) === "PAID", "webhook settles");
  assert((await hook("payment.success", "NOT-OURS")).status === 200, "someone else's payment is acknowledged");

  // Return page
  const visit = async (path: string, kind: string, id: string) => {
    const res = await back.GET(new NextRequest(`https://shop.test${path}`), { params: Promise.resolve({ kind, id }) });
    return res.headers.get("location") ?? "";
  };
  order("o7");
  pay("R7", charge("o7"), { status: "pending" });
  assert((await visit("/r?reference=R7&status=successful", "order", "o7")).includes("/payment/pending?via=online"), "a slow transfer is not a failure");
  assert((await visit("/r?reference=R7&status=failed", "order", "o7")).includes("error=payment-failed"), "she gave up");
  rolla.R7!.status = "successful";
  assert((await visit("/r?reference=R7", "order", "o7")).includes("/checkout/success?order=PA-o7"), "paid");
  rollaDown = true;
  assert((await visit("/r?reference=R7", "order", "o7")).includes("/payment/pending"), "Rolla down is not a failure");
  rollaDown = false;
  const probe = await visit("/r?reference=NOPE", "order", "o7");
  assert(!probe.includes("guest"), "a made-up reference reveals no email");

  // Consultation
  const b1: Row = { id: "b1", bookingNumber: "CB-1", feeNGN: 200_000, currency: "NGN", paymentStatus: "PENDING", paymentRef: "B1", clientEmail: "c@example.com", clientName: "C", clientPhone: "080", userId: "u1", offeringType: "PHYSICAL_PRUDENT_TEAM" };
  rows("consultationBooking").push(b1);
  pay("B1", { kind: "consultation", entityId: "b1", amount: 200_000, currency: "NGN", amountNGN: 200_000 });
  assert((await settle("B1")).state === "paid" && b1.paymentStatus === "PAID" && b1.paymentGateway === "ROLLAPAY", "consultation paid");
  assert((await settle("B1")).state === "paid", "and settles once");

  console.log("Rolla Pay: all checks passed");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
