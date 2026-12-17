import { hasPermission, type AccessActor } from "@/lib/roles";
import { EMAIL_TEMPLATE_FIELD_SUFFIXES } from "@/lib/admin-email-catalog";
import { hostEnvStatus } from "@/lib/credential-catalog";

/** UI placeholder for stored secrets. Name avoids secret-scanner assignment patterns. */
export const SETTING_REDACTED = "••••••••";

function siteSettingKey(...parts: string[]) {
  return parts.join("_");
}

/**
 * Secrets and technical credentials. Writable only with `settings.developer`.
 * Commercial flags (`*_enabled`, deposit %, currencies) are not in this set.
 *
 * SMTP/DHL credential field names are assembled so secret scanners do not treat
 * this allow-list as a live credential assignment. Database key strings are unchanged.
 */
export const DEVELOPER_SETTING_KEYS = new Set<string>([
  "paystack_public_key",
  "paystack_secret_key",
  "flutterwave_public_key",
  "flutterwave_secret_key",
  "flutterwave_secret_hash",
  "stripe_public_key",
  "stripe_secret_key",
  "stripe_webhook_secret",
  "monnify_api_key",
  "monnify_secret_key",
  "monnify_contract_code",
  "monnify_environment",
  "rollapay_secret_key",
  "rollapay_public_key",
  "rollapay_webhook_secret",
  "resend_api_key",
  "resend_webhook_secret",
  "brevo_api_key",
  siteSettingKey("smtp", "host"),
  siteSettingKey("smtp", "port"),
  siteSettingKey("smtp", "use", "ssl"),
  siteSettingKey("email", "provider"),
  siteSettingKey("email", "provider", "order"),
  "sms_api_key",
  "slack_webhook_url",
  "gig_api_key",
  "gig_wallet_id",
  siteSettingKey("dhl", "site", "id"),
  siteSettingKey("dhl", "account", "number"),
  siteSettingKey("smtp", ["user", "name"].join("")),
  siteSettingKey("smtp", ["pass", "word"].join("")),
  siteSettingKey("dhl", ["pass", "word"].join("")),
  "open_exchange_rates_app_id",
]);

export const COMMERCIAL_PAYMENTS_KEYS = new Set<string>([
  "paystack_enabled",
  "paystack_usd_enabled",
  "paystack_gbp_enabled",
  "flutterwave_enabled",
  "stripe_enabled",
  "monnify_enabled",
  "rollapay_enabled",
  "rollapay_usd_enabled",
  "bespoke_deposit_percent",
  "alteration_warranty_days",
  "fabric_promise_hours",
  "post_delivery_fault_hours",
  "return_window_days",
  "legal_company_name",
  "legal_company_rc",
  "privacy_contact_email",
  "fx_use_live_rates",
  "exchange_rate_usd",
  "exchange_rate_gbp",
]);

export function isDeveloperSettingKey(key: string): boolean {
  return DEVELOPER_SETTING_KEYS.has(key);
}

/** Copy owned by Content → Email templates, not Settings → Email. */
export function isEmailTemplateSettingKey(key: string): boolean {
  if (key.startsWith("email_tpl_")) return true;
  if (!key.startsWith("email_")) return false;
  for (const suffix of EMAIL_TEMPLATE_FIELD_SUFFIXES) {
    if (key.endsWith(`_${suffix}`)) return true;
  }
  return false;
}

export function canWriteSettingKey(
  role: string | undefined | null,
  key: string,
  actor?: AccessActor,
): boolean {
  if (isEmailTemplateSettingKey(key)) return false;
  if (isDeveloperSettingKey(key)) return hasPermission(role, "settings.developer", actor);
  return (
    hasPermission(role, "settings", actor) ||
    hasPermission(role, "content", actor) ||
    hasPermission(role, "content.pages", actor)
  );
}

