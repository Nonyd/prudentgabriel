import { prisma } from "@/lib/prisma";
import { SalesClient, type SaleCatalogProduct, type SaleRow } from "@/components/admin/SalesClient";
import { ensureSalesCurrent } from "@/lib/sales";

export const dynamic = "force-dynamic";

export default async function AdminSalesPage() {
  await ensureSalesCurrent({ force: true });

  const [sales, products] = await Promise.all([
    prisma.sale.findMany({
      orderBy: [{ startsAt: "desc" }],
      include: {
        products: {
          select: { productId: true, percentOff: true, product: { select: { name: true } } },
        },
      },
    }),
    prisma.product.findMany({
      orderBy: [{ isPublished: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        category: true,
        isPublished: true,
        isOnSale: true,
        images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1, select: { url: true } },
        variants: { select: { priceNGN: true } },
      },
    }),
  ]);

  const saleRows: SaleRow[] = sales.map((s) => ({
    id: s.id,
    name: s.name,
    percentOff: s.percentOff,
    startsAt: s.startsAt.toISOString(),
    endsAt: s.endsAt.toISOString(),
    status: s.status,
    products: s.products.map((p) => ({
      productId: p.productId,
      percentOff: p.percentOff,
      name: p.product.name,
    })),
  }));

  const catalog: SaleCatalogProduct[] = products
    .filter((p) => p.variants.length > 0)
    .map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      isPublished: p.isPublished,
      isOnSale: p.isOnSale,
      image: p.images[0]?.url ?? null,
      minPriceNGN: Math.min(...p.variants.map((v) => v.priceNGN)),
    }));

  return (
    <div>
      <h1 className="font-display text-2xl text-ink">Sales</h1>
      <p className="mt-1 max-w-2xl font-body text-13px text-text-mid">
        Choose products and how much comes off each. The sale prices go live on their own at the start time and the
        old prices come back at the end. Times are Lagos time.
      </p>
      <SalesClient sales={saleRows} catalog={catalog} />
    </div>
  );
}
