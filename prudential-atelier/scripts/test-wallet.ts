/**
 * The client's naira wallet and the account pop-ups: rules and wiring. No database.
 *   pnpm test:wallet
 */
import { readFileSync } from "node:fs";
import { MAX_WALLET_ENTRY_NGN, signedWalletAmount, walletEntryProblem } from "../src/lib/wallet-rules";
import { savedAddressSchema } from "../src/validations/order";

let n = 0;
function assert(ok: boolean, msg: string) {
  if (!ok) throw new Error(`✗ ${msg}`);
  n++;
}
const read = (p: string) => readFileSync(p, "utf8");

assert(signedWalletAmount("REFUND", 25000) === 25000, "a refund adds");
assert(signedWalletAmount("GOODWILL", 10.005) === 10.01 || signedWalletAmount("GOODWILL", 10.005) === 10, "kobo are rounded");
assert(signedWalletAmount("USED", 4000) === -4000, "using it takes away");
assert(signedWalletAmount("CORRECTION", -500) === -500, "a correction keeps its sign");

const entry = { kind: "REFUND" as const, amountNGN: 100, description: "Size exchange" };
assert(walletEntryProblem(entry) === null, "a plain refund is fine");
for (const [bad, why] of [
  [{ ...entry, amountNGN: NaN }, "no amount"],
  [{ ...entry, amountNGN: 0 }, "zero"],
  [{ ...entry, amountNGN: 0.001 }, "rounds to zero"],
  [{ ...entry, amountNGN: -5 }, "a negative refund"],
  [{ ...entry, amountNGN: MAX_WALLET_ENTRY_NGN + 1 }, "a typing slip"],
  [{ ...entry, description: "  " }, "no reason"],
  [{ ...entry, kind: "USED" as const }, "used with no order number"],
] as const) {
  assert(walletEntryProblem(bad) !== null, `refused: ${why}`);
}

const lib = read("src/lib/wallet.ts");
assert(/FOR UPDATE/.test(lib), "the client's row is locked while an entry is written");
assert(!/walletEntry\.(update|delete|upsert)/.test(lib), "entries are never changed or removed");
const route = read("src/app/api/admin/customers/[id]/wallet/route.ts");
assert(route.includes('requireAdminApi("payments")'), "changing a wallet needs the payments permission");
assert(route.includes("logActivity"), "a wallet change is in the activity log");
const page = read("src/app/(account)/account/wallet/page.tsx");
assert(!/at checkout/i.test(page), "she is not told the wallet works at checkout: it does not yet");

const address = { firstName: "Ada", lastName: "O", phone: "08030000000", line1: "1 Test Road", city: "Lagos", state: "Lagos" };
assert(savedAddressSchema.safeParse({ ...address, label: "Home", isDefault: true }).success, "an address can have a name");
assert(!savedAddressSchema.safeParse({ ...address, label: "x".repeat(41) }).success, "a name has a limit");

const commission = read("src/app/(account)/account/orders/bespoke/[orderId]/page.tsx");
assert(/!session!\.user!\.viewAs/.test(commission), "an admin viewing as her cannot write in her name");

console.log(`✓ wallet, addresses and messages: ${n} checks passed`);
