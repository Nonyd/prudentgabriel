import { getDashboardSecret } from "@/lib/credential-catalog";
import { getSetting } from "@/lib/settings";
import { rollapayPublicKeyKnown } from "@/lib/payments/rollapay-key";
import type { PaymentCurrency, PaymentGatewayType } from "@/lib/payments/index";
import {
  bankTransferAvailable,
  resolvePublicBankAccount,
  type BusinessLineCode,
  type PublicBankAccount,
} from "@/lib/payments/bank-account";

async function isEnabled(settingKey: string, fallback = true): Promise<boolean> {
  const v = await getSetting(settingKey);
  if (v === "false") return false;
  if (v === "true") return true;
  return fallback;
}

export function getWebhookUrl(gateway: "paystack" | "flutterwave" | "stripe" | "monnify" | "rollapay"): string {
  const app =
    (process.env.NEXT_PUBLIC_APP_URL ?? process.env.NEXTAUTH_URL ?? "").replace(/\/$/, "");
  const base = app || "https://prudentgabriel.com";
  return `${base}/api/payment/${gateway}/webhook`;
}

export async function getPaystackSecret(): Promise<string | null> {
  return getDashboardSecret("paystack_secret_key");
}

export async function getPaystackPublicKey(): Promise<string | null> {
  return getDashboardSecret("paystack_public_key");
}

export async function getFlutterwaveSecret(): Promise<string | null> {
  return getDashboardSecret("flutterwave_secret_key");
}

/** Dashboard `verif-hash` secret. Falls back to the API secret if no dedicated hash is set. */
export async function getFlutterwaveWebhookHash(): Promise<string | null> {
  return (await getDashboardSecret("flutterwave_secret_hash")) ?? (await getFlutterwaveSecret());
}

export async function getFlutterwavePublicKey(): Promise<string | null> {
  return getDashboardSecret("flutterwave_public_key");
}

export async function getStripeSecret(): Promise<string | null> {
  return getDashboardSecret("stripe_secret_key");
}

export async function getStripePublicKey(): Promise<string | null> {
  return getDashboardSecret("stripe_public_key");
}

export async function getStripeWebhookSecret(): Promise<string | null> {
  return getDashboardSecret("stripe_webhook_secret");
}

export async function getMonnifyApiKey(): Promise<string | null> {
  return getDashboardSecret("monnify_api_key");
}

export async function getMonnifySecret(): Promise<string | null> {
  return getDashboardSecret("monnify_secret_key");
}

export async function getMonnifyContractCode(): Promise<string | null> {
  return getDashboardSecret("monnify_contract_code");
}

export async function getMonnifyBaseUrl(): Promise<string> {
  const env = process.env.MONNIFY_BASE_URL?.trim();
  return (env || "https://api.monnify.com").replace(/\/$/, "");
}

export async function getRollapaySecret(): Promise<string | null> {
  return getDashboardSecret("rollapay_secret_key");
}

/** Only for Rolla's popup (card and the other methods on our own page). Starts pk_test_ or pk_live_. */
export async function getRollapayPublicKey(): Promise<string | null> {
  return getDashboardSecret("rollapay_public_key");
}

/**
 * The public key, when Rolla's card window can use it; otherwise "". A key
 * Rolla does not recognise opens a window that only says "We couldn't load
 * this payment", and Rolla's own page cannot stand in for it: after a card
 * payment there it never sends the client back. So no key, no card in the shop.
 */
export async function getRollapayPopupKey(): Promise<string> {
  const pk = (await getRollapayPublicKey())?.trim() ?? "";
  if (!isUsableCredential(pk) || !/^pk_(test|live)_/.test(pk)) return "";
  return (await rollapayPublicKeyKnown(pk)) === false ? "" : pk;
}

/** The "signing key" beside the webhook URL in the Rolla dashboard. Test and live differ. */
export async function getRollapayWebhookSecret(): Promise<string | null> {
  return getDashboardSecret("rollapay_webhook_secret");
}

/**
 * Rolla takes naira by bank transfer or PalmPay and dollars by card; it has no
 * pounds. Dollars wait for the house to say Rolla has enabled them. The webhook
 * key is required: a naira transfer can land after the client has left, and
 * only the webhook tells us.
 */
async function rollapayOffered(currency: PaymentCurrency): Promise<boolean> {
  if (currency === "GBP") return false;
  const [on, currencyOn, secret, webhookSecret] = await Promise.all([
    isEnabled("rollapay_enabled"),
    currency === "NGN" ? true : isEnabled("rollapay_usd_enabled", false),
    getRollapaySecret(),
    getRollapayWebhookSecret(),
  ]);
  return on && currencyOn && isUsableCredential(secret) && isUsableCredential(webhookSecret);
}

/** In the shop, dollars are card only, and card is the popup only. */
async function rollapayOfferedIn(currency: PaymentCurrency, businessLine: BusinessLineCode): Promise<boolean> {
  if (!(await rollapayOffered(currency))) return false;
  if (businessLine === "RTW" && currency !== "NGN") return Boolean(await getRollapayPopupKey());
  return true;
}

export type BankAccountDetails = PublicBankAccount;

export async function getBankTransferDetails(
  currency: string,
  businessLine: BusinessLineCode = "RTW",
): Promise<PublicBankAccount | null> {
  return resolvePublicBankAccount(currency, businessLine);
}

export function isUsableCredential(value: string | null | undefined): boolean {
  const v = value?.trim() ?? "";
  if (!v) return false;
  const lower = v.toLowerCase();
  if (lower.includes("your_key") || lower.includes("changeme") || lower.includes("placeholder")) return false;
  if (lower.endsWith("_here") || lower === "test") return false;
  return true;
}

