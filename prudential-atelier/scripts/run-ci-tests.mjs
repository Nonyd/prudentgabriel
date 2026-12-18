/**
 * Runs the test scripts that need no database, one after another, and fails
 * if any of them fails. Used by .github/workflows/ci.yml.
 *
 *   pnpm test:ci
 *
 * Only add scripts here that pass with DATABASE_URL pointing nowhere.
 */
import { spawnSync } from "node:child_process";

const TESTS = [
  "test-db-guard-wiring",
  "test-type-scale",
  "test-client-onboarding",
  "test-bespoke-balance-bind",
  "test-bespoke-access",
  "test-token-rate-limits",
  "test-not-found-status",
  "test-search-indexing",
  "test-security-headers",
  "test-client-ip",
  "test-staff-data-access",
  "test-upload-limits",
  "test-ssrf-guard",
  "test-session-revocation",
  "test-token-defaults",
  "test-hero-video",
  "test-secrets-at-rest",
  "test-legal-figures",
  "test-orderability",
  "test-product-visibility",
  "test-signin-errors",
  "test-cron-registry",
  "test-sales",
  "test-rollapay",
  "test-checkout-replace",
  "test-steady-bag",
  "test-wallet",
  "test-dashboard-features",
  "test-data-protection",
  "test-founder-note",
  "test-slice-ab",
  "test-slice-ad",
  "test-slice-ad2",
  "test-slice-ad2b",
  "test-slice-ad3",
  "test-slice-ah",
  "test-slice-az12",
  "test-slice-ba",
  "test-slice-bb",
  "test-slice-bc",
  "test-slice-bf",
  "test-slice-j",
  "test-slice-m",
  "test-slice-n",
  "test-slice-s",
  "test-slice-x",
  "test-slice-z4",
  "test-who-is-told",
  "test-media-url-schemas",
  "test-pipeline-flex",
];

const failed = [];
for (const name of TESTS) {
  console.log(`\n▶ ${name}`);
  const r = spawnSync(
    "npx",
    ["tsx", "--tsconfig", "tsconfig.scripts.json", "--import", "./scripts/test-db-guard.ts", `scripts/${name}.ts`],
    { stdio: "inherit", shell: process.platform === "win32" },
  );
  if (r.status !== 0) failed.push(name);
}

if (failed.length) {
  console.error(`\n✗ ${failed.length} failed: ${failed.join(", ")}`);
  process.exit(1);
}
console.log(`\n✓ ${TESTS.length} test scripts passed`);
