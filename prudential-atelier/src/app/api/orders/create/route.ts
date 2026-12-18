import { NextRequest, NextResponse } from "next/server";
import { PaymentGateway, PaymentStatus, Prisma, ShippingQuoteStatus } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { INTERACTIVE_TX } from "@/lib/prisma-tx";
import { CouponUnavailableError, reserveCouponUsage, validateCoupon } from "@/lib/coupon";
import { expireStaleCheckoutReservationsForActor } from "@/lib/checkout-reservations";
import { retireReplacedOrder } from "@/lib/checkout-replace";
import { generateOrderNumber } from "@/lib/order-number";
import {
  clampRedemption,
  getMinRedemptionPoints,
  getPointRateNGN,
  InsufficientPointsError,
  reservePoints,
} from "@/lib/points";
import { generatePaymentReference } from "@/lib/payments/index";
import { getSupportedGateways } from "@/lib/payments/config";
import { notifyNewOrder } from "@/lib/notifications";
import { orderCreateBodySchema, type AddressInput } from "@/validations/order";
import { resolveCheckoutShipping } from "@/lib/shipping/resolve-selection";
import { resolveDestinationBand } from "@/lib/shipping/destination";
import { generateCollectionCode } from "@/lib/shipping/collection";
import { getLockedFx, lockForeignTotals, ratesFromLockedFx } from "@/lib/fx";
import { effectiveUnitNGN, overrideOrConvertWithOption, resolveCurrencyOverride } from "@/lib/pricing";
import type { CartParcelLine } from "@/lib/shipping/options";
import { fulfillPaidOrder } from "@/lib/order-payment";
import {
  customLinesReturnable,
  fulfilmentKindForLines,
  isCustomLine,
  maxCustomLeadDays,
  parseSnapshot,
  type MeasurementSnapshotEntry,
  type TypedMeasurement,
} from "@/lib/custom-size";
import { resolveCustomCheckoutLine, syncProfileFromSnapshots } from "@/lib/custom-order-line";
import { logServerError } from "@/lib/logger";
import { createLegalTermsSnapshot } from "@/lib/legal-tokens";
import { sanitizeAttribution } from "@/lib/analytics/attribution";
import { assertChosenOption } from "@/lib/product-options";
import { firstUnorderableProduct } from "@/lib/product-orderability-db";
import { ensureSalesCurrent } from "@/lib/sales";

function snapshotFromAddress(a: AddressInput) {
  return {
    firstName: a.firstName,
    lastName: a.lastName,
    line1: a.line1,
    line2: a.line2,
    city: a.city,
    state: a.state,
    country: a.country,
    postalCode: a.postalCode,
    phone: a.phone,
  };
}

