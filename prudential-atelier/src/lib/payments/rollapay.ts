import crypto from "crypto";
import { getRollapaySecret, getRollapayWebhookSecret } from "@/lib/payments/config";
import { timingSafeEqualString } from "@/lib/crypto-compare";
import { parseJsonResponse } from "@/lib/http/read-json";
import { getPublicAppUrl } from "@/lib/app-url";
import { logError } from "@/lib/logger";

export const ROLLAPAY_API = "https://api.rollapay.com";

/** Rolla re-signs every retry with a fresh timestamp, so anything older is a replay. */
const WEBHOOK_MAX_AGE_MS = 5 * 60 * 1000;

export type RollapayKind = "order" | "consultation" | "bespoke";

/** What we asked Rolla to charge, and for what. Amounts are major units. */
export type RollapayCharge = {
  kind: RollapayKind;
  entityId: string;
  amount: number;
  currency: string;
  /** The naira this charge settles on our books (differs from `amount` for a dollar charge). */
  amountNGN: number;
};

function signingSecret(): string {
  return process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "";
}

function chargeSignature(reference: string, c: Record<string, string>): string {
  return crypto
    .createHmac("sha256", signingSecret())
    .update(["rollapay", reference, c.kind, c.entityId, c.amount, c.currency, c.amountNGN].join(":"))
    .digest("base64url");
}

/**
 * The charge travels in Rolla's metadata, signed by us. Anyone holding the
 * public key can open a Rolla checkout with metadata of their choosing, so
 * metadata alone proves nothing; the signature ties it to this reference.
 * It also keeps an earlier checkout payable after a retry replaced the stored
 * reference (a Rolla reference can be used only once).
 */
export function signRollapayCharge(reference: string, charge: RollapayCharge): Record<string, string> {
  if (!signingSecret()) throw new Error("AUTH_SECRET is not configured");
  const fields = {
    kind: charge.kind,
    entityId: charge.entityId,
    amount: charge.amount.toFixed(2),
    currency: charge.currency.toUpperCase(),
    amountNGN: charge.amountNGN.toFixed(2),
  };
  return { ...fields, sig: chargeSignature(reference, fields) };
}

export function readRollapayCharge(reference: string, metadata: unknown): RollapayCharge | null {
  if (!signingSecret() || !metadata || typeof metadata !== "object") return null;
  const m = metadata as Record<string, unknown>;
  const text = (k: string) => (typeof m[k] === "string" ? (m[k] as string) : "");
  const fields = {
    kind: text("kind"),
    entityId: text("entityId"),
    amount: text("amount"),
    currency: text("currency"),
    amountNGN: text("amountNGN"),
  };
  if (!timingSafeEqualString(chargeSignature(reference, fields), text("sig"))) return null;
  return {
    kind: fields.kind as RollapayKind,
    entityId: fields.entityId,
    amount: Number(fields.amount),
    currency: fields.currency,
    amountNGN: Number(fields.amountNGN),
  };
}

/**
 * Rolla's docs contradict themselves on the verify amount: the field is
 * described as the smallest unit (kobo), while the examples and the webhook
 * show major units. We know what we asked for, and a short payment never
 * succeeds, so the size of the figure says which it is. Anything in between
 * reads as kobo and then fails the bind as an underpayment.
 */
export function rollapayPaidMajor(reported: number, charged: number): number {
  return reported >= charged * 50 ? reported / 100 : reported;
}

/** Errors a client can act on. The rest (bad key, IP not allowed) are ours to fix. */
const CLIENT_ERROR_CODES = new Set([
  "CURRENCY_NOT_SUPPORTED",
  "CHANNEL_NOT_ENABLED",
  "AMOUNT_BELOW_MINIMUM",
  "AMOUNT_EXCEEDS_LIMIT",
  "PAYMENT_METHOD_UNAVAILABLE",
]);

type RollapayCustomer = { email: string; name: string; phone?: string | null };

function customerBody(c: RollapayCustomer) {
  return {
    email: c.email,
    name: c.name.replace(/[<>]/g, "").trim() || "Client",
    ...(c.phone?.trim() ? { phone: c.phone.trim() } : {}),
  };
}

