import { Prisma, SizeMode } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PUBLIC_PRODUCT_WHERE } from "@/lib/product-visibility";
import { firstUnorderableProduct } from "@/lib/product-orderability-db";
import {
  cartLineKey,
  customSurchargeNGN,
  isCustomLine,
  resolveCustomPolicy,
  standardVariants,
  validateCustomMeasurements,
  type TypedMeasurement,
} from "@/lib/custom-size";
import { getCustomGlobals } from "@/lib/custom-settings";
import { effectiveUnitNGN } from "@/lib/pricing";
import { assertCustomLineAllowed } from "@/lib/custom-availability";
import { logServerError } from "@/lib/logger";
import { assertChosenOption, fieldsForOption } from "@/lib/product-options";
import type { MeasurementFieldDef } from "@/lib/custom-size";
import { ensureSalesCurrent } from "@/lib/sales";

function isMissingCartUserError(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2003") {
    return false;
  }
  return String(error.meta?.field_name ?? "").includes("userId");
}

export type CartLineInput = {
  productId: string;
  variantId?: string | null;
  colorId?: string | null;
  quantity: number;
  sizeMode?: SizeMode | "STANDARD" | "CUSTOM";
  measurements?: TypedMeasurement[];
  typedUnit?: string | null;
  optionId?: string | null;
  joining?: boolean;
};

const cartInclude = {
  product: {
    select: {
      id: true,
      name: true,
      slug: true,
      category: true,
      isOnSale: true,
      priceNGN: true,
      priceUSD: true,
      priceGBP: true,
      customOffered: true,
      customSurchargeKind: true,
      customSurchargeValue: true,
      customLeadTimeDays: true,
      customReturnable: true,
      images: { where: { isPrimary: true }, take: 1 },
      variants: {
        orderBy: { priceNGN: "asc" as const },
        take: 1,
        select: {
          priceNGN: true,
          salePriceNGN: true,
          priceUSD: true,
          priceGBP: true,
        },
      },
    },
  },
  variant: true,
  color: true,
  option: true,
} as const;

type AddLineResult =
  | { ok: true; cartItem: Prisma.CartItemGetPayload<{ include: typeof cartInclude }> }
  | { ok: false; status: number; error: string };

/**
 * The signed-in bag. A piece withdrawn since it was added is taken out (and
 * named, so the bag can say so) rather than shown: checkout refuses it anyway,
 * and a hidden line she cannot remove would block her checkout.
 */
