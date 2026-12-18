import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/admin-auth";
import { logServerError } from "@/lib/logger";
import { markOrderShipped } from "@/lib/order-ship";
import { bulkShipBlock } from "@/lib/order-ship-rules";
import { prisma } from "@/lib/prisma";

const bodySchema = z.object({
  orders: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        trackingNumber: z.string().trim().max(120).optional(),
        carrier: z.string().trim().max(120).optional(),
      }),
    )
    .min(1)
    .max(50),
});

type Skipped = { id: string; orderNumber: string | null; reason: string; alreadyShipped: boolean };

/** Marks several orders shipped, one at a time, with the order page's own rules (lib/order-ship). */
export async function POST(req: NextRequest) {
  const gate = await requireAdminApi("shop.orders");
  if (!gate.ok) return gate.response;

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Choose between 1 and 50 orders" }, { status: 400 });
  }

  const shipped: { id: string; orderNumber: string; emailed: boolean }[] = [];
  const skipped: Skipped[] = [];
  const seen = new Set<string>();

  for (const row of parsed.data.orders) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    let orderNumber: string | null = null;
    try {
      const order = await prisma.order.findUnique({ where: { id: row.id } });
      if (!order) {
        skipped.push({ id: row.id, orderNumber, reason: "Order not found", alreadyShipped: false });
        continue;
      }
      orderNumber = order.orderNumber;
      const block = bulkShipBlock(order);
      if (block) {
        skipped.push({ id: row.id, orderNumber, reason: block.reason, alreadyShipped: Boolean(block.alreadyShipped) });
        continue;
      }
      // A blank field leaves what is already saved on the order.
      const result = await markOrderShipped(order, {
        trackingNumber: row.trackingNumber || undefined,
        carrier: row.carrier || undefined,
      });
      if (result.ok) shipped.push({ id: row.id, orderNumber, emailed: result.emailed });
      else {
        skipped.push({ id: row.id, orderNumber, reason: result.error, alreadyShipped: Boolean(result.alreadyShipped) });
      }
    } catch (e) {
      await logServerError({ errorType: "ADMIN_ORDERS_BULK_SHIP", error: e, orderId: row.id });
      skipped.push({ id: row.id, orderNumber, reason: "Could not be saved. Open the order to check it", alreadyShipped: false });
    }
  }

  return NextResponse.json({ shipped, skipped });
}