/**
 * The currency Paystack actually charges for a payment in `currency`. Paystack
 * rejects dollars or pounds ("Currency not supported") until it enables that
 * currency on the account, so until the house switches it on the card is
 * charged the naira equivalent and the client's bank converts it.
 */
export async function paystackChargeCurrency(currency: PaymentCurrency): Promise<PaymentCurrency> {
  if (currency === "USD") return (await isEnabled("paystack_usd_enabled", false)) ? "USD" : "NGN";
  if (currency === "GBP") return (await isEnabled("paystack_gbp_enabled", false)) ? "GBP" : "NGN";
  return "NGN";
}

export async function getSupportedGateways(
  currency: PaymentCurrency,
  businessLine: BusinessLineCode = "RTW",
): Promise<PaymentGatewayType[]> {
  const [
    paystackOn,
    flutterwaveOn,
    stripeOn,
    monnifyOn,
    paystackSecret,
    paystackPk,
    flutterwaveSecret,
    flutterwavePk,
    stripeSecret,
    stripePk,
    monnifyKey,
    monnifySecret,
    monnifyContract,
    bankReady,
    rollapayReady,
  ] = await Promise.all([
    isEnabled("paystack_enabled"),
    isEnabled("flutterwave_enabled"),
    isEnabled("stripe_enabled"),
    isEnabled("monnify_enabled"),
    getPaystackSecret(),
    getPaystackPublicKey(),
    getFlutterwaveSecret(),
    getFlutterwavePublicKey(),
    getStripeSecret(),
    getStripePublicKey(),
    getMonnifyApiKey(),
    getMonnifySecret(),
    getMonnifyContractCode(),
    bankTransferAvailable(currency, businessLine),
    rollapayOfferedIn(currency, businessLine),
  ]);

  const paystackReady = paystackOn && isUsableCredential(paystackSecret) && isUsableCredential(paystackPk);
  const flutterwaveReady =
    flutterwaveOn && isUsableCredential(flutterwaveSecret) && isUsableCredential(flutterwavePk);
  const stripeReady = stripeOn && isUsableCredential(stripeSecret) && isUsableCredential(stripePk);
  const monnifyReady =
    monnifyOn &&
    isUsableCredential(monnifyKey) &&
    isUsableCredential(monnifySecret) &&
    isUsableCredential(monnifyContract);

  // In the shop, Rolla confirms transfers itself, so the receipt-upload transfer goes
  // wherever Rolla covers the currency. Pounds (which Rolla lacks) keep it.
  const rollaReplacesManual = businessLine === "RTW" && rollapayReady;

  const out: PaymentGatewayType[] = [];
  if (currency === "NGN") {
    if (paystackReady) out.push("PAYSTACK");
    if (flutterwaveReady) out.push("FLUTTERWAVE");
    if (monnifyReady) out.push("MONNIFY");
    if (rollapayReady) out.push("ROLLAPAY");
    if (bankReady && !rollaReplacesManual) out.push("BANK_TRANSFER");
  } else if (currency === "USD" || currency === "GBP") {
    if (paystackReady) out.push("PAYSTACK");
    if (flutterwaveReady) out.push("FLUTTERWAVE");
    if (stripeReady) out.push("STRIPE");
    if (rollapayReady) out.push("ROLLAPAY");
    if (bankReady && !rollaReplacesManual) out.push("BANK_TRANSFER");
  }
  return out;
}

export async function getPublicPaymentConfig(businessLine: BusinessLineCode = "RTW"): Promise<{
  line: BusinessLineCode;
  bank: PublicBankAccount | null;
  accounts: Partial<Record<PaymentCurrency, PublicBankAccount>>;
  gateways: Record<PaymentCurrency, PaymentGatewayType[]>;
  /** What Paystack charges for each checkout currency (NGN when it cannot charge that currency yet). */
  paystackChargesIn: Record<PaymentCurrency, PaymentCurrency>;
  publicKeys: {
    paystack: string;
    flutterwave: string;
    stripe: string;
    rollapay: string;
  };
}> {
  const [bankNgn, bankUsd, bankGbp, ngn, usd, gbp, paystackPk, flutterwavePk, stripePk, paystackUsd, paystackGbp, rollapayPk] = await Promise.all([
    resolvePublicBankAccount("NGN", businessLine),
    resolvePublicBankAccount("USD", businessLine),
    resolvePublicBankAccount("GBP", businessLine),
    getSupportedGateways("NGN", businessLine),
    getSupportedGateways("USD", businessLine),
    getSupportedGateways("GBP", businessLine),
    getPaystackPublicKey(),
    getFlutterwavePublicKey(),
    getStripePublicKey(),
    paystackChargeCurrency("USD"),
    paystackChargeCurrency("GBP"),
    getRollapayPopupKey(),
  ]);

  const accounts: Partial<Record<PaymentCurrency, PublicBankAccount>> = {};
  if (bankNgn) accounts.NGN = bankNgn;
  if (bankUsd) accounts.USD = bankUsd;
  if (bankGbp) accounts.GBP = bankGbp;

  return {
    line: businessLine,
    bank: bankNgn,
    accounts,
    gateways: { NGN: ngn, USD: usd, GBP: gbp },
    paystackChargesIn: { NGN: "NGN", USD: paystackUsd, GBP: paystackGbp },
    publicKeys: {
      paystack: isUsableCredential(paystackPk) ? paystackPk! : "",
      flutterwave: isUsableCredential(flutterwavePk) ? flutterwavePk! : "",
      stripe: isUsableCredential(stripePk) ? stripePk! : "",
      rollapay: rollapayPk,
    },
  };
}
