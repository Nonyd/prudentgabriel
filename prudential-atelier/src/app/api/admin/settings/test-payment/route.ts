import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/admin-auth";
import {
  getFlutterwaveSecret,
  getMonnifyApiKey,
  getMonnifyBaseUrl,
  getMonnifyContractCode,
  getMonnifySecret,
  getPaystackSecret,
  getRollapaySecret,
  getRollapayPublicKey,
  getRollapayWebhookSecret,
  getStripeSecret,
} from "@/lib/payments/config";
import { ROLLAPAY_API, rollapayPublicKeyKnown } from "@/lib/payments/rollapay";
import { logServerError } from "@/lib/logger";

const bodySchema = z.object({
  gateway: z.enum(["paystack", "flutterwave", "stripe", "monnify", "rollapay"]),
});

export async function POST(req: NextRequest) {
  const gate = await requireAdminApi("settings.developer");
  if (!gate.ok) return gate.response;

  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const { gateway } = parsed.data;

  try {
    if (gateway === "paystack") {
      const secret = await getPaystackSecret();
      if (!secret) {
        return NextResponse.json({ ok: false, message: "Paystack secret key not configured" });
      }
      const res = await fetch("https://api.paystack.co/bank?country=nigeria&perPage=1", {
        headers: { Authorization: `Bearer ${secret}` },
      });
      const data = (await res.json()) as { status?: boolean; message?: string };
      if (!res.ok || !data.status) {
        return NextResponse.json({
          ok: false,
          message: data.message ?? `HTTP ${res.status}`,
        });
      }
      return NextResponse.json({ ok: true, message: "Paystack credentials accepted" });
    }

    if (gateway === "flutterwave") {
      const secret = await getFlutterwaveSecret();
      if (!secret) {
        return NextResponse.json({ ok: false, message: "Flutterwave secret key not configured" });
      }
      const res = await fetch("https://api.flutterwave.com/v3/balances", {
        headers: { Authorization: `Bearer ${secret}` },
      });
      const data = (await res.json()) as { status?: string; message?: string };
      if (!res.ok || data.status !== "success") {
        return NextResponse.json({
          ok: false,
          message: data.message ?? `HTTP ${res.status}`,
        });
      }
      return NextResponse.json({ ok: true, message: "Flutterwave credentials accepted" });
    }

    if (gateway === "stripe") {
      const secret = await getStripeSecret();
      if (!secret) {
        return NextResponse.json({ ok: false, message: "Stripe secret key not configured" });
      }
      const res = await fetch("https://api.stripe.com/v1/balance", {
        headers: { Authorization: `Bearer ${secret}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        return NextResponse.json({
          ok: false,
          message: (err as { error?: { message?: string } }).error?.message ?? `HTTP ${res.status}`,
        });
      }
      return NextResponse.json({ ok: true, message: "Stripe credentials accepted" });
    }

    if (gateway === "rollapay") {
      const secret = await getRollapaySecret();
      if (!secret) {
        return NextResponse.json({ ok: false, message: "Rolla Pay secret key not configured" });
      }
      // The wallet endpoint refuses test keys; a lookup of a made-up reference works with both.
      const res = await fetch(`${ROLLAPAY_API}/transaction/verify/PA-CONNECTION-TEST`, {
        headers: { Authorization: `Bearer ${secret}` },
        signal: AbortSignal.timeout(20_000),
      });
      const data = (await res.json()) as { success?: boolean; code?: string; message?: string };
      if (!data.success && data.code !== "TRANSACTION_NOT_FOUND") {
        return NextResponse.json({ ok: false, message: data.message ?? `HTTP ${res.status}` });
      }
      if (!(await getRollapayWebhookSecret())) {
        return NextResponse.json({ ok: false, message: "Key accepted, but the webhook signing key is missing" });
      }
      const mode = secret.startsWith("sk_test_") ? "test" : "live";
      const pk = (await getRollapayPublicKey())?.trim() ?? "";
      if (!pk) {
        return NextResponse.json({
          ok: true,
          message: `Rolla Pay accepted the ${mode} key. Add the public key to offer card payments on our own page.`,
        });
      }
      if (!pk.startsWith(mode === "test" ? "pk_test_" : "pk_live_")) {
        return NextResponse.json({
          ok: false,
          message: `The secret key is a ${mode} key but the public key is not. Use the ${mode} pair from the Rolla dashboard.`,
        });
      }
      if ((await rollapayPublicKeyKnown(pk)) === false) {
        return NextResponse.json({
          ok: false,
          message:
            "The secret key works, but Rolla does not recognise the public key (\"Merchant not found\"). Copy it again from the Rolla dashboard; until then card payments use Rolla's own page.",
        });
      }
      return NextResponse.json({ ok: true, message: `Rolla Pay accepted the ${mode} keys, public key included` });
    }

    const apiKey = await getMonnifyApiKey();
    const secret = await getMonnifySecret();
    const contract = await getMonnifyContractCode();
    if (!apiKey || !secret || !contract) {
      return NextResponse.json({ ok: false, message: "Monnify API key, secret, and contract code are required" });
    }
    const baseUrl = await getMonnifyBaseUrl();
    const auth = Buffer.from(`${apiKey}:${secret}`).toString("base64");
    const res = await fetch(
      `${baseUrl}/api/v1/disbursements/wallet/balance?accountReference=${encodeURIComponent(contract)}`,
      { headers: { Authorization: `Basic ${auth}` } },
    );
    const data = (await res.json()) as { requestSuccessful?: boolean; responseMessage?: string };
    if (!res.ok || !data.requestSuccessful) {
      return NextResponse.json({
        ok: false,
        message: data.responseMessage ?? `HTTP ${res.status}`,
      });
    }
    return NextResponse.json({ ok: true, message: "Monnify credentials accepted" });
  } catch (e) {
    await logServerError({ errorType: "ADMIN_TEST_PAYMENT", error: e });
    return NextResponse.json({ ok: false, message: "Connection test failed" }, { status: 500 });
  }
}
