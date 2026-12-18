import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireGeneralAdminApi } from "@/lib/admin-auth";
import {
  EMAIL_TEMPLATE_BY_KEY,
  demoTemplateVariables,
  emailBrandForKey,
  type EmailTemplateKey,
} from "@/lib/admin-email-catalog";
import { renderTemplateEmailHtml } from "@/lib/admin-email-render";
import { brandSignOff } from "@/lib/email-sign-off";

const bodySchema = z.object({
  subject: z.string().max(1000),
  heading: z.string().max(1000),
  body_1: z.string().max(20000),
  body_2: z.string().max(20000),
  cta_label: z.string().max(1000),
  cta_link: z.string().max(2000),
  footer_note: z.string().max(5000),
});

/** The email as the test send would draw it, from words not saved yet. Saves and sends nothing. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const gate = await requireGeneralAdminApi();
  if (!gate.ok) return gate.response;

  const { key } = await params;
  const meta = EMAIL_TEMPLATE_BY_KEY[key as EmailTemplateKey];
  if (!meta) return NextResponse.json({ error: "Unknown template" }, { status: 404 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

  const brand = emailBrandForKey(meta.key);
  const { subject, html } = await renderTemplateEmailHtml(
    parsed.data,
    demoTemplateVariables(),
    undefined,
    brand,
    meta.signOff ?? (meta.group === "client" ? brandSignOff(brand) : null),
  );
  return NextResponse.json({ subject, html });
}