export async function POST(req: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id ?? null;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = orderCreateBodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const data = parsed.data;
  const shippingOptionId = data.shippingOptionId || data.shippingZoneId;
  if (!shippingOptionId) {
    return NextResponse.json({ error: "Choose a shipping method" }, { status: 400 });
  }

  if (!userId) {
    if (!data.guestEmail?.trim()) {
      return NextResponse.json({ error: "guestEmail is required for guest checkout" }, { status: 400 });
    }
    if (!data.cartLines?.length) {
      return NextResponse.json({ error: "cartLines required for guest checkout" }, { status: 400 });
    }
  }

  if (userId && data.addressId && data.address) {
    return NextResponse.json({ error: "Provide either addressId or address, not both" }, { status: 400 });
  }

  type Line = {
    productId: string;
    variantId: string | null;
    quantity: number;
    size: string;
    color?: string;
    colorHex?: string;
    colorId?: string;
    unitPrice: number;
    unitUsd: number;
    unitGbp: number;
    category: string;
    productName: string;
    parcel: CartParcelLine;
    sizeMode: "STANDARD" | "CUSTOM";
    measurements?: MeasurementSnapshotEntry[];
    typedUnit?: string;
    surchargeNGN: number;
    customLeadTimeDays?: number | null;
    customReturnable?: boolean | null;
    optionId: string | null;
    optionLabel: string | null;
    optionAdjustmentNGN: number;
  };

  function lineFromVariant(params: {
    productId: string;
    variant: {
      id: string;
      size: string;
      priceNGN: number;
      salePriceNGN: number | null;
      priceUSD: number | null;
      priceGBP: number | null;
      weightKg: number | null;
      lengthCm: number | null;
      widthCm: number | null;
      heightCm: number | null;
    };
    product: {
      name: string;
      category: string;
      isOnSale: boolean;
      priceUSD: number | null;
      priceGBP: number | null;
      defaultWeightKg: number | null;
      defaultLengthCm: number | null;
      defaultWidthCm: number | null;
      defaultHeightCm: number | null;
    };
    quantity: number;
    color?: string;
    colorHex?: string;
    colorId?: string;
    optionId?: string | null;
    optionLabel?: string | null;
    optionAdjustmentNGN?: number;
    fx: Awaited<ReturnType<typeof getLockedFx>>;
  }): Line {
    const adj = params.optionAdjustmentNGN ?? 0;
    const unit = effectiveUnitNGN(params.variant, params.product.isOnSale, adj);
    const overrideUsd = resolveCurrencyOverride("USD", params.variant, params.product);
    const overrideGbp = resolveCurrencyOverride("GBP", params.variant, params.product);
    const rates = ratesFromLockedFx(params.fx);
    return {
      productId: params.productId,
      variantId: params.variant.id,
      quantity: params.quantity,
      size: params.variant.size,
      color: params.color,
      colorHex: params.colorHex,
      colorId: params.colorId,
      unitPrice: unit,
      unitUsd: overrideOrConvertWithOption(unit, "USD", overrideUsd, rates, adj),
      unitGbp: overrideOrConvertWithOption(unit, "GBP", overrideGbp, rates, adj),
      category: params.product.category,
      productName: params.product.name,
      parcel: {
        quantity: params.quantity,
        variant: {
          weightKg: params.variant.weightKg ?? undefined,
          lengthCm: params.variant.lengthCm ?? undefined,
          widthCm: params.variant.widthCm ?? undefined,
          heightCm: params.variant.heightCm ?? undefined,
        },
        product: {
          weightKg: params.product.defaultWeightKg ?? undefined,
          lengthCm: params.product.defaultLengthCm ?? undefined,
          widthCm: params.product.defaultWidthCm ?? undefined,
          heightCm: params.product.defaultHeightCm ?? undefined,
        },
      },
      sizeMode: "STANDARD",
      surchargeNGN: 0,
      optionId: params.optionId ?? null,
      optionLabel: params.optionLabel ?? null,
      optionAdjustmentNGN: params.optionAdjustmentNGN ?? 0,
    };
  }

  // A sale that started or ended a moment ago must be priced right before we charge.
  await ensureSalesCurrent({ force: true });
  const fx = await getLockedFx();
  const lines: Line[] = [];

  const productPriceSelect = {
    id: true,
    name: true,
    category: true,
    isOnSale: true,
    priceUSD: true,
    priceGBP: true,
    defaultWeightKg: true,
    defaultLengthCm: true,
    defaultWidthCm: true,
    defaultHeightCm: true,
  } as const;

  if (userId) {
    const cartItems = await prisma.cartItem.findMany({
      where: { userId },
      include: {
        product: { select: productPriceSelect },
        variant: true,
        color: true,
        option: { include: { group: true } },
      },
    });

    if (!cartItems.length) {
      return NextResponse.json({ error: "Your bag is empty" }, { status: 400 });
    }

    for (const ci of cartItems) {
      if (isCustomLine(ci.sizeMode)) {
        const resolved = await resolveCustomCheckoutLine({
          productId: ci.productId,
          quantity: ci.quantity,
          measurements: parseSnapshot(ci.measurements).map((e) => ({
            key: e.key,
            value: e.typedValue,
            unit: e.typedUnit,
          })),
          color: ci.color?.name,
          colorHex: ci.color?.hex,
          colorId: ci.colorId ?? undefined,
          optionId: ci.optionId,
          fx,
        });
        if (!resolved.ok) {
          return NextResponse.json({ error: resolved.error }, { status: resolved.status });
        }
        lines.push(resolved.line);
        continue;
      }
      if (!ci.variant) {
        return NextResponse.json({ error: "Invalid cart item" }, { status: 400 });
      }
      const chosen = assertChosenOption({
        group: ci.option
          ? {
              isRequired: ci.option.group.isRequired,
              includeInSku: ci.option.group.includeInSku,
              label: ci.option.group.label,
              options: [
                {
                  id: ci.option.id,
                  label: ci.option.label,
                  priceAdjustmentNGN: ci.option.priceAdjustmentNGN,
                  isDefault: ci.option.isDefault,
                  skuPart: ci.option.skuPart,
                },
              ],
            }
          : (
              await prisma.productOptionGroup.findUnique({
                where: { productId: ci.productId },
                include: { options: { orderBy: { sortOrder: "asc" } } },
              })
            ),
        optionId: ci.optionId,
      });
      if (!chosen.ok) {
        return NextResponse.json({ error: chosen.error }, { status: 400 });
      }
      lines.push(
        lineFromVariant({
          productId: ci.productId,
          variant: ci.variant,
          product: ci.product,
          quantity: ci.quantity,
          color: ci.color?.name,
          colorHex: ci.color?.hex,
          colorId: ci.colorId ?? undefined,
          optionId: chosen.chosen?.optionId ?? null,
          optionLabel: chosen.chosen?.label ?? null,
          optionAdjustmentNGN: chosen.chosen?.priceAdjustmentNGN ?? 0,
          fx,
        }),
      );
    }
  } else {
    const guestLines = data.cartLines ?? [];
    for (const gl of guestLines) {
      if (gl.sizeMode === "CUSTOM") {
        const resolved = await resolveCustomCheckoutLine({
          productId: gl.productId,
          quantity: gl.quantity,
          measurements: (gl.measurements ?? []) as TypedMeasurement[],
          color: gl.color,
          colorHex: gl.colorHex,
          colorId: gl.colorId,
          optionId: gl.optionId,
          fx,
        });
        if (!resolved.ok) {
          return NextResponse.json({ error: resolved.error }, { status: resolved.status });
        }
        lines.push(resolved.line);
        continue;
      }
      if (!gl.variantId) {
        return NextResponse.json({ error: "Invalid cart item" }, { status: 400 });
      }
      const variant = await prisma.productVariant.findUnique({
        where: { id: gl.variantId },
        include: { product: { select: productPriceSelect } },
      });
      if (!variant || variant.productId !== gl.productId) {
        return NextResponse.json({ error: "Invalid cart item" }, { status: 400 });
      }
      const group = await prisma.productOptionGroup.findUnique({
        where: { productId: gl.productId },
        include: { options: { orderBy: { sortOrder: "asc" } } },
      });
      const chosen = assertChosenOption({ group, optionId: gl.optionId });
      if (!chosen.ok) {
        return NextResponse.json({ error: chosen.error }, { status: 400 });
      }
      lines.push(
        lineFromVariant({
          productId: gl.productId,
          variant,
          product: variant.product,
          quantity: gl.quantity,
          color: gl.color,
          colorHex: gl.colorHex,
          colorId: gl.colorId,
          optionId: chosen.chosen?.optionId ?? null,
          optionLabel: chosen.chosen?.label ?? null,
          optionAdjustmentNGN: chosen.chosen?.priceAdjustmentNGN ?? 0,
          fx,
        }),
      );
    }
  }

  // Nothing unpublished, or with no size to order, can be bought — even if it
  // was added to a bag before it was withdrawn, or posted by id.
  const unorderable = await firstUnorderableProduct(lines.map((l) => l.productId));
  if (unorderable) {
    return NextResponse.json({ error: unorderable.error, productId: unorderable.productId }, { status: 409 });
  }

  const hasCustom = lines.some((l) => isCustomLine(l.sizeMode));
  const customReturnable = customLinesReturnable(lines);
  if (hasCustom && !customReturnable && !data.customReturnConsent) {
    return NextResponse.json(
      { error: "Please confirm you understand custom pieces cannot be returned" },
      { status: 400 },
    );
  }

  const subtotalNGN = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);

  const emailForCoupon = (userId ? session?.user?.email : data.guestEmail)?.trim().toLowerCase() ?? "";
  if (!emailForCoupon) {
    return NextResponse.json({ error: "Email required for checkout" }, { status: 400 });
  }

  await expireStaleCheckoutReservationsForActor({ userId, email: emailForCoupon });

  // Before the coupon and points are checked: the order she is replacing may be holding them.
  if (data.replaces) {
    const old = await retireReplacedOrder({ ...data.replaces, userId });
    if (old.state === "paid") {
      return NextResponse.json(
        { error: "Your first order is already paid", code: "ALREADY_PAID", orderNumber: old.orderNumber },
        { status: 409 },
      );
    }
    if (old.state === "unknown") {
      return NextResponse.json(
        { error: "We could not check your first payment just now. Please try again in a moment." },
        { status: 503 },
      );
    }
  }

  const isPickupOption = shippingOptionId.startsWith("pickup:");

  let resolvedAddress: AddressInput | null = null;
  let addressSnapshot: Record<string, unknown> | null = null;

  if (data.addressId) {
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const addr = await prisma.address.findFirst({
      where: { id: data.addressId, userId },
    });
    if (!addr) {
      return NextResponse.json({ error: "Address not found" }, { status: 404 });
    }
    resolvedAddress = {
      firstName: addr.firstName,
      lastName: addr.lastName,
      phone: addr.phone,
      line1: addr.street,
      line2: addr.addressLine2 ?? undefined,
      city: addr.city,
      state: addr.state,
      postalCode: addr.postalCode ?? undefined,
      country: addr.country,
      saveAddress: false,
    };
    addressSnapshot = {
      firstName: addr.firstName,
      lastName: addr.lastName,
      line1: addr.street,
      line2: addr.addressLine2,
      city: addr.city,
      state: addr.state,
      country: addr.country,
      postalCode: addr.postalCode,
      phone: addr.phone,
    };
  } else if (data.address) {
    resolvedAddress = data.address;
    addressSnapshot = snapshotFromAddress(resolvedAddress);
  } else if (isPickupOption && data.pickupContact) {
    resolvedAddress = {
      firstName: data.pickupContact.firstName,
      lastName: data.pickupContact.lastName,
      phone: data.pickupContact.phone,
      line1: "Collection",
      city: data.pickupContact.city || "Lagos",
      state: data.pickupContact.state || "Lagos",
      country: data.pickupContact.country || "NG",
      saveAddress: false,
    };
    addressSnapshot = {
      firstName: data.pickupContact.firstName,
      lastName: data.pickupContact.lastName,
      phone: data.pickupContact.phone,
      pickup: true,
      country: data.pickupContact.country || "NG",
      state: data.pickupContact.state || "Lagos",
      city: data.pickupContact.city || "Lagos",
    };
  }

  const destCountry = resolvedAddress?.country ?? data.pickupContact?.country ?? "NG";
  const destState = resolvedAddress?.state ?? data.pickupContact?.state ?? (isPickupOption ? "Lagos" : "");
  const destCity = resolvedAddress?.city ?? data.pickupContact?.city ?? "";

  if (!isPickupOption && !resolvedAddress) {
    return NextResponse.json({ error: "Delivery address is required" }, { status: 400 });
  }

  let discountNGN = 0;
  let couponId: string | undefined;
  let couponCode: string | undefined;
  let isFreeShippingCoupon = false;

  if (data.couponCode?.trim()) {
    const couponResult = await validateCoupon(
      data.couponCode,
      subtotalNGN,
      emailForCoupon,
      userId,
      lines.map((l) => ({
        priceNGN: l.unitPrice,
        quantity: l.quantity,
        category: l.category,
      })),
    );
    if (!couponResult.valid) {
      return NextResponse.json({ error: couponResult.error ?? "Invalid coupon" }, { status: 400 });
    }
    discountNGN = couponResult.discountNGN;
    isFreeShippingCoupon = couponResult.isFreeShipping;
    couponId = couponResult.coupon?.id;
    couponCode = couponResult.coupon?.code;
  }

  const shippingResolved = await resolveCheckoutShipping({
    optionId: shippingOptionId,
    destination: {
      country: destCountry,
      state: destState,
      city: destCity,
    },
    subtotalNGN,
    lines: lines.map((l) => l.parcel),
    isFreeShippingCoupon,
  });

  if (!shippingResolved.ok) {
    return NextResponse.json({ error: shippingResolved.error }, { status: 400 });
  }

  const ship = shippingResolved.shipping;

  if (ship.requiresAddress && !resolvedAddress) {
    return NextResponse.json({ error: "A free-text address cannot be priced — choose country and state" }, { status: 400 });
  }

  // Outside Lagos she may collect from the courier's office; same rate, no house address.
  const dispatchOffice = data.dispatchOffice?.trim() || null;
  if (dispatchOffice) {
    const band = resolveDestinationBand({ country: destCountry, state: destState, city: destCity });
    if (band !== "NIGERIA") {
      return NextResponse.json({ error: "Dispatch office pickup is only for orders outside Lagos, within Nigeria." }, { status: 400 });
    }
    addressSnapshot = { ...(addressSnapshot ?? {}), dispatchPickup: true, dispatchOffice };
  }

  if (ship.requiresConsent) {
    if (!data.shippingConsent) {
      return NextResponse.json({ error: "Please confirm you understand shipping will be quoted separately" }, { status: 400 });
    }
  }

  const shippingAfterCoupon = ship.shippingAmount;

  const pointRate = await getPointRateNGN();
  const minRedemption = await getMinRedemptionPoints();
  const requestedPoints = data.pointsToRedeem ?? 0;
  let pointsUsed = 0;
  let pointsDiscNGN = 0;

  if (requestedPoints > 0) {
    if (!userId) {
      return NextResponse.json({ error: "Must be logged in to use points" }, { status: 400 });
    }
    if (requestedPoints < minRedemption) {
      return NextResponse.json(
        { error: `Minimum redemption is ${minRedemption} points` },
        { status: 400 },
      );
    }
    const u = await prisma.user.findUnique({
      where: { id: userId },
      select: { pointsBalance: true },
    });
    if (!u || u.pointsBalance < requestedPoints) {
      return NextResponse.json({ error: "Insufficient points" }, { status: 400 });
    }
    const clamped = clampRedemption({
      requested: requestedPoints,
      availablePoints: u.pointsBalance,
      subtotalNGN,
      discountNGN,
      rateNGN: pointRate,
      minRedemption,
    });
    pointsUsed = clamped.points;
    pointsDiscNGN = clamped.valueNGN;
  }

  const trueTotalNGN = Math.max(0, subtotalNGN + shippingAfterCoupon - discountNGN);
  const outstandingNGN = Math.max(0, Math.round((trueTotalNGN - pointsDiscNGN) * 100) / 100);

  const gatewayMap: Record<string, PaymentGateway> = {
    PAYSTACK: PaymentGateway.PAYSTACK,
    FLUTTERWAVE: PaymentGateway.FLUTTERWAVE,
    STRIPE: PaymentGateway.STRIPE,
    MONNIFY: PaymentGateway.MONNIFY,
    ROLLAPAY: PaymentGateway.ROLLAPAY,
    BANK_TRANSFER: PaymentGateway.BANK_TRANSFER,
  };

  let paymentGateway: PaymentGateway | null = null;
  if (outstandingNGN > 0.01) {
    if (!data.gateway) {
      return NextResponse.json({ error: "Choose a payment method" }, { status: 400 });
    }
    paymentGateway = gatewayMap[data.gateway] ?? null;
    const offered = await getSupportedGateways(data.currency, "RTW");
    if (!offered.includes(data.gateway)) {
      return NextResponse.json({ error: "That payment method is not available for this currency" }, { status: 400 });
    }
  }
  const paymentRef =
    data.paymentRef && /^PA-ORDER-/i.test(data.paymentRef)
      ? data.paymentRef
      : generatePaymentReference("ORDER");

  const itemUsd = lines.reduce((s, l) => s + l.unitUsd * l.quantity, 0);
  const itemGbp = lines.reduce((s, l) => s + l.unitGbp * l.quantity, 0);
  const extrasNGN = shippingAfterCoupon - discountNGN;
  const lockedForeign = lockForeignTotals({ itemUsd, itemGbp, extrasNGN, fx });
  const orderNumber = generateOrderNumber();
  const collectionCode = ship.kind === "PICKUP" ? generateCollectionCode() : null;
  const consentAt = ship.requiresConsent ? new Date() : null;
  const consentText = ship.requiresConsent ? (data.shippingConsentText?.trim() || ship.consentText) : null;
  const legalTerms = await createLegalTermsSnapshot();

  try {
    const order = await prisma.$transaction(async (tx) => {
      const orderRow = await tx.order.create({
        data: {
          orderNumber,
          userId,
          guestEmail: userId ? null : data.guestEmail?.trim().toLowerCase() ?? null,
          guestName: userId ? null : data.guestName ?? null,
          guestPhone: userId ? null : data.guestPhone ?? null,
          subtotal: subtotalNGN,
          shippingAmount: shippingAfterCoupon,
          discount: discountNGN,
          pointsDiscountNGN: pointsDiscNGN,
          pointsUsed,
          pointsRateLocked: pointsUsed > 0 ? pointRate : null,
          total: trueTotalNGN,
          currency: data.currency,
          addressSnapshot: (addressSnapshot ?? undefined) as Prisma.InputJsonValue | undefined,
          shippingMethodId: ship.methodId,
          shippingMethodKind: ship.kind,
          lagosLocationId: ship.lagosLocationId,
          pickupLocationId: ship.pickupLocationId,
          shippingQuoteStatus: ship.quoteStatus,
          shippingQuoteLocked: ship.quoteLocked as Prisma.InputJsonValue | undefined,
          shippingConsentAt: consentAt,
          shippingConsentText: consentText,
          ...{
            legalTermsVersion: legalTerms.version,
            legalTermsSnapshot: legalTerms as Prisma.InputJsonValue,
          },
          preferredContactMethod: ship.requiresConsent ? (data.preferredContactMethod ?? null) : null,
          collectionCode,
          fxRateLocked: fx.rate,
          fxGbpRateLocked: fx.gbpRate,
          fxRateSource: fx.source,
          fxRateFetchedAt: fx.fetchedAt,
          fxRateStale: fx.stale,
          fxUsdAmountLocked: lockedForeign.fxUsdAmountLocked,
          fxGbpAmountLocked: lockedForeign.fxGbpAmountLocked,
          amountPaid: 0,
          balance: trueTotalNGN,
          couponId,
          couponCode: couponCode ?? null,
          paymentGateway,
          paymentRef,
          paymentStatus: PaymentStatus.PENDING,
          notes: data.notes ?? null,
          isGift: data.isGift ?? false,
          giftMessage: data.giftMessage ?? null,
          fulfilmentKind: fulfilmentKindForLines(lines.map((l) => l.sizeMode)),
          guestCustom: !userId && hasCustom,
          customLeadTimeDays: maxCustomLeadDays(lines),
          customReturnable,
          attribution: (sanitizeAttribution(data.attribution) ?? undefined) as Prisma.InputJsonValue | undefined,
        },
      });

      for (const line of lines) {
        const lineTotal = line.unitPrice * line.quantity;
        await tx.orderItem.create({
          data: {
            orderId: orderRow.id,
            productId: line.productId,
            variantId: line.variantId,
            quantity: line.quantity,
            size: line.size,
            color: line.color ?? null,
            colorHex: line.colorHex ?? null,
            price: line.unitPrice,
            lineTotal,
            sizeMode: line.sizeMode,
            measurements: line.measurements
              ? (line.measurements as unknown as Prisma.InputJsonValue)
              : undefined,
            typedUnit: line.typedUnit ?? null,
            surchargeNGN: line.surchargeNGN,
            customLeadTimeDays: line.customLeadTimeDays ?? null,
            customReturnable: line.customReturnable ?? null,
            optionId: line.optionId,
            optionLabel: line.optionLabel,
            optionAdjustmentNGN: line.optionAdjustmentNGN,
          },
        });
      }

      if (couponId) {
        await reserveCouponUsage(tx, {
          couponId,
          userId,
          email: emailForCoupon,
          orderId: orderRow.id,
        });
      }

      if (pointsUsed > 0 && userId) {
        await reservePoints(userId, pointsUsed, orderRow.id, tx, pointRate);
      }

      return orderRow;
    }, INTERACTIVE_TX);

    if (userId && data.address?.saveAddress && data.address && !isPickupOption && !dispatchOffice) {
      await prisma.address.create({
        data: {
          userId,
          firstName: resolvedAddress!.firstName,
          lastName: resolvedAddress!.lastName,
          phone: resolvedAddress!.phone,
          street: resolvedAddress!.line1,
          addressLine2: resolvedAddress!.line2 ?? null,
          postalCode: resolvedAddress!.postalCode ?? null,
          city: resolvedAddress!.city,
          state: resolvedAddress!.state,
          country: resolvedAddress!.country,
          isDefault: false,
        },
      });
    }

    void notifyNewOrder({
      ...order,
      guestCustom: !userId && hasCustom,
    });

    if (userId) {
      const snaps = lines.flatMap((l) => l.measurements ?? []);
      void syncProfileFromSnapshots(userId, snaps).catch((e) =>
        console.warn("[orders/create] measurement profile", e),
      );
    }

    const paidWithPoints = outstandingNGN <= 0.01;
    if (paidWithPoints) {
      await fulfillPaidOrder({
        orderId: order.id,
        paymentRef: order.paymentRef ?? order.orderNumber,
      });
    }

    return NextResponse.json({
      orderId: order.id,
      orderNumber: order.orderNumber,
      totalNGN: order.total,
      outstandingNGN,
      paidWithPoints,
      currency: data.currency,
      paymentRef: order.paymentRef,
      shippingQuoteStatus: order.shippingQuoteStatus,
      collectionCode: order.collectionCode,
      fxRateLocked: order.fxRateLocked,
      fxRateStale: order.fxRateStale,
      quotePending: order.shippingQuoteStatus === ShippingQuoteStatus.QUOTE_PENDING,
    });
  } catch (e) {
    if (e instanceof InsufficientPointsError) {
      return NextResponse.json({ error: "Insufficient points" }, { status: 400 });
    }
    if (e instanceof CouponUnavailableError) {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }
    await logServerError({ errorType: "ORDER_CREATE", error: e });
    return NextResponse.json({ error: "Could not create order" }, { status: 500 });
  }
}
