import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/admin-auth";
import { firstSaleError, saleAdminSchema } from "@/validations/sale";
import { overlappingSaleProducts, syncSales } from "@/lib/sales";

export async function GET() {
  const gate = await requireAdminApi("shop.products");
  if (!gate.ok) return gate.response;
  const items = await prisma.sale.findMany({
    orderBy: { startsAt: "desc" },
    include: { products: { select: { productId: true, percentOff: true } } },
  });
  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const gate = await requireAdminApi("shop.products");
  if (!gate.ok) return gate.response;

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
  if (d.endsAt.getTime() <= Date.now()) {
    return NextResponse.json({ error: "The end time has already passed" }, { status: 400 });
  }

  const found = await prisma.product.count({ where: { id: { in: d.products.map((p) => p.productId) } } });
  if (found !== d.products.length) {
    return NextResponse.json({ error: "One of the products no longer exists" }, { status: 400 });
  }
  const clash = await overlappingSaleProducts({
    productIds: d.products.map((p) => p.productId),
    startsAt: d.startsAt,
    endsAt: d.endsAt,
  });
  if (clash.length) {
    const c = clash[0]!;
    return NextResponse.json(
      { error: `${c.productName} is already in “${c.saleName}” at that time` },
      { status: 409 },
    );
  }

  const sale = await prisma.sale.create({
    data: {
      name: d.name,
      percentOff: d.percentOff,
      startsAt: d.startsAt,
      endsAt: d.endsAt,
      createdBy: gate.session.user?.email ?? null,
      products: { create: d.products.map((p) => ({ productId: p.productId, percentOff: p.percentOff })) },
    },
  });
  // A start time in the past (or "now") goes live straight away.
  await syncSales();
  const fresh = await prisma.sale.findUnique({ where: { id: sale.id } });
  return NextResponse.json(fresh);
}
