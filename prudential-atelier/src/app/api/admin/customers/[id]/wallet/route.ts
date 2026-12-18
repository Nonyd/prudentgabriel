import { NextRequest, NextResponse } from "next/server";
import { ActivityAction, Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/admin-auth";
import { logActivity, logServerError } from "@/lib/logger";
import { addWalletEntry, InsufficientWalletError } from "@/lib/wallet";
import { WALLET_KINDS, WALLET_KIND_LABEL, walletEntryProblem } from "@/lib/wallet-rules";

const bodySchema = z.object({
  kind: z.enum(WALLET_KINDS),
  amountNGN: z.number().finite(),
  description: z.string().trim().min(1).max(200),
  orderRef: z.string().trim().max(60).optional(),
  idempotencyKey: z.string().uuid(),
});

/** Money owed to a client changes here, so it needs the payments permission, not only clients. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const gate = await requireAdminApi("payments");
  if (!gate.ok) return gate.response;
  const { id } = await ctx.params;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Please check the amount and the reason." }, { status: 400 });
  const problem = walletEntryProblem(parsed.data);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const client = await prisma.user.findFirst({ where: { id, role: Role.CUSTOMER }, select: { id: true, name: true, email: true } });
  if (!client) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const actor = gate.session.user;
  if (!actor?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const result = await addWalletEntry({
      userId: id,
      ...parsed.data,
      actor: { id: actor.id, name: actor.name ?? actor.email ?? "Staff" },
    });
    if (result.created) {
      await logActivity({
        userId: actor.id,
        userEmail: actor.email ?? undefined,
        userRole: actor.role,
        action: ActivityAction.CREATE,
        module: "Wallet",
        description: `${WALLET_KIND_LABEL[parsed.data.kind]}: ₦${Math.abs(parsed.data.amountNGN).toLocaleString("en-NG")} for ${client.name ?? client.email}. Balance ₦${result.balanceNGN.toLocaleString("en-NG")}`,
        recordId: id,
        recordType: "User",
      });
    }
    return NextResponse.json({ ok: true, balanceNGN: result.balanceNGN });
  } catch (e) {
    if (e instanceof InsufficientWalletError) return NextResponse.json({ error: e.message }, { status: 409 });
    await logServerError({ errorType: "WALLET_ENTRY", error: e }).catch(() => {});
    return NextResponse.json({ error: "Could not save this. Please try again." }, { status: 500 });
  }
}
