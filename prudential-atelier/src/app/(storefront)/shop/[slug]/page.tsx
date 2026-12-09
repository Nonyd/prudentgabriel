import nextDynamic from "next/dynamic";
import { cache } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PaymentStatus } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { PUBLIC_PRODUCT_WHERE } from "@/lib/product-visibility";
import { ProductDetailClient } from "@/components/product/ProductDetailClient";
import { CompleteTheLook } from "@/components/product/CompleteTheLook";
import { ProductCardSkeleton } from "@/components/common/ProductCardSkeleton";
import { RecentlyViewed } from "@/components/common/RecentlyViewed";
import { ViewTracker } from "@/components/product/ViewTracker";
import { ReviewsSection, type ReviewItem } from "@/components/product/ReviewsSection";
import type { ProductListItem } from "@/types/product";
import { mapListOptionGroup, mapListVariant, mapProductToListItem, listOptionGroupSelect } from "@/lib/map-product-list-item";
import { getSetting } from "@/lib/settings";
import { bespokeFromNGN, derivedCatalogMinNGN } from "@/lib/pricing";
import { GALLERY_GRID_IMAGE_TAKE, gallerySwipeAlt } from "@/lib/product-gallery";
import { getProductCustomContext } from "@/lib/custom-context";
import { unitsSoldByProductId } from "@/lib/finance/whats-selling";
import { getProductionCopy } from "@/lib/production-time";
import { productAisle } from "@/lib/rtw-aisle";
import { absolutePublicUrl } from "@/lib/app-url";
import { pageMetadata, productSeoDescription, productSeoTitle } from "@/lib/seo";
import { breadcrumbJsonLd, productBreadcrumbItems, productJsonLd } from "@/lib/seo-jsonld";
import { JsonLd } from "@/components/seo/JsonLd";
import { schemaAvailability } from "@/lib/product-orderability";
import { ensureSalesCurrent } from "@/lib/sales";


