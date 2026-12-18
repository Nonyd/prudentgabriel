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

  return <SalesClient sales={saleRows} catalog={catalog} />;
}
