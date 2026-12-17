/**
 * Security headers (Slice AZ4). Plain ESM so next.config.mjs and tests share it.
 *
 * CSP ships REPORT-ONLY: Stripe loads its own scripts and frames, Paystack /
 * Flutterwave / Monnify / Rolla Pay redirect to hosted pages, and the contact page embeds
 * Google Maps. Violations land in /api/csp-report (aggregated by directive and
 * blocked origin in CspViolation). Enforce only once those reports show every
 * origin the site needs.
 *
 * frame-ancestors is ignored inside a report-only policy, so it is sent in a
 * separate, enforced CSP. It is 'self', not 'none': the admin frames our own
 * receipt files (AdminBankTransferProof), which 'none' would break.
 */

export const CSP_REPORT_PATH = "/api/csp-report";

/** Stripe and Rolla Pay put script and frames on our pages; the other gateways redirect. */
const STRIPE = ["https://js.stripe.com", "https://*.js.stripe.com"];
/** Rolla's popup script and the checkout frame it opens. */
const ROLLAPAY = "https://payment.rollapay.com";
/** Cloudflare Turnstile (spam check on the consultation enquiry). */
const TURNSTILE = "https://challenges.cloudflare.com";

export const CSP_REPORT_ONLY = [
  "default-src 'self'",
  // Next.js App Router hydrates with inline scripts; nonces are a later step.
  `script-src 'self' 'unsafe-inline' ${STRIPE.join(" ")} ${ROLLAPAY} ${TURNSTILE}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "media-src 'self' blob: data:",
  `connect-src 'self' https://api.stripe.com https://maps.googleapis.com ${TURNSTILE}`,
  `frame-src 'self' ${STRIPE.join(" ")} ${ROLLAPAY} ${TURNSTILE} https://hooks.stripe.com https://maps.google.com https://www.google.com`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com",
  "frame-ancestors 'self'",
  `report-uri ${CSP_REPORT_PATH}`,
].join("; ");

/** Enforced today: only what cannot break a page. */
export const CSP_ENFORCED = "frame-ancestors 'self'";

export const PERMISSIONS_POLICY = [
  "camera=(self)", // staff QR clock-in (QRScanner)
  "microphone=()",
  "geolocation=()",
  'payment=(self "https://js.stripe.com" "https://payment.rollapay.com")', // Stripe wallets, Rolla's card frame
  "usb=()",
  "browsing-topics=()",
].join(", ");

/** One year, no preload, no includeSubDomains (not every subdomain is known to be HTTPS). */
export const HSTS = "max-age=31536000";

/** Routes whose URL is a capability: the token must never leave in a Referer. */
export const TOKEN_ROUTE_SOURCES = [
  "/invoice/:path*",
  "/approve/:path*",
  "/quote/:path*",
  "/receipt/:path*",
  "/track/:path*",
  "/unsubscribe/:path*",
  "/checkout/restore/:path*",
  "/api/invoice/:path*",
  "/api/approve/:path*",
  "/api/quote/:path*",
  "/api/receipt/:path*",
  "/api/track/:path*",
  "/api/unsubscribe/:path*",
];

export const CHAT_FILE_SOURCES = ["/api/chat/attachments/:path*", "/api/admin/chat/attachments/:path*"];
export const CHAT_FILE_CSP = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox";

/** @returns {{ source: string; headers: { key: string; value: string }[] }[]} */
export function securityHeaderRules() {
  return [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy-Report-Only", value: CSP_REPORT_ONLY },
        { key: "Content-Security-Policy", value: CSP_ENFORCED },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Strict-Transport-Security", value: HSTS },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
      ],
    },
    // Later rules win for the same key (Next.js headers()), so this overrides the global Referrer-Policy.
    ...TOKEN_ROUTE_SOURCES.map((source) => ({
      source,
      headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
    })),
    // BF7: files strangers send in chat. Nothing in them may run: no script, no
    // plugins, a sandboxed document even if a browser renders it.
    ...CHAT_FILE_SOURCES.map((source) => ({
      source,
      headers: [{ key: "Content-Security-Policy", value: CHAT_FILE_CSP }],
    })),
  ];
}