const RelatedProducts = nextDynamic(() => import("@/components/product/RelatedProducts").then((m) => ({ default: m.RelatedProducts })), {
  loading: () => (
    <div className="grid grid-cols-2 gap-px bg-white md:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  ),
});

const getPublishedProduct = cache(async (slug: string) =>
  prisma.product.findFirst({
    where: { slug, isPublished: true },
    include: {
      images: { orderBy: { sortOrder: "asc" } },
      variants: { orderBy: { priceNGN: "asc" } },
      colors: true,
      optionGroup: {
        include: {
          options: { orderBy: { sortOrder: "asc" } },
        },
      },
      reviews: {
        where: { isApproved: true },
        include: { user: { select: { name: true, image: true } } },
        orderBy: { createdAt: "desc" },
      },
      bundleItems: {
        where: { targetProduct: PUBLIC_PRODUCT_WHERE },
        orderBy: { sortOrder: "asc" },
        include: {
          targetProduct: {
            include: {
              images: { orderBy: { sortOrder: "asc" }, take: GALLERY_GRID_IMAGE_TAKE },
              variants: { orderBy: { priceNGN: "asc" } },
              colors: { take: 6 },
              optionGroup: listOptionGroupSelect,
              _count: { select: { reviews: true } },
            },
          },
        },
      },
    },
  }),
);

function sentenceLabel(value: string): string {
  const s = value.replace(/_/g, " ").toLowerCase();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const params = await props.params;
  const product = await getPublishedProduct(params.slug);
  if (!product) notFound();
  const primary = product.images.find((im) => im.isPrimary) ?? product.images[0];
  const title = productSeoTitle(product);
  const description = productSeoDescription(product);
  return pageMetadata({
    title,
    description,
    path: `/shop/${product.slug}`,
    image: primary?.url,
    imageAlt: primary?.alt?.trim() || product.name,
  });
}

export default async function ProductPage(props: { params: Promise<{ slug: string }> }) {
  await ensureSalesCurrent();
  const params = await props.params;
  const product = await getPublishedProduct(params.slug);

  if (!product || !product.isPublished) notFound();

  const approved = product.reviews;
  const averageRating =
    approved.length === 0 ? 0 : approved.reduce((s, r) => s + r.rating, 0) / approved.length;
  const reviewCount = approved.length;

  const reviews: ReviewItem[] = approved.map((r) => ({
    id: r.id,
    rating: r.rating,
    title: r.title,
    body: r.body,
    isVerified: r.isVerified,
    helpfulCount: r.helpfulCount,
    createdAt: r.createdAt.toISOString(),
    user: r.user,
  }));

  const [relatedPool, units] = await Promise.all([
    prisma.product.findMany({
      where: {
        category: product.category,
        id: { not: product.id },
        isPublished: true,
      },
      take: 24,
      orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      include: {
        images: { orderBy: { sortOrder: "asc" }, take: GALLERY_GRID_IMAGE_TAKE },
        variants: { orderBy: { priceNGN: "asc" } },
        colors: { take: 6 },
        optionGroup: listOptionGroupSelect,
        _count: { select: { reviews: true } },
      },
    }),
    unitsSoldByProductId(),
  ]);
  const relatedRaw = relatedPool
    .slice()
    .sort(
      (a, b) =>
        (units.get(b.id) ?? 0) - (units.get(a.id) ?? 0) ||
        (b.publishedAt?.getTime() ?? b.createdAt.getTime()) -
          (a.publishedAt?.getTime() ?? a.createdAt.getTime()),
    )
    .slice(0, 4);

  const bundleProducts: ProductListItem[] = product.bundleItems.map((b) =>
    mapProductToListItem({
      ...b.targetProduct,
      images: b.targetProduct.images.map((im) => ({
        ...im,
        isPrimary: im.isPrimary,
      })),
      _count: b.targetProduct._count,
    }),
  );

  const relatedProducts: ProductListItem[] = relatedRaw.map((p) =>
    mapProductToListItem({
      ...p,
      images: p.images.map((im) => ({ ...im, isPrimary: im.isPrimary })),
      _count: p._count,
    }),
  );

  const lagosLoc = await prisma.lagosLocation.findFirst({
    where: { isActive: true, freeAboveNGN: { not: null } },
    orderBy: { sortOrder: "asc" },
    select: { freeAboveNGN: true },
  });
  const bespokeFrom = product.isBespokeAvail
    ? bespokeFromNGN(
        derivedCatalogMinNGN(product.variants, product.isOnSale, product.optionGroup?.options),
        await getSetting("bespoke_from_markup"),
      )
    : null;
  const [customCtx, productionCopy] = await Promise.all([
    getProductCustomContext(product.id),
    getProductionCopy(),
  ]);

  const session = await auth();
  let canWriteReview = false;
  if (session?.user?.id) {
    const [paidItem, existingReview] = await Promise.all([
      prisma.orderItem.findFirst({
        where: {
          productId: product.id,
          order: { userId: session.user.id, paymentStatus: PaymentStatus.PAID },
        },
        select: { id: true },
      }),
      prisma.review.findFirst({
        where: { userId: session.user.id, productId: product.id },
        select: { id: true },
      }),
    ]);
    canWriteReview = Boolean(paidItem) && !existingReview;
  }

  const galleryImages = product.images.map((im, i) => ({
    ...im,
    alt: im.alt?.trim() || gallerySwipeAlt(product.name, i, product.images.length),
  }));
  const aisle = productAisle(product);
  const productUrl = absolutePublicUrl(`/shop/${product.slug}`);
  const priceNGN = derivedCatalogMinNGN(product.variants, product.isOnSale, product.optionGroup?.options);

  return (
    <>
      <JsonLd
        data={productJsonLd({
          name: product.name,
          description: productSeoDescription(product),
          images: galleryImages.map((im) => im.url),
          url: productUrl,
          priceNGN,
          datePublished: product.publishedAt,
          availability: schemaAvailability(product),
        })}
      />
      <JsonLd
        data={breadcrumbJsonLd(
          productBreadcrumbItems({
            aisleHref: aisle.href,
            aisleLabel: aisle.label,
            categoryLabel: sentenceLabel(product.category),
            name: product.name,
            slug: product.slug,
          }),
        )}
      />
      <ViewTracker productId={product.id} />
      <ProductDetailClient
        product={{
          id: product.id,
          name: product.name,
          slug: product.slug,
          description: product.description,
          details: product.details,
          category: product.category,
          type: product.type,
          isOnSale: product.isOnSale,
          saleEndsAt: product.saleEndsAt?.toISOString() ?? null,
          isBespokeAvail: product.isBespokeAvail,
          basePriceNGN: product.basePriceNGN,
          priceUSD: product.priceUSD,
          priceGBP: product.priceGBP,
          isNewArrival: product.isNewArrival,
          isFeatured: product.isFeatured,
          tags: product.tags,
          images: galleryImages,
          variants: product.variants.map(mapListVariant),
          colors: product.colors,
          optionGroup: mapListOptionGroup(product.optionGroup),
        }}
        averageRating={averageRating}
        reviewCount={reviewCount}
        freeLagosAboveNGN={lagosLoc?.freeAboveNGN ?? null}
        bespokeFromNGN={bespokeFrom}
        customOffered={customCtx?.policy.offered ?? product.customOffered}
        customFields={customCtx?.fields ?? []}
        customLeadTimeDays={customCtx?.policy.leadTimeDays ?? 12}
        productionCopy={productionCopy}
        customReturnable={customCtx?.policy.returnable ?? false}
        customSurchargeKind={customCtx?.policy.surchargeKind ?? "NONE"}
        customSurchargeValue={customCtx?.policy.surchargeValue ?? 0}
        previousCm={customCtx?.previousCm ?? {}}
        optionMeasurementOverrides={customCtx?.optionOverrides ?? []}
      />
      <div className="mx-auto max-w-site px-4 lg:px-10">
        <ReviewsSection
          reviews={reviews}
          averageRating={averageRating}
          reviewCount={reviewCount}
          productId={product.id}
          productSlug={product.slug}
          canWriteReview={canWriteReview}
        />
        <CompleteTheLook products={bundleProducts} />
        <RelatedProducts products={relatedProducts} />
        <RecentlyViewed excludeProductId={product.id} />
      </div>
    </>
  );
}
