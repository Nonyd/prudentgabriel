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