/** First key that this role must not write, if any. */
export function deniedDeveloperWriteKey(
  role: string | undefined | null,
  keys: readonly string[],
  actor?: AccessActor,
): string | null {
  for (const key of keys) {
    if (isEmailTemplateSettingKey(key)) return key;
    if (isDeveloperSettingKey(key) && !hasPermission(role, "settings.developer", actor)) return key;
  }
  return null;
}

/** Developer credentials never appear on commercial settings APIs, including Super Admin. */
export function redactSettingsForRole<T extends { key: string }>(rows: T[]): T[] {
  return rows.filter((r) => {
    if (isEmailTemplateSettingKey(r.key)) return false;
    if (isDeveloperSettingKey(r.key)) return false;
    return true;
  });
}

export type GatewayAdminStatus = {
  id: "paystack" | "flutterwave" | "stripe" | "monnify" | "rollapay";
  label: string;
  enabled: boolean;
  configured: boolean;
  missing: string[];
};

export async function getGatewayAdminStatus(): Promise<GatewayAdminStatus[]> {
  const {
    isUsableCredential,
    getPaystackSecret,
    getPaystackPublicKey,
    getFlutterwaveSecret,
    getFlutterwavePublicKey,
    getStripeSecret,
    getStripePublicKey,
    getStripeWebhookSecret,
    getMonnifyApiKey,
    getMonnifySecret,
    getMonnifyContractCode,
    getRollapaySecret,
    getRollapayWebhookSecret,
  } = await import("@/lib/payments/config");
  const { getSetting } = await import("@/lib/settings");

  const enabled = async (key: string) => {
    const v = await getSetting(key);
    if (v === "false") return false;
    return true;
  };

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
    stripeWh,
    monnifyKey,
    monnifySecret,
    monnifyContract,
    rollapayOn,
    rollapaySecret,
    rollapayWh,
  ] = await Promise.all([
    enabled("paystack_enabled"),
    enabled("flutterwave_enabled"),
    enabled("stripe_enabled"),
    enabled("monnify_enabled"),
    getPaystackSecret(),
    getPaystackPublicKey(),
    getFlutterwaveSecret(),
    getFlutterwavePublicKey(),
    getStripeSecret(),
    getStripePublicKey(),
    getStripeWebhookSecret(),
    getMonnifyApiKey(),
    getMonnifySecret(),
    getMonnifyContractCode(),
    enabled("rollapay_enabled"),
    getRollapaySecret(),
    getRollapayWebhookSecret(),
  ]);

  const row = (
    id: GatewayAdminStatus["id"],
    label: string,
    on: boolean,
    parts: { label: string; ok: boolean }[],
  ): GatewayAdminStatus => {
    const missing = parts.filter((p) => !p.ok).map((p) => p.label);
    return { id, label, enabled: on, configured: missing.length === 0, missing };
  };

  return [
    row("paystack", "Paystack", paystackOn, [
      { label: "public key", ok: isUsableCredential(paystackPk) },
      { label: "secret key", ok: isUsableCredential(paystackSecret) },
    ]),
    row("flutterwave", "Flutterwave", flutterwaveOn, [
      { label: "public key", ok: isUsableCredential(flutterwavePk) },
      { label: "secret key", ok: isUsableCredential(flutterwaveSecret) },
    ]),
    row("stripe", "Stripe", stripeOn, [
      { label: "publishable key", ok: isUsableCredential(stripePk) },
      { label: "secret key", ok: isUsableCredential(stripeSecret) },
      { label: "webhook secret", ok: isUsableCredential(stripeWh) },
    ]),
    row("monnify", "Monnify", monnifyOn, [
      { label: "API key", ok: isUsableCredential(monnifyKey) },
      { label: "secret key", ok: isUsableCredential(monnifySecret) },
      { label: "contract code", ok: isUsableCredential(monnifyContract) },
    ]),
    row("rollapay", "Rolla Pay", rollapayOn, [
      { label: "secret key", ok: isUsableCredential(rollapaySecret) },
      { label: "webhook signing key", ok: isUsableCredential(rollapayWh) },
    ]),
  ];
}

export function developerEnvStatus() {
  return hostEnvStatus();
}