/** Where Rolla sends the client back. No query string of our own: Rolla adds ?reference=…&status=…. */
function returnUrl(charge: RollapayCharge): string {
  return `${getPublicAppUrl()}/api/payment/rollapay/return/${charge.kind}/${encodeURIComponent(charge.entityId)}`;
}

async function postToRolla<T>(
  path: string,
  body: Record<string, unknown>,
  charge: RollapayCharge,
  isOk: (data: T | undefined) => boolean,
): Promise<T> {
  const secret = await getRollapaySecret();
  if (!secret) throw new Error("Rolla Pay secret key is not configured");

  let res: Response;
  try {
    res = await fetch(`${ROLLAPAY_API}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch (e) {
    if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
      throw new Error("Rolla Pay did not respond. Try again or choose another payment method.");
    }
    throw e;
  }

  const json = await parseJsonResponse<{ success?: boolean; code?: string; message?: string; data?: T }>(
    res,
    "Rolla Pay",
  );
  if (!res.ok || !json.success || !isOk(json.data)) {
    const detail = json.message ?? `HTTP ${res.status}`;
    if (json.code && CLIENT_ERROR_CODES.has(json.code)) throw new Error(detail);
    await logError({
      severity: "WARNING",
      errorType: "ROLLAPAY_INIT",
      message: `${path} ${res.status} ${json.code ?? ""} ${detail}`.trim(),
      orderId: charge.entityId,
    });
    throw new Error("Rolla Pay could not start this payment. Please choose another payment method.");
  }
  return json.data as T;
}

type StartParams = {
  reference: string;
  charge: RollapayCharge;
  customer: RollapayCustomer;
  description: string;
};

/** Rolla's hosted page: the client leaves the site and comes back through returnUrl. */
export async function initializeTransaction(
  params: StartParams,
): Promise<{ checkoutUrl: string; reference: string }> {
  const { charge } = params;
  const data = await postToRolla<{ reference?: string; checkout_url?: string }>(
    "/transaction/checkout",
    {
      amount: Math.round(charge.amount * 100) / 100,
      currency: charge.currency,
      customer: customerBody(params.customer),
      reference: params.reference,
      callbackUrl: returnUrl(charge),
      description: params.description.slice(0, 500),
      metadata: signRollapayCharge(params.reference, charge),
    },
    charge,
    (d) => Boolean(d?.checkout_url),
  );
  return { checkoutUrl: data.checkout_url!, reference: data.reference ?? params.reference };
}

export type RollapayTransferAccount = {
  reference: string;
  accountNumber: string;
  bankName: string;
  accountName: string;
  /** The exact naira to send. */
  amount: number;
  expiresAt: string | null;
};

/**
 * A one-off account number for this payment, shown on our own page. It
 * expires (30 minutes by default); the payment then fails and a new one is
 * needed. Naira only.
 */
export async function initiateBankTransfer(params: StartParams): Promise<RollapayTransferAccount> {
  const { charge } = params;
  if (charge.currency !== "NGN") throw new Error("Bank transfer is only available in naira");
  const data = await postToRolla<{
    reference?: string;
    account_number?: string;
    bank_name?: string;
    account_name?: string;
    amount?: number | string;
    expires_at?: string;
  }>(
    "/transaction/initiate",
    {
      reference: params.reference,
      amount: Math.round(charge.amount * 100) / 100,
      currency: "NGN",
      channel: "bank_transfer",
      customer: customerBody(params.customer),
      callbackUrl: returnUrl(charge),
      description: params.description.slice(0, 500),
      metadata: signRollapayCharge(params.reference, charge),
    },
    charge,
    (d) => Boolean(d?.account_number && d.bank_name),
  );
  const amount = Number(data.amount);
  return {
    reference: data.reference ?? params.reference,
    accountNumber: data.account_number!,
    bankName: data.bank_name!,
    accountName: data.account_name ?? "",
    // The amount to show is the amount we asked for, whatever unit Rolla echoes it in.
    amount: Number.isFinite(amount) && amount > 0 ? rollapayPaidMajor(amount, charge.amount) : charge.amount,
    expiresAt: data.expires_at ?? null,
  };
}

/**
 * What the browser needs to open Rolla's popup over our page. Nothing is sent
 * to Rolla yet: the popup creates the transaction itself, with this reference
 * and our signed metadata. The popup's own success callback proves nothing;
 * the reference is verified on the server before anything is fulfilled.
 */
export function popupTransaction(params: StartParams & { publicKey: string }) {
  const { charge, customer } = params;
  const name = customerBody(customer).name;
  const [firstName, ...rest] = name.split(/\s+/);
  return {
    key: params.publicKey,
    ref: params.reference,
    email: customer.email,
    amount: Math.round(charge.amount * 100) / 100,
    currency: charge.currency,
    firstName: firstName ?? "",
    lastName: rest.join(" "),
    ...(customer.phone?.trim() ? { phone: customer.phone.trim() } : {}),
    metadata: signRollapayCharge(params.reference, charge),
  };
}

export type RollapayPopupTransaction = ReturnType<typeof popupTransaction>;

/** Where the popup page lives; it looks the public key up here before showing anything. */
export const ROLLAPAY_CHECKOUT = "https://payment.rollapay.com";

const knownKeys = new Map<string, { known: boolean; at: number }>();
const KEY_CACHE_MS = 5 * 60 * 1000;

/**
 * Does Rolla's popup know this public key? Its window looks the key up first
 * and, for a key it cannot match to a business, shows only "We couldn't load
 * this payment". true or false when Rolla said; null when it could not be
 * asked (then the popup is tried anyway).
 */
export async function rollapayPublicKeyKnown(publicKey: string): Promise<boolean | null> {
  const hit = knownKeys.get(publicKey);
  if (hit && Date.now() - hit.at < KEY_CACHE_MS) return hit.known;
  try {
    const res = await fetch(`${ROLLAPAY_CHECKOUT}/api/checkout/merchant/${encodeURIComponent(publicKey)}`, {
      signal: AbortSignal.timeout(8_000),
    });
    const json = (await res.json().catch(() => ({}))) as { success?: boolean; code?: string };
    const known = res.ok && json.success === true ? true : res.status === 404 && json.code === "NOT_FOUND" ? false : null;
    if (known !== null) knownKeys.set(publicKey, { known, at: Date.now() });
    return known;
  } catch {
    return null;
  }
}

export type RollapayTransaction = {
  /** pending | requires_action | processing | successful | failed, or not_found */
  status: string;
  reference: string;
  amount: number;
  currency: string;
  metadata: unknown;
};

/** Throws when the outcome is unknown (timeout, 401, 429, 5xx): never read that as a failed payment. */
export async function verifyTransaction(reference: string): Promise<RollapayTransaction> {
  const secret = await getRollapaySecret();
  if (!secret) throw new Error("Rolla Pay secret key is not configured");

  const res = await fetch(`${ROLLAPAY_API}/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(20_000),
  });
  const json = await parseJsonResponse<{
    success?: boolean;
    code?: string;
    message?: string;
    data?: { status?: string; reference?: string; amount?: number | string; currency?: string; metadata?: unknown };
  }>(res, "Rolla Pay");

  if (res.status === 404 && json.code === "TRANSACTION_NOT_FOUND") {
    return { status: "not_found", reference, amount: 0, currency: "", metadata: null };
  }
  if (!res.ok || !json.success || !json.data?.status || !json.data.reference) {
    throw new Error(json.message ?? "Rolla Pay verify failed");
  }
  return {
    status: json.data.status,
    reference: json.data.reference,
    amount: Number(json.data.amount),
    currency: json.data.currency ?? "",
    metadata: json.data.metadata ?? null,
  };
}

export async function verifyWebhookSignature(rawBody: string, signature: string | null): Promise<boolean> {
  const secret = await getRollapayWebhookSecret();
  if (!secret || !signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return timingSafeEqualString(expected, signature);
}

export function isFreshWebhook(timestamp: string | undefined, now = Date.now()): boolean {
  const sent = Date.parse(timestamp ?? "");
  return Number.isFinite(sent) && Math.abs(now - sent) <= WEBHOOK_MAX_AGE_MS;
}