export async function listCartLines(userId: string) {
  await ensureSalesCurrent();
  const withdrawn = await prisma.cartItem.findMany({
    where: { userId, product: { isPublished: false } },
    select: { id: true, product: { select: { name: true } } },
  });
  if (withdrawn.length) {
    await prisma.cartItem.deleteMany({ where: { id: { in: withdrawn.map((w) => w.id) } } });
  }
  const items = await prisma.cartItem.findMany({
    where: { userId },
    include: cartInclude,
    // The order she added them, so a piece never jumps when she changes it.
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return { items, removed: Array.from(new Set(withdrawn.map((w) => w.product.name))) };
}

const NO_LONGER_AVAILABLE = { ok: false as const, status: 409, error: "This piece is no longer available." };

async function isWithdrawn(productId: string): Promise<boolean> {
  const live = await prisma.product.findFirst({ where: { id: productId, ...PUBLIC_PRODUCT_WHERE }, select: { id: true } });
  return !live;
}

const optionGroupInclude = {
  include: {
    options: {
      orderBy: { sortOrder: "asc" as const },
      include: {
        measurementFields: { include: { field: true }, orderBy: { sortOrder: "asc" as const } },
      },
    },
  },
} as const;

function optionFields(option: {
  measurementFields: Array<{
    required: boolean;
    sortOrder: number;
    field: {
      key: string;
      label: string;
      helpText: string | null;
      minCm: number | null;
      maxCm: number | null;
    };
  }>;
}): MeasurementFieldDef[] {
  return option.measurementFields.map((pm) => ({
    key: pm.field.key,
    label: pm.field.label,
    helpText: pm.field.helpText,
    minCm: pm.field.minCm,
    maxCm: pm.field.maxCm,
    required: pm.required,
    sortOrder: pm.sortOrder,
  }));
}

export async function addCartLine(
  userId: string,
  input: CartLineInput,
  retried = false,
): Promise<AddLineResult> {
  await ensureSalesCurrent();
  const colorIdNorm = input.colorId?.trim() ? input.colorId : null;
  const quantity = Math.max(1, Math.floor(input.quantity));
  const sizeMode: SizeMode = input.sizeMode === "CUSTOM" ? "CUSTOM" : "STANDARD";

  const product = await prisma.product.findUnique({
    where: { id: input.productId },
    include: { optionGroup: optionGroupInclude },
  });
  if (!product) {
    return { ok: false as const, status: 404, error: "Product not found" };
  }
  const unorderable = await firstUnorderableProduct([product.id]);
  if (unorderable) {
    return { ok: false as const, status: 409, error: unorderable.error };
  }
  const chosen = assertChosenOption({
    group: product.optionGroup,
    optionId: input.optionId,
  });
  if (!chosen.ok) {
    return { ok: false as const, status: 400, error: chosen.error };
  }
  const optionId = chosen.chosen?.optionId ?? null;

  if (sizeMode === "CUSTOM") {
    return addCustomLine(userId, input, colorIdNorm, quantity, optionId, product.optionGroup);
  }

  const variantId = input.variantId?.trim();
  if (!variantId) {
    return { ok: false as const, status: 400, error: "Invalid variant" };
  }

  const variant = await prisma.productVariant.findUnique({
    where: { id: variantId },
    select: { id: true, productId: true, size: true },
  });

  if (!variant || variant.productId !== input.productId) {
    return { ok: false as const, status: 400, error: "Invalid variant" };
  }
  if (variant.size.trim().toLowerCase() === "custom") {
    return { ok: false as const, status: 400, error: "Use made-to-measure on the product page" };
  }

  const lineKey = cartLineKey({
    sizeMode: "STANDARD",
    productId: input.productId,
    variantId,
    colorId: colorIdNorm,
    optionId,
  });
  const existing = await prisma.cartItem.findFirst({
    where: { userId, lineKey },
  });

  try {
    if (existing) {
      const nextQty = input.joining ? Math.max(existing.quantity, quantity) : existing.quantity + quantity;
      const cartItem = await prisma.cartItem.update({
        where: { id: existing.id },
        data: { quantity: nextQty, variantId, sizeMode: "STANDARD", optionId },
        include: cartInclude,
      });
      return { ok: true as const, cartItem };
    }

    const cartItem = await prisma.cartItem.create({
      data: {
        userId,
        productId: input.productId,
        variantId,
        colorId: colorIdNorm,
        quantity,
        sizeMode: "STANDARD",
        optionId,
        lineKey,
      },
      include: cartInclude,
    });
    return { ok: true as const, cartItem };
  } catch (error) {
    if (isMissingCartUserError(error)) {
      return { ok: false as const, status: 401, error: "Please sign in again." };
    }
    // Two presses at the same moment: the other one made the line, so add to it.
    if (!retried && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return addCartLine(userId, input, true);
    }
    await logServerError({ errorType: "CART_ADD_LINE", error });
    return { ok: false as const, status: 400, error: "Could not add to bag." };
  }
}

async function addCustomLine(
  userId: string,
  input: CartLineInput,
  colorIdNorm: string | null,
  quantity: number,
  optionId: string | null,
  optionGroup: {
    options: Array<{
      id: string;
      priceAdjustmentNGN: number;
      measurementFields: Array<{
        required: boolean;
        sortOrder: number;
        field: {
          key: string;
          label: string;
          helpText: string | null;
          minCm: number | null;
          maxCm: number | null;
        };
      }>;
    }>;
  } | null,
) {
  const product = await prisma.product.findUnique({
    where: { id: input.productId },
    include: {
      measurementFields: { include: { field: true }, orderBy: { sortOrder: "asc" } },
      variants: { orderBy: { priceNGN: "asc" } },
    },
  });
  const allowed = await assertCustomLineAllowed(input.productId);
  if (!allowed.ok) {
    return { ok: false as const, status: allowed.status, error: allowed.error };
  }
  if (!product) {
    return { ok: false as const, status: 404, error: "Product not found" };
  }
  const productFields = product.measurementFields.map((pm) => ({
    key: pm.field.key,
    label: pm.field.label,
    helpText: pm.field.helpText,
    minCm: pm.field.minCm,
    maxCm: pm.field.maxCm,
    required: pm.required,
    sortOrder: pm.sortOrder,
  }));
  const overrides = (optionGroup?.options ?? []).map((o) => ({
    optionId: o.id,
    fields: optionFields(o),
  }));
  const fields = fieldsForOption(productFields, overrides, optionId);
  if (!fields.length) {
    return { ok: false as const, status: 400, error: "No measurements are configured for this piece" };
  }
  const checked = validateCustomMeasurements(fields, input.measurements ?? []);
  if (!checked.ok) {
    return { ok: false as const, status: 400, error: checked.errors[0]?.message ?? "Check your measurements" };
  }

  const globals = await getCustomGlobals();
  const policy = resolveCustomPolicy({ product, globals });
  const pricedPool = standardVariants(product.variants);
  const cheapest = (pricedPool.length ? pricedPool : product.variants)
    .slice()
    .sort((a, b) => a.priceNGN - b.priceNGN)[0];
  const optionAdj =
    optionId != null
      ? optionGroup?.options.find((o) => o.id === optionId)?.priceAdjustmentNGN ?? 0
      : 0;
  const unit = cheapest ? effectiveUnitNGN(cheapest, product.isOnSale, optionAdj) : product.priceNGN + optionAdj;
  const surchargeNGN = customSurchargeNGN({
    unitNGN: unit,
    kind: policy.surchargeKind,
    value: policy.surchargeValue,
  });

  const lineKey = cartLineKey({
    sizeMode: "CUSTOM",
    productId: input.productId,
    colorId: colorIdNorm,
    optionId,
  });

  try {
    const existing = await prisma.cartItem.findFirst({ where: { userId, lineKey } });
    const data = {
      quantity,
      measurements: checked.snapshot as unknown as Prisma.InputJsonValue,
      typedUnit: input.typedUnit ?? checked.snapshot[0]?.typedUnit ?? "cm",
      surchargeNGN,
      sizeMode: SizeMode.CUSTOM,
      variantId: null,
      colorId: colorIdNorm,
      optionId,
    };
    if (existing) {
      const cartItem = await prisma.cartItem.update({
        where: { id: existing.id },
        data,
        include: cartInclude,
      });
      return { ok: true as const, cartItem };
    }
    const cartItem = await prisma.cartItem.create({
      data: {
        userId,
        productId: input.productId,
        lineKey,
        ...data,
      },
      include: cartInclude,
    });
    return { ok: true as const, cartItem };
  } catch (error) {
    if (isMissingCartUserError(error)) {
      return { ok: false as const, status: 401, error: "Please sign in again." };
    }
    await logServerError({ errorType: "CART_ADD_CUSTOM", error });
    return { ok: false as const, status: 400, error: "Could not add to bag." };
  }
}

export async function updateCartLineQty(userId: string, itemId: string, quantity: number) {
  const item = await prisma.cartItem.findFirst({
    where: { id: itemId, userId },
    include: { variant: true },
  });
  if (!item) return { ok: false as const, status: 404, error: "Not found" };
  if (await isWithdrawn(item.productId)) return NO_LONGER_AVAILABLE;
  const cartItem = await prisma.cartItem.update({
    where: { id: item.id },
    data: { quantity },
    include: cartInclude,
  });
  return { ok: true as const, cartItem };
}

export async function changeCartLineSize(userId: string, itemId: string, variantId: string) {
  await ensureSalesCurrent();
  const item = await prisma.cartItem.findFirst({
    where: { id: itemId, userId },
    include: { variant: true },
  });
  if (!item) return { ok: false as const, status: 404, error: "Not found" };
  if (await isWithdrawn(item.productId)) return NO_LONGER_AVAILABLE;
  if (isCustomLine(item.sizeMode)) {
    return { ok: false as const, status: 400, error: "Made-to-measure pieces keep their measurements" };
  }

  const variant = await prisma.productVariant.findUnique({
    where: { id: variantId },
    select: { id: true, productId: true, size: true },
  });
  if (!variant || variant.productId !== item.productId) {
    return { ok: false as const, status: 400, error: "Invalid size" };
  }
  if (variant.size.trim().toLowerCase() === "custom") {
    return { ok: false as const, status: 400, error: "Use made-to-measure on the product page" };
  }

  const nextQty = item.quantity;
  const lineKey = cartLineKey({
    sizeMode: "STANDARD",
    productId: item.productId,
    variantId: variant.id,
    colorId: item.colorId,
    optionId: item.optionId,
  });

  const existing = await prisma.cartItem.findFirst({
    where: { userId, lineKey, NOT: { id: item.id } },
  });

  try {
    if (existing) {
      const mergedQty = existing.quantity + nextQty;
      await prisma.$transaction([
        prisma.cartItem.update({
          where: { id: existing.id },
          data: { quantity: mergedQty, variantId: variant.id, sizeMode: "STANDARD" },
        }),
        prisma.cartItem.delete({ where: { id: item.id } }),
      ]);
      const cartItem = await prisma.cartItem.findFirst({
        where: { id: existing.id, userId },
        include: cartInclude,
      });
      if (!cartItem) return { ok: false as const, status: 404, error: "Not found" };
      return { ok: true as const, cartItem };
    }

    const cartItem = await prisma.cartItem.update({
      where: { id: item.id },
      data: { variantId: variant.id, lineKey, quantity: nextQty, sizeMode: "STANDARD" },
      include: cartInclude,
    });
    return { ok: true as const, cartItem };
  } catch (error) {
    if (isMissingCartUserError(error)) {
      return { ok: false as const, status: 401, error: "Please sign in again." };
    }
    await logServerError({ errorType: "CART_CHANGE_SIZE", error });
    return { ok: false as const, status: 400, error: "Could not change size." };
  }
}

export async function removeCartLine(userId: string, itemId: string) {
  const item = await prisma.cartItem.findFirst({
    where: { id: itemId, userId },
  });
  if (!item) return { ok: false as const, status: 404, error: "Not found" };
  await prisma.cartItem.delete({ where: { id: item.id } });
  return { ok: true as const };
}
