import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/admin-auth";
import { firstSaleError, saleAdminSchema } from "@/validations/sale";
import {
  applyLiveEntry,
  endSale,
  overlappingSaleProducts,
  repriceLiveEntry,
  restoreLiveEntry,
  syncSales,
} from "@/lib/sales";

type Ctx = { params: Promise<{ id: string }> };

async function revalidateShop() {
  try {
    const { revalidatePath } = await import("next/cache");
    revalidatePath("/", "layout");
  } catch {
    /* ignore */
  }
}

/** Full edit. A scheduled sale changes freely; a live one keeps its start and changes the rest in place. */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const gate = await requireAdminApi("shop.products");
  if (!gate.ok) return gate.response;
  const { id } = await ctx.params;

  const sale = await prisma.sale.findUnique({ where: { id }, include: { products: true } });
  if (!sale) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (sale.status === "ENDED") {
    return NextResponse.json({ error: "This sale has ended. Create a new one." }, { status: 409 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = saleAdminSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: firstSaleError(parsed.error) }, { status: 400 });
  }
  const d = parsed.data;
  const live = sale.status === "LIVE";
  const startsAt = live ? sale.startsAt : d.startsAt;
  if (d.endsAt <= startsAt) {
    return NextResponse.json({ error: "The sale must end after it starts" }, { status: 400 });
  }
  if (d.endsAt.getTime() <= Date.now()) {
    return NextResponse.json(
      { error: live ? "To stop the sale now, use End now" : "The end time has already passed" },
      { status: 400 },
    );
  }

  const found = await prisma.product.count({ where: { id: { in: d.products.map((p) => p.productId) } } });
  if (found !== d.products.length) {
    return NextResponse.json({ error: "One of the products no longer exists" }, { status: 400 });
  }
  const clash = await overlappingSaleProducts({
    productIds: d.products.map((p) => p.productId),
    startsAt,
    endsAt: d.endsAt,
    excludeSaleId: id,
  });
  if (clash.length) {
    const c = clash[0]!;
    return NextResponse.json(
      { error: `${c.productName} is already in “${c.saleName}” at that time` },
      { status: 409 },
    );
  }

  const before = new Map(sale.products.map((p) => [p.productId, p]));
  const after = new Map(d.products.map((p) => [p.productId, p]));
  const removed = sale.products.filter((p) => !after.has(p.productId));
  const added = d.products.filter((p) => !before.has(p.productId));
  const changed = d.products.filter((p) => {
    const b = before.get(p.productId);
    return b && b.percentOff !== p.percentOff;
  });
  const endMoved = sale.endsAt.getTime() !== d.endsAt.getTime();

  if (!live) {
    const stillScheduled = await prisma.$transaction(async (tx) => {
      const claimed = await tx.sale.updateMany({
        where: { id, status: "SCHEDULED" },
        data: { name: d.name, percentOff: d.percentOff, startsAt: d.startsAt, endsAt: d.endsAt },
      });
      if (claimed.count !== 1) return false;
      if (removed.length) {
        await tx.saleProduct.deleteMany({ where: { id: { in: removed.map((r) => r.id) } } });
      }
      for (const p of changed) {
        await tx.saleProduct.update({
          where: { saleId_productId: { saleId: id, productId: p.productId } },
          data: { percentOff: p.percentOff },
        });
      }
      if (added.length) {
        await tx.saleProduct.createMany({
          data: added.map((p) => ({ saleId: id, productId: p.productId, percentOff: p.percentOff })),
        });
      }
      return true;
    });
    if (!stillScheduled) {
      return NextResponse.json(
        { error: "The sale has just started. Reload and make the change again." },
        { status: 409 },
      );
    }
    await syncSales();
    return NextResponse.json(await prisma.sale.findUnique({ where: { id } }));
  }

  // Live: put removed products back, price new ones, re-price changed ones.
  await prisma.sale.update({
    where: { id },
    data: { name: d.name, percentOff: d.percentOff, endsAt: d.endsAt },
  });
  for (const r of removed) {
    await restoreLiveEntry(r.id);
    await prisma.saleProduct.delete({ where: { id: r.id } });
  }
  for (const p of changed) {
    await prisma.saleProduct.update({
      where: { saleId_productId: { saleId: id, productId: p.productId } },
      data: { percentOff: p.percentOff },
    });
  }
  const reprice = new Set(changed.map((p) => p.productId));
  if (endMoved) for (const p of sale.products) if (after.has(p.productId)) reprice.add(p.productId);
  for (const productId of reprice) {
    const row = await prisma.saleProduct.findUniqueOrThrow({
      where: { saleId_productId: { saleId: id, productId } },
      select: { id: true },
    });
    await repriceLiveEntry(row.id);
  }
  for (const p of added) {
    const row = await prisma.saleProduct.create({
      data: { saleId: id, productId: p.productId, percentOff: p.percentOff },
    });
    await applyLiveEntry(row.id);
  }
  await revalidateShop();
  return NextResponse.json(await prisma.sale.findUnique({ where: { id } }));
}

/** body { action: "start" | "end" }. Start now moves the start to this minute. */
export async function POST(req: NextRequest, ctx: Ctx) {
  const gate = await requireAdminApi("shop.products");
  if (!gate.ok) return gate.response;
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { action?: string };

  const sale = await prisma.sale.findUnique({ where: { id }, select: { status: true, endsAt: true } });
  if (!sale) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (body.action === "start") {
    if (sale.status !== "SCHEDULED") {
      return NextResponse.json({ error: "Only a scheduled sale can be started" }, { status: 409 });
    }
    if (sale.endsAt.getTime() <= Date.now()) {
      return NextResponse.json({ error: "Its end time has passed. Change the end time first." }, { status: 400 });
    }
    await prisma.sale.update({ where: { id }, data: { startsAt: new Date() } });
    await syncSales();
  } else if (body.action === "end") {
    if (sale.status !== "LIVE") {
      return NextResponse.json({ error: "Only a live sale can be ended" }, { status: 409 });
    }
    await endSale(id);
    await revalidateShop();
  } else {
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }
  return NextResponse.json(await prisma.sale.findUnique({ where: { id } }));
}

/** Only a sale that is not running can be deleted; a live one must be ended first. */
export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const gate = await requireAdminApi("shop.products");
  if (!gate.ok) return gate.response;
  const { id } = await ctx.params;
  const sale = await prisma.sale.findUnique({ where: { id }, select: { status: true } });
  if (!sale) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (sale.status === "LIVE") {
    return NextResponse.json({ error: "End the sale before deleting it" }, { status: 409 });
  }
  await prisma.sale.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
