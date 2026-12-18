import { z } from "zod";

export const addressSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().min(7),
  line1: z.string().min(3),
  line2: z.string().optional(),
  city: z.string().min(1),
  state: z.string().min(1),
  postalCode: z.string().optional(),
  country: z.string().length(2).default("NG"),
  saveAddress: z.boolean().optional().default(false),
});

/** An address kept in her account: what she calls it, and whether checkout uses it first. */
export const savedAddressSchema = addressSchema.extend({
  label: z.string().trim().max(40).nullable().optional(),
  isDefault: z.boolean().optional(),
});

/** Pickup still needs a name and phone. Street is skipped. */
export const pickupContactSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().min(7),
  country: z.string().length(2).default("NG"),
  state: z.string().optional(),
  city: z.string().optional(),
});

export const checkoutSchema = z.object({
  addressId: z.string().optional(),
  address: addressSchema.optional(),
  pickupContact: pickupContactSchema.optional(),
  /** Outside Lagos: she collects from the courier's office in her city instead of home delivery. */
  dispatchOffice: z.string().trim().min(2).max(160).optional(),
  shippingOptionId: z.string().min(1),
  /** @deprecated Slice K — use shippingOptionId */
  shippingZoneId: z.string().optional(),
  notes: z.string().max(500).optional(),
  isGift: z.boolean().optional().default(false),
  giftMessage: z.string().max(200).optional(),
  currency: z.enum(["NGN", "USD", "GBP"]),
  gateway: z.enum(["PAYSTACK", "FLUTTERWAVE", "STRIPE", "MONNIFY", "ROLLAPAY", "BANK_TRANSFER"]).optional(),
  couponCode: z.string().optional(),
  pointsToRedeem: z.number().int().min(0).optional().default(0),
  guestEmail: z.string().email().optional(),
  guestName: z.string().optional(),
  guestPhone: z.string().optional(),
  shippingConsent: z.boolean().optional(),
  shippingConsentText: z.string().optional(),
  customReturnConsent: z.boolean().optional(),
  preferredContactMethod: z.enum(["WHATSAPP", "CALL", "EMAIL"]).optional(),
  paymentRef: z.string().regex(/^PA-ORDER-[A-Z0-9-]+$/i).optional(),
  attribution: z
    .object({
      source: z.string().max(80).optional(),
      medium: z.string().max(80).optional(),
      campaign: z.string().max(120).optional(),
      content: z.string().max(120).optional(),
      referrer: z.string().max(120).optional(),
      landingPath: z.string().max(200).optional(),
    })
    .optional(),
});

export const guestCartLineSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1).optional().nullable(),
  quantity: z.number().int().positive(),
  size: z.string().min(1).optional(),
  color: z.string().optional(),
  colorHex: z.string().optional(),
  colorId: z.string().optional(),
  sizeMode: z.enum(["STANDARD", "CUSTOM"]).optional().default("STANDARD"),
  measurements: z
    .array(
      z.object({
        key: z.string().min(1),
        value: z.number(),
        unit: z.enum(["cm", "in"]),
      }),
    )
    .optional(),
  typedUnit: z.enum(["cm", "in"]).optional(),
  optionId: z.string().min(1).optional().nullable(),
});

export const orderCreateBodySchema = checkoutSchema.extend({
  cartLines: z.array(guestCartLineSchema).optional(),
  /** The unpaid order this same checkout placed before she changed her bag or delivery. */
  replaces: z.object({ orderId: z.string().min(1).max(60), guestEmail: z.string().max(200).optional() }).optional(),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type AddressInput = z.infer<typeof addressSchema>;
export type OrderCreateBody = z.infer<typeof orderCreateBodySchema>;
