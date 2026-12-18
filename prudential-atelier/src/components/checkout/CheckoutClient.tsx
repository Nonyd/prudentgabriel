"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import Image from "next/image";
import Link from "next/link";
import { Check, House, ShoppingBag, Store, Truck } from "lucide-react";
import toast from "react-hot-toast";
import clsx from "clsx";
import { useBagReady } from "@/hooks/useBagReady";
import { useCartStore } from "@/store/cartStore";
import { useBagActions } from "@/hooks/useBagActions";
import { BagQtyButtons } from "@/components/cart/BagLineControls";
import { useCurrencyStore } from "@/store/currencyStore";
import type { ShopCurrency } from "@/lib/currency";
import type { AddressInput } from "@/validations/order";
import { OrderSummary } from "@/components/checkout/OrderSummary";
import { StripePayBlock } from "@/components/checkout/StripePayBlock";
import { PaymentMethodSelector, type RollaMode } from "@/components/checkout/PaymentMethodSelector";
import { useRollaPayment } from "@/components/payment/useRollaPayment";
import type { RollaPayStart } from "@/lib/payments/rollapay-start";
import { PrudentPointsPayOption } from "@/components/checkout/PrudentPointsPayOption";
import type { PaymentGatewayType } from "@/lib/payments/index";
import { formatPrice } from "@/lib/currency";
import { extrasAmountInCurrency, cartLineAmountInCurrency } from "@/lib/pricing";
import { clampRedemption } from "@/lib/points-value";
import { readJsonBody, jsonErrorMessage } from "@/lib/http/read-json";
import { Input } from "@/components/ui/Input";
import { NIGERIA_STATES } from "@/lib/geo/nigeria-states";
import { resolveDestinationBand } from "@/lib/shipping/destination";
import { COUNTRIES } from "@/lib/geo/countries";
import { CUSTOM_RETURNS_COPY } from "@/lib/custom-size";
import { readHeldAttribution } from "@/lib/analytics/attribution";
import { focusField } from "@/lib/form-errors";

interface ShipOpt {
  zoneId: string;
  zoneName: string;
  costNGN: number;
  isFree: boolean;
  estimatedDays: string;
  kind?: string;
  requiresConsent?: boolean;
  requiresAddress?: boolean;
  description?: string;
  pickupAddress?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STEPS = [
  { n: 1, label: "Bag" },
  { n: 2, label: "Delivery" },
  { n: 3, label: "Payment" },
] as const;

function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="ckc-err" role="alert">
      {message}
    </p>
  );
}

const HEADINGS = [
  { title: "Your bag", sub: "Check sizes and quantities. Nothing is charged yet." },
  { title: "Delivery", sub: "Where should we send it, and how should we reach you?" },
  { title: "Payment", sub: "Choose how to pay. You only pay once, at the end." },
] as const;

/** Saved addresses may hold a country name; prices need its two-letter code. */
function countryCode(country: string | null | undefined): string {
  const c = (country ?? "").trim();
  if (c.length === 2) return c.toUpperCase();
  return COUNTRIES.find((x) => x.name.toLowerCase() === c.toLowerCase())?.code ?? "NG";
}

function CheckoutChecking() {
  return (
    <div className="ckc-empty" aria-busy="true" role="status">
      <span className="ckc-ico">
        <ShoppingBag aria-hidden />
      </span>
      <p className="ckc-lede">Opening your bag…</p>
    </div>
  );
}

function CheckoutEmpty() {
  return (
    <div className="ckc-empty">
      <span className="ckc-ico">
        <ShoppingBag aria-hidden />
      </span>
      <h1 className="ckc-h1">Your bag is empty</h1>
      <p className="ckc-lede">Add a piece, then come back here to pay.</p>
      <Link href="/rtw" className="ckc-btn is-big is-go">
        Shop ready-to-wear
      </Link>
    </div>
  );
}

export function CheckoutClient() {
  const { data: session, status } = useSession();
  const currency = useCurrencyStore((s) => s.currency);
  const rates = useCurrencyStore((s) => s.rates);
  const setCurrency = useCurrencyStore((s) => s.setCurrency);
  const items = useCartStore((s) => s.items);
  const hasCustom = items.some((i) => i.sizeMode === "CUSTOM");
  const customNotReturnable = items.some((i) => i.sizeMode === "CUSTOM" && i.customReturnable !== true);
  const { changeQty, removeFromBag } = useBagActions();
  const bagReady = useBagReady();

  const [step, setStep] = useState(1);
  const [couponCode, setCouponCode] = useState("");
  const [couponResult, setCouponResult] = useState<{
    valid: boolean;
    discountNGN: number;
    isFreeShipping: boolean;
    error?: string;
  } | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [pointsToRedeem, setPointsToRedeem] = useState(0);
  const [livePoints, setLivePoints] = useState<number | null>(null);
  const [pointRate, setPointRate] = useState(1);
  const [minRedemption, setMinRedemption] = useState(100);
  const [pointsPer100, setPointsPer100] = useState(0);
  const [isGift, setIsGift] = useState(false);
  const [giftMessage, setGiftMessage] = useState("");
  const [notes, setNotes] = useState("");

  const [savedAddresses, setSavedAddresses] = useState<
    { id: string; firstName: string; lastName: string; street: string; city: string; state: string; country: string; phone: string }[]
  >([]);
  const [addressId, setAddressId] = useState<string | null>(null);
  const [addr, setAddr] = useState<Partial<AddressInput>>({
    country: "NG",
    firstName: "",
    lastName: "",
    phone: "",
    line1: "",
    city: "",
    state: "",
    postalCode: "",
  });

  const [guestEmail, setGuestEmail] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  /** A guest types one name and phone, unless the parcel is for someone else. */
  const [otherRecipient, setOtherRecipient] = useState(false);

  const [shippingOpts, setShippingOpts] = useState<ShipOpt[]>([]);
  const [zoneId, setZoneId] = useState<string | null>(null);
  const [shipLoading, setShipLoading] = useState(false);
  const [quoteConsent, setQuoteConsent] = useState("");
  const [dduDisclosure, setDduDisclosure] = useState("");
  const [shippingConsent, setShippingConsent] = useState(false);
  /** In Lagos: our office or her address. Outside Lagos: the courier's dispatch office or her house. */
  const [receive, setReceive] = useState<"DELIVERY" | "PICKUP">("DELIVERY");
  const [dispatchOffice, setDispatchOffice] = useState("");
  const [customReturnConsent, setCustomReturnConsent] = useState(false);
  const [preferredContact, setPreferredContact] = useState<"WHATSAPP" | "CALL" | "EMAIL">("WHATSAPP");
  const paymentRef = useMemo(
    () => `PA-ORDER-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    [],
  );
  const [gateway, setGateway] = useState<PaymentGatewayType | null>(null);
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  /** `choices` is what she had chosen when the order was placed; if that changes, the order is replaced. */
  const [createdOrder, setCreatedOrder] = useState<{
    id: string;
    number: string;
    guestEmail?: string | null;
    choices: string;
  } | null>(null);
  /** An order being replaced, kept until a new one exists so a failed try can be repeated. */
  const replacesRef = useRef<{ orderId: string; guestEmail?: string } | null>(null);
  const [rollaMode, setRollaMode] = useState<RollaMode>("transfer");
  const [rollaCardReady, setRollaCardReady] = useState(false);
  const [stripeClientSecret, setStripeClientSecret] = useState<string | null>(null);
  const [stripePk, setStripePk] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const createdOrderRef = useRef(createdOrder);
  createdOrderRef.current = createdOrder;
  const guestEmailTouched = useRef(false);
  /** The bag value the coupon was last worked out on. */
  const couponSubtotal = useRef<number | null>(null);
  const checkoutSessionId = useRef<string | null>(null);

  const subtotalNGN = useMemo(() => items.reduce((s, i) => s + i.priceNGN * i.quantity, 0), [items]);
  const emailForCoupon = (session?.user?.email ?? guestEmail).trim();
  const isGuest = status === "unauthenticated";
  const buyerName = otherRecipient ? guestName.trim() : `${addr.firstName ?? ""} ${addr.lastName ?? ""}`.trim();
  const buyerPhone = otherRecipient ? guestPhone : (addr.phone ?? "");

  const headingRef = useRef<HTMLHeadingElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  /** Delivery is priced from the form's place, so a saved address has to fill it in. */
  const chooseSaved = useCallback((a: { id: string; country: string; state: string; city: string }) => {
    setAddressId(a.id);
    setAddr((p) => ({ ...p, country: countryCode(a.country), state: a.state, city: a.city }));
    setErrors({});
  }, []);

  useEffect(() => {
    if (status !== "authenticated" || !session?.user?.id) return;
    void fetch("/api/account/addresses")
      .then((r) => r.json())
      .then((j: { addresses?: typeof savedAddresses }) => {
        const list = j.addresses ?? [];
        setSavedAddresses(list);
        // Her default comes first.
        if (list[0]) chooseSaved(list[0]);
      })
      .catch(() => {});
  }, [status, session?.user?.id, chooseSaved]);

  useEffect(() => {
    void fetch("/api/loyalty/config")
      .then((r) => r.json())
      .then((j: { rateNGN?: number; minRedemption?: number; pointsPer100?: number }) => {
        if (typeof j.rateNGN === "number" && j.rateNGN > 0) setPointRate(j.rateNGN);
        if (typeof j.minRedemption === "number" && j.minRedemption >= 0) setMinRedemption(j.minRedemption);
        if (typeof j.pointsPer100 === "number") setPointsPer100(j.pointsPer100);
      })
      .catch(() => undefined);
  }, [status]);

  useEffect(() => {
    if (status !== "authenticated") {
      setLivePoints(null);
      return;
    }
    void fetch("/api/account/wallet?limit=1")
      .then((r) => r.json())
      .then((j: { pointsBalance?: number }) => {
        if (typeof j.pointsBalance === "number") setLivePoints(j.pointsBalance);
      })
      .catch(() => undefined);
  }, [status]);

  useEffect(() => {
    if (step !== 2) return;
    if (!addr.country) return;
    if (addr.country === "NG" && !addr.state) return;
    let stale = false;
    setShipLoading(true);
    const isFree = couponResult?.valid && couponResult.isFreeShipping;
    void fetch("/api/shipping/calculate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        address: { city: addr.city || "", state: addr.state || "", country: addr.country },
        subtotalNGN,
        isFreeShippingCoupon: isFree,
        lines: items.map((i) => ({ quantity: i.quantity })),
      }),
    })
      .then((r) => r.json())
      .then((j: { options?: ShipOpt[]; quoteConsent?: string }) => {
        if (stale) return;
        const opts = j.options ?? [];
        setShippingOpts(opts);
        if (opts.length) clearFieldError("shipping");
        if (j.quoteConsent) setQuoteConsent(j.quoteConsent);
        setZoneId((prev) => {
          if (opts.some((o) => o.zoneId === prev)) return prev;
          const delivery = opts.find((o) => o.kind !== "PICKUP");
          return delivery?.zoneId ?? opts[0]?.zoneId ?? null;
        });
      })
      .finally(() => {
        if (!stale) setShipLoading(false);
      });
    return () => {
      stale = true;
    };
  }, [step, addr.city, addr.state, addr.country, subtotalNGN, items, couponResult?.valid, couponResult?.isFreeShipping]);

  useEffect(() => {
    setPreferredContact(addr.country === "NG" || !addr.country ? "WHATSAPP" : "EMAIL");
  }, [addr.country]);

  useEffect(() => {
    if (!guestEmailTouched.current) return;
    setCouponResult(null);
  }, [guestEmail]);

  function setFieldError(key: string, message: string) {
    setErrors((prev) => ({ ...prev, [key]: message }));
  }

  function clearFieldError(key: string) {
    setErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function validateGuestEmail(): boolean {
    if (!isGuest) return true;
    if (!guestEmail.trim()) {
      setFieldError("guestEmail", "Email is required");
      return false;
    }
    if (!EMAIL_RE.test(guestEmail.trim())) {
      setFieldError("guestEmail", "Enter a valid email address");
      return false;
    }
    clearFieldError("guestEmail");
    return true;
  }

  function validateDelivery(): string | null {
    const next: Record<string, string> = {};
    if (isGuest) {
      if (!guestEmail.trim()) next.guestEmail = "Email is required";
      else if (!EMAIL_RE.test(guestEmail.trim())) next.guestEmail = "Enter a valid email address";
      if (otherRecipient && !guestName.trim()) next.guestName = "Full name is required";
      if (otherRecipient && guestPhone.replace(/\D/g, "").length < 7) {
        next.guestPhone = "Enter a phone number we can reach you on";
      }
    }
    if (!addressId) {
      if (!addr.firstName?.trim()) next.firstName = "First name is required";
      if (!addr.lastName?.trim()) next.lastName = "Last name is required";
      if (!addr.phone?.trim() || addr.phone.replace(/\D/g, "").length < 7) {
        next.phone = "Enter a phone number";
      }
      if (!isPickup) {
        if (!isDispatch && (!addr.line1?.trim() || addr.line1.trim().length < 3)) {
          next.line1 = "Street address is required";
        }
        if (!addr.city?.trim()) next.city = "City is required";
      }
      if (!addr.state?.trim()) next.state = "State is required";
      if (!addr.country || addr.country.length !== 2) next.country = "Choose a country";
    }
    if (isDispatch && dispatchOffice.trim().length < 2) {
      next.dispatchOffice = "Tell us which dispatch office you will collect from";
    }
    if (!zoneId) next.shipping = "Choose a shipping method";
    if (needsConsent && !shippingConsent) next.consent = "Please confirm you understand shipping will be quoted separately";
    if (hasCustom && customNotReturnable && !customReturnConsent) {
      next.customReturn = "Please confirm you understand custom pieces cannot be returned";
    }
    setErrors((prev) => ({ ...prev, ...next }));
    const order = [
      "guestEmail",
      "guestName",
      "guestPhone",
      "firstName",
      "lastName",
      "phone",
      "line1",
      "city",
      "state",
      "country",
      "dispatchOffice",
      "shipping",
      "consent",
      "customReturn",
    ];
    return order.find((k) => next[k]) ?? null;
  }

  // A percentage is worked out on the bag, so it is asked again whenever the bag's value changes.
  const couponHeld = Boolean(couponResult?.valid);
  useEffect(() => {
    if (!couponHeld || subtotalNGN <= 0 || couponSubtotal.current === subtotalNGN) return;
    let stale = false;
    const t = window.setTimeout(() => {
      void checkCoupon()
        .then((next) => {
          if (stale || !next) return;
          couponSubtotal.current = subtotalNGN;
          setCouponResult(next);
          if (!next.valid) toast.error(next.error ?? "Your coupon no longer applies to this bag");
        })
        .catch(() => undefined);
    }, 400);
    return () => {
      stale = true;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change in the bag's value matters
  }, [couponHeld, subtotalNGN]);

  /** Null when the shop could not answer (too many tries, a fault): keep what she has. */
  async function checkCoupon() {
    const res = await fetch("/api/coupons/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: couponCode,
        subtotalNGN,
        email: emailForCoupon,
        cartLines: items.map((i) => ({
          priceNGN: i.priceNGN,
          quantity: i.quantity,
          category: i.category,
        })),
        ownOrderId: createdOrderRef.current?.id ?? replacesRef.current?.orderId,
      }),
    });
    const data = (await res.json()) as {
      valid?: boolean;
      discountNGN?: number;
      isFreeShipping?: boolean;
      error?: string;
    };
    if (!res.ok || typeof data.valid !== "boolean") return null;
    return {
      valid: data.valid,
      discountNGN: data.discountNGN ?? 0,
      isFreeShipping: data.isFreeShipping ?? false,
      error: data.error,
    };
  }

  async function applyCoupon() {
    if (!couponCode.trim()) {
      setCouponResult({
        valid: false,
        discountNGN: 0,
        isFreeShipping: false,
        error: "Enter a coupon code",
      });
      focusField("coupon-code");
      return;
    }
    if (!emailForCoupon) {
      setCouponResult({
        valid: false,
        discountNGN: 0,
        isFreeShipping: false,
        error: "Enter your email above to apply a coupon. The code is not invalid — we need an email first.",
      });
      setFieldError("guestEmail", "Email is required to apply a coupon");
      focusField("guest-email");
      return;
    }
    if (isGuest && !EMAIL_RE.test(emailForCoupon)) {
      setCouponResult({
        valid: false,
        discountNGN: 0,
        isFreeShipping: false,
        error: "Enter a valid email above to apply a coupon.",
      });
      setFieldError("guestEmail", "Enter a valid email address");
      focusField("guest-email");
      return;
    }
    setCouponLoading(true);
    try {
      const data = await checkCoupon();
      if (!data) {
        toast.error("Could not check this coupon. Please try again in a moment.");
        return;
      }
      couponSubtotal.current = subtotalNGN;
      setCouponResult(data);
      if (!data.valid) toast.error(data.error ?? "This coupon could not be applied");
      else {
        toast.success("Coupon applied");
        void persistCheckoutSession(1);
      }
    } catch {
      toast.error("Could not validate coupon");
    } finally {
      setCouponLoading(false);
    }
  }

  const band = resolveDestinationBand({ country: addr.country ?? "NG", state: addr.state, city: addr.city });
  const offerOfficePickup = band === "LAGOS" && shippingOpts.some((o) => o.kind === "PICKUP");
  const offerDispatchPickup = band === "NIGERIA" && shippingOpts.length > 0;
  const wantsPickup = receive === "PICKUP" && (offerOfficePickup || offerDispatchPickup);
  const isDispatch = offerDispatchPickup && wantsPickup;
  const visibleShipOpts = offerOfficePickup
    ? shippingOpts.filter((o) => (o.kind === "PICKUP") === wantsPickup)
    : shippingOpts;

  useEffect(() => {
    if (visibleShipOpts.length === 0) return;
    if (!visibleShipOpts.some((o) => o.zoneId === zoneId)) setZoneId(visibleShipOpts[0].zoneId);
  }, [visibleShipOpts, zoneId]);

  const selectedShip = shippingOpts.find((z) => z.zoneId === zoneId);
  const isPickup = selectedShip?.kind === "PICKUP" || zoneId?.startsWith("pickup:");
  const needsConsent = Boolean(selectedShip?.requiresConsent);
  const isInternational = (addr.country ?? "NG") !== "NG";

  useEffect(() => {
    void fetch("/api/shipping/calculate")
      .then((r) => r.json())
      .then((j: { quoteConsent?: string; dduDisclosure?: string }) => {
        if (j.quoteConsent) setQuoteConsent(j.quoteConsent);
        if (j.dduDisclosure) setDduDisclosure(j.dduDisclosure);
      })
      .catch(() => {});
  }, []);
  const shipCost = selectedShip?.costNGN ?? null;

  function buildAddressPayload(): AddressInput | undefined {
    if (addressId) return undefined;
    // Collecting at the dispatch office: the office stands in for the street.
    const line1 = isDispatch ? dispatchOffice.trim() : addr.line1;
    if (!addr.firstName || !addr.lastName || !addr.phone || !line1 || !addr.city || !addr.state || !addr.country) {
      return undefined;
    }
    return {
      firstName: addr.firstName,
      lastName: addr.lastName,
      phone: addr.phone,
      line1,
      line2: isDispatch ? undefined : addr.line2,
      city: addr.city,
      state: addr.state,
      postalCode: addr.postalCode,
      country: addr.country,
      saveAddress: Boolean(addr.saveAddress),
    };
  }

  /** Collecting still needs a name and phone; a chosen saved address supplies them. */
  function pickupContactFor(saved?: (typeof savedAddresses)[number]) {
    const from = saved ?? { firstName: addr.firstName, lastName: addr.lastName, phone: addr.phone, country: addr.country, state: addr.state, city: addr.city };
    return {
      firstName: from.firstName,
      lastName: from.lastName,
      phone: from.phone,
      country: from.country ?? "NG",
      state: from.state ?? "Lagos",
      city: from.city ?? "Lagos",
    };
  }

  async function persistCheckoutSession(furthestStep: number) {
    const email = (session?.user?.email ?? guestEmail).trim();
    if (!email || !EMAIL_RE.test(email) || items.length === 0) return;
    try {
      const res = await fetch("/api/checkout/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: checkoutSessionId.current,
          email,
          currency,
          furthestStep,
          cartSnapshot: {
            lines: items,
            subtotalNGN,
          },
          attribution: readHeldAttribution() ?? undefined,
        }),
      });
      const json = (await res.json()) as { id?: string };
      if (json.id) checkoutSessionId.current = json.id;
    } catch {
      /* recovery is best-effort */
    }
  }

  function goToDelivery() {
    if (isGuest && !validateGuestEmail()) {
      focusField("guest-email");
      return;
    }
    void persistCheckoutSession(2);
    setStep(2);
  }

  function goToPayment() {
    const first = validateDelivery();
    if (first) {
      const idMap: Record<string, string> = {
        guestEmail: "guest-email",
        guestName: "guest-name",
        guestPhone: "guest-phone",
        firstName: "addr-first-name",
        lastName: "addr-last-name",
        phone: "addr-phone",
        line1: "addr-line1",
        city: "addr-city",
        state: "addr-state",
        country: "addr-country",
        dispatchOffice: "dispatch-office",
        shipping: "shipping-method",
        customReturn: "custom-return",
      };
      // The email lives on the first step.
      if (first === "guestEmail") setStep(1);
      window.setTimeout(() => focusField(idMap[first] ?? idMap.shipping), 60);
      toast.error("Please complete the highlighted fields");
      return;
    }
    void persistCheckoutSession(3);
    setStep(3);
  }

  const orderLines = items.map((i) => ({
    productId: i.productId,
    variantId: i.sizeMode === "CUSTOM" ? null : i.variantId,
    quantity: i.quantity,
    size: i.size,
    color: i.color,
    colorHex: i.colorHex,
    colorId: i.colorId,
    sizeMode: i.sizeMode ?? "STANDARD",
    optionId: i.optionId ?? null,
    measurements: i.measurements?.map((m) => ({
      key: m.key,
      value: m.typedValue,
      unit: m.typedUnit,
    })),
    typedUnit: i.typedUnit === "in" || i.typedUnit === "cm" ? i.typedUnit : undefined,
  }));
  /** Everything she decides that the order records. How she pays is not part of it. */
  const orderChoices = {
    addressId: isPickup ? undefined : addressId ?? undefined,
    address: isPickup ? undefined : buildAddressPayload(),
    pickupContact: isPickup ? pickupContactFor(savedAddresses.find((a) => a.id === addressId)) : undefined,
    shippingOptionId: zoneId,
    dispatchOffice: isDispatch ? dispatchOffice.trim() : undefined,
    shippingConsent: needsConsent ? shippingConsent : undefined,
    shippingConsentText: needsConsent ? quoteConsent : undefined,
    preferredContactMethod: needsConsent ? preferredContact : undefined,
    notes: notes || undefined,
    isGift,
    giftMessage: isGift ? giftMessage || undefined : undefined,
    currency,
    couponCode: couponResult?.valid ? couponCode : undefined,
    pointsToRedeem: session?.user ? pointsToRedeem : 0,
    guestEmail: isGuest ? guestEmail : undefined,
    guestName: isGuest ? buyerName : undefined,
    guestPhone: isGuest ? buyerPhone : undefined,
    customReturnConsent: hasCustom && customNotReturnable ? customReturnConsent : undefined,
  };
  const choices = JSON.stringify([orderChoices, orderLines.map((l) => JSON.stringify(l)).sort()]);

  async function submitOrder() {
    const first = validateDelivery();
    if (first) {
      setStep(first === "guestEmail" ? 1 : 2);
      toast.error("Please complete delivery details first");
      return;
    }
    if (!gateway && payable > 0.01) {
      setFieldError("gateway", "Choose a payment method");
      focusField("payment-method");
      toast.error("Choose a payment method");
      return;
    }
    clearFieldError("gateway");
    // Create the order first. Receipt upload only looks up a row that already exists.

    const addressPayload = isPickup ? undefined : addressId ? undefined : buildAddressPayload();
    if (!isPickup && !addressId && !addressPayload) {
      setStep(2);
      toast.error("Complete your address");
      return;
    }

    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        ...orderChoices,
        gateway: payable > 0.01 ? gateway : undefined,
        paymentRef,
        attribution: readHeldAttribution() ?? undefined,
      };
      if (isGuest) body.cartLines = orderLines;

      // Changed since the order was placed: that order must not be paid in place of this one.
      if (createdOrder && createdOrder.choices !== choices) {
        replacesRef.current = { orderId: createdOrder.id, guestEmail: createdOrder.guestEmail ?? undefined };
        setCreatedOrder(null);
        createdOrderRef.current = null;
      }
      const current = createdOrder?.choices === choices ? createdOrder : null;
      if (!current && replacesRef.current) body.replaces = replacesRef.current;

      let orderId = current?.id;
      let orderNumber = current?.number;
      let paidWithPoints = false;
      let outstandingNGN: number | undefined;

      if (!orderId || !orderNumber) {
        const res = await fetch("/api/orders/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => ({}));
        const paid = data as { code?: string; orderNumber?: string };
        if (paid.code === "ALREADY_PAID" && paid.orderNumber) {
          // Her first payment landed: show her that order rather than take a second one.
          window.location.href = successUrl(paid.orderNumber, isGuest ? replacesRef.current?.guestEmail : "");
          return;
        }
        if (!res.ok) {
          toast.error(jsonErrorMessage((data as { error?: unknown }).error, "Could not create order"));
          setSubmitting(false);
          return;
        }
        orderId = (data as { orderId: string }).orderId;
        orderNumber = (data as { orderNumber: string }).orderNumber;
        paidWithPoints = Boolean((data as { paidWithPoints?: boolean }).paidWithPoints);
        outstandingNGN =
          typeof (data as { outstandingNGN?: number }).outstandingNGN === "number"
            ? (data as { outstandingNGN: number }).outstandingNGN
            : undefined;
        setCreatedOrder({ id: orderId, number: orderNumber, guestEmail: guestEmail || session?.user?.email, choices });
        replacesRef.current = null;
      }

      if (!orderId || !orderNumber) {
        toast.error("Could not create order");
        setSubmitting(false);
        return;
      }

      if (paidWithPoints || (typeof outstandingNGN === "number" && outstandingNGN <= 0.01)) {
        const q = guestEmail ? `&email=${encodeURIComponent(guestEmail)}` : "";
        window.location.href = `/checkout/success?order=${encodeURIComponent(orderNumber)}${q}`;
        return;
      }

      if (gateway === "BANK_TRANSFER") {
        if (!receiptUrl) {
          toast.success("Order placed. Upload your payment receipt to finish.");
          setSubmitting(false);
          return;
        }
        const bt = await fetch("/api/checkout/bank-transfer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId,
            receiptUrl,
            guestEmail: guestEmail || undefined,
          }),
        });
        const btj = await readJsonBody(bt);
        if (!bt.ok) throw new Error(jsonErrorMessage(btj.error, "Could not submit receipt"));
        window.location.href = btj.redirectUrl as string;
        return;
      }

      if (gateway === "PAYSTACK") {
        const pr = await fetch("/api/payment/paystack/initiate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId, guestEmail: guestEmail || undefined }),
        });
        const p = await readJsonBody(pr);
        if (!pr.ok) throw new Error(jsonErrorMessage(p.error, "Could not start card payment"));
        window.location.href = p.authorizationUrl as string;
        return;
      }
      if (gateway === "FLUTTERWAVE") {
        const pr = await fetch("/api/payment/flutterwave/initiate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId, currency, guestEmail: guestEmail || undefined }),
        });
        const p = await readJsonBody(pr);
        if (!pr.ok) throw new Error(jsonErrorMessage(p.error, "Could not start payment"));
        window.location.href = p.paymentLink as string;
        return;
      }
      if (gateway === "MONNIFY") {
        const pr = await fetch("/api/payment/monnify/initiate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId, guestEmail: guestEmail || undefined }),
        });
        const p = await readJsonBody(pr);
        if (!pr.ok) throw new Error(jsonErrorMessage(p.error, "Could not start payment"));
        window.location.href = p.checkoutUrl as string;
        return;
      }
      if (gateway === "ROLLAPAY") {
        createdOrderRef.current = { id: orderId, number: orderNumber, guestEmail: guestEmail || session?.user?.email, choices };
        await rolla.begin(currency === "NGN" ? rollaMode : "popup");
        setSubmitting(false);
        return;
      }
      if (gateway === "STRIPE") {
        const pr = await fetch("/api/payment/stripe/initiate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId,
            currency: currency === "NGN" ? "USD" : currency,
            guestEmail: guestEmail || undefined,
          }),
        });
        const p = await readJsonBody(pr);
        if (!pr.ok) throw new Error(jsonErrorMessage(p.error, "Could not start payment"));
        setStripeClientSecret(p.clientSecret as string);
        setStripePk((p.publishableKey as string) ?? "");
        setSubmitting(false);
        return;
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Checkout failed");
    }
    setSubmitting(false);
  }

  function successUrl(orderNumber: string, email = guestEmail): string {
    const q = email ? `&email=${encodeURIComponent(email)}` : "";
    return `/checkout/success?order=${encodeURIComponent(orderNumber)}${q}`;
  }

  const rolla = useRollaPayment({
    pendingType: "order",
    cardAvailable: rollaCardReady,
    statusFields: () => ({ orderId: createdOrderRef.current?.id, guestEmail: guestEmail || undefined }),
    start: async (mode) => {
      const order = createdOrderRef.current;
      if (!order) throw new Error("Place the order first");
      const pr = await fetch("/api/payment/rollapay/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id, currency, mode, guestEmail: guestEmail || undefined }),
      });
      const p = await readJsonBody(pr);
      if (!pr.ok) throw new Error(jsonErrorMessage(p.error, "Could not start payment"));
      return p as unknown as RollaPayStart;
    },
    onPaid: () => {
      const order = createdOrderRef.current;
      if (order) window.location.href = successUrl(order.number);
    },
  });

  // The account or card form on screen belongs to the order as it was: take it away once she changes something.
  const orderOutdated = Boolean(createdOrder && createdOrder.choices !== choices);
  const closeRolla = rolla.reset;
  useEffect(() => {
    if (!orderOutdated) return;
    closeRolla();
    setStripeClientSecret(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- closeRolla is a new function each render
  }, [orderOutdated]);

  // The account to send to must not open below the fold.
  useEffect(() => {
    if (rolla.active) panelRef.current?.scrollIntoView({ block: "center" });
  }, [rolla.active]);

  const stripeReturnUrl = useMemo(() => {
    if (!createdOrder?.number) return "";
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const q = guestEmail ? `&email=${encodeURIComponent(guestEmail)}` : "";
    return `${origin}/checkout/success?order=${encodeURIComponent(createdOrder.number)}${q}`;
  }, [createdOrder?.number, guestEmail]);

  const discNGN = couponResult?.valid ? couponResult.discountNGN : 0;
  const ship = shipCost ?? 0;
  const availablePoints = livePoints ?? session?.user?.pointsBalance ?? 0;
  const clampedPts = clampRedemption({
    requested: pointsToRedeem,
    availablePoints,
    subtotalNGN,
    discountNGN: discNGN,
    rateNGN: pointRate,
    minRedemption,
  });
  const pointsValueNGN = clampedPts.valueNGN;
  const payable = Math.max(0, subtotalNGN + ship - discNGN - pointsValueNGN);
  const extrasNGN = ship - discNGN;
  const payableShopper = Math.max(
    0,
    items.reduce((s, i) => s + cartLineAmountInCurrency(i, currency, rates), 0) +
      extrasAmountInCurrency(extrasNGN, currency, rates) -
      extrasAmountInCurrency(pointsValueNGN, currency, rates),
  );
  const maxPts = clampRedemption({
    requested: availablePoints,
    availablePoints,
    subtotalNGN,
    discountNGN: discNGN,
    rateNGN: pointRate,
    minRedemption: 0,
  }).points;

  if (!items.length) {
    return bagReady ? <CheckoutEmpty /> : <CheckoutChecking />;
  }

  const money = (ngn: number) => formatPrice(extrasAmountInCurrency(ngn, currency, rates), currency);
  const maxPtsValue = clampRedemption({
    requested: maxPts,
    availablePoints,
    subtotalNGN,
    discountNGN: discNGN,
    rateNGN: pointRate,
    minRedemption: 0,
  }).valueNGN;
  const canUsePoints = maxPts > 0 && maxPts >= minRedemption;
  const paying = !orderOutdated && (Boolean(stripeClientSecret) || rolla.active);
  const head = HEADINGS[step - 1];
  const shipPrice = (z: ShipOpt) =>
    // A quoted option has no price yet; its 0 is a placeholder, not a cost.
    z.kind === "QUOTE_PENDING" ? null : z.isFree || z.costNGN === 0 ? <span className="ckc-free">Free</span> : money(z.costNGN);
  const cheapest = (pickup: boolean) => {
    const priced = shippingOpts.filter((o) => (o.kind === "PICKUP") === pickup && o.kind !== "QUOTE_PENDING");
    if (!priced.length) return null;
    const min = Math.min(...priced.map((o) => (o.isFree ? 0 : o.costNGN)));
    if (min === 0) return "Free";
    return priced.length > 1 ? `From ${money(min)}` : money(min);
  };
  const byTransfer = gateway === "ROLLAPAY" && currency === "NGN" && rollaMode === "transfer";
  const payLabel = submitting
    ? "Please wait…"
    : payable <= 0.01
      ? "Place order"
      : gateway === "BANK_TRANSFER"
        ? "Confirm order"
        : `Pay ${formatPrice(payableShopper, currency)}${byTransfer ? " by transfer" : ""}`;
  const nextLabel = step === 1 ? "Continue to delivery" : step === 2 ? "Continue to payment" : payLabel;
  const nextHint =
    step === 1
      ? "Delivery is worked out on the next step."
      : step === 2
        ? "You can still come back and change this."
        : byTransfer
          ? "We show you the account to send to."
          : "You only pay once.";
  const ways: {
    value: "DELIVERY" | "PICKUP";
    Icon: typeof House;
    title: string;
    note: string;
    price: string | null;
  }[] = [
    { value: "DELIVERY", Icon: House, title: "Deliver to my address", note: "We bring it to your door.", price: cheapest(false) },
    offerOfficePickup
      ? { value: "PICKUP", Icon: Store, title: "Collect from the atelier", note: "We message you when it is ready.", price: cheapest(true) }
      : {
          value: "PICKUP",
          Icon: Truck,
          title: "Collect from a dispatch office",
          note: "Pick up from the courier in your city. No house address needed.",
          price: "Same fee as delivery",
        },
  ];

  return (
    <div className="ckc-room">
      <aside className="ckc-side" aria-label="Your order">
        <OrderSummary
          items={items}
          couponResult={couponResult}
          pointsToRedeem={clampedPts.points}
          pointsValueNGN={pointsValueNGN}
          shippingCostNGN={shipCost}
          shippingIsFree={Boolean(selectedShip?.isFree)}
          shippingQuoted={Boolean(selectedShip?.requiresConsent || selectedShip?.kind === "QUOTE_PENDING")}
          currency={currency}
          pointsPer100={pointsPer100}
        />
      </aside>

      <div className="ckc-main">
        <div className="ckc-rise">
          <h1 ref={headingRef} tabIndex={-1} className="ckc-h1">
            {head.title}
          </h1>
          <p className="ckc-lede">{head.sub}</p>
        </div>

        <nav aria-label="Checkout steps" className="ckc-rise">
          <ol className="ckc-steps">
            {STEPS.map((s) => {
              const done = step > s.n;
              const current = step === s.n;
              return (
                <li key={s.n}>
                  <button
                    type="button"
                    disabled={!done}
                    onClick={() => setStep(s.n)}
                    className={clsx("ckc-step", done && "is-done", current && "is-now")}
                    aria-current={current ? "step" : undefined}
                  >
                    <span className="ckc-step-bar" aria-hidden />
                    <span className="ckc-step-row">
                      <span className="ckc-step-dot" aria-hidden>
                        {done ? <Check /> : s.n}
                      </span>
                      {s.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {step === 1 && (
          <section className="ckc-stage" aria-label="Bag">
            <ul className="ckc-lines">
              {items.map((i) => (
                <li key={i.id} className="ckc-line">
                  <div className="ckc-line-pic">
                    {i.imageUrl ? <Image src={i.imageUrl} alt="" fill className="object-cover" sizes="84px" /> : null}
                  </div>
                  <div className="ckc-line-text">
                    <p className="ckc-line-name">{i.productName}</p>
                    <p className="ckc-mut">
                      {[
                        i.optionLabel,
                        i.sizeMode === "CUSTOM" ? "Made to your measurements" : i.size ? `Size ${i.size}` : null,
                        i.color,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {i.sizeMode === "CUSTOM" && i.measurements?.length ? (
                      <p className="ckc-mut">
                        {i.measurements.map((m) => `${m.label}: ${m.typedValue} ${m.typedUnit}`).join(" · ")}
                      </p>
                    ) : null}
                    <button
                      type="button"
                      className="ckc-link"
                      aria-label={`Remove ${i.productName} from bag`}
                      onClick={() => void removeFromBag(i.id)}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="ckc-qty">
                    <BagQtyButtons
                      item={i}
                      onDecrease={() => void changeQty(i.id, Math.max(1, i.quantity - 1))}
                      onIncrease={() => void changeQty(i.id, i.quantity + 1)}
                    />
                  </div>
                  <p className="ckc-line-price">{formatPrice(cartLineAmountInCurrency(i, currency, rates), currency)}</p>
                </li>
              ))}
            </ul>

            <div className="ckc-grid">
              {isGuest ? (
                <Input
                  id="guest-email"
                  className="ckc-f"
                  label="Email for your receipt and delivery updates"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  value={guestEmail}
                  error={errors.guestEmail}
                  onBlur={() => {
                    guestEmailTouched.current = true;
                    validateGuestEmail();
                  }}
                  onChange={(e) => {
                    guestEmailTouched.current = true;
                    setGuestEmail(e.target.value);
                    clearFieldError("guestEmail");
                  }}
                />
              ) : null}
              <div>
                <div className="ckc-coupon">
                  <Input
                    id="coupon-code"
                    className="ckc-f"
                    label="Coupon"
                    placeholder="Enter a code"
                    autoComplete="off"
                    readOnly={couponResult?.valid}
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !couponResult?.valid) void applyCoupon();
                    }}
                  />
                  <button
                    type="button"
                    className="ckc-btn"
                    disabled={couponLoading}
                    onClick={() => {
                      if (couponResult?.valid) {
                        setCouponResult(null);
                        setCouponCode("");
                      } else void applyCoupon();
                    }}
                  >
                    {couponLoading ? "Checking…" : couponResult?.valid ? "Remove" : "Apply"}
                  </button>
                </div>
                {couponResult && !couponResult.valid ? (
                  <p className="ckc-err" role="alert">
                    {couponResult.error}
                  </p>
                ) : null}
                {couponResult?.valid ? (
                  <p className="ckc-ok" role="status">
                    {couponResult.isFreeShipping ? "Free delivery applied" : `${money(couponResult.discountNGN)} off`}
                  </p>
                ) : null}
              </div>
            </div>

            {session?.user && availablePoints > 0 ? (
              <div className={clsx("ckc-card", pointsToRedeem > 0 && "is-on")}>
                <label className="ckc-tickrow">
                  <input
                    type="checkbox"
                    checked={pointsToRedeem > 0}
                    disabled={!canUsePoints}
                    onChange={(e) => setPointsToRedeem(e.target.checked ? maxPts : 0)}
                  />
                  <span>
                    <strong>
                      {canUsePoints
                        ? `Use ${maxPts.toLocaleString()} Prudent Points`
                        : `You have ${availablePoints.toLocaleString()} Prudent Points`}
                    </strong>
                    <small>
                      {canUsePoints
                        ? `Takes ${money(maxPtsValue)} off your pieces. Points cannot pay for delivery.`
                        : `You can use them from ${minRedemption.toLocaleString()} points.`}
                    </small>
                  </span>
                  {canUsePoints ? <span className="ckc-free ckc-num">−{money(maxPtsValue)}</span> : null}
                </label>
                {pointsToRedeem > 0 ? (
                  <div className="ckc-indent">
                    <Input
                      id="points-redeem"
                      className="ckc-f"
                      label="Points to use"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={maxPts}
                      value={pointsToRedeem}
                      onChange={(e) => setPointsToRedeem(Number(e.target.value) || 0)}
                    />
                    <p className="ckc-mut">
                      {pointsToRedeem < minRedemption
                        ? `Use at least ${minRedemption.toLocaleString()} points.`
                        : `${clampedPts.points.toLocaleString()} points take ${money(pointsValueNGN)} off.`}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className={clsx("ckc-card", isGift && "is-on")}>
              <label className="ckc-tickrow">
                <input type="checkbox" checked={isGift} onChange={(e) => setIsGift(e.target.checked)} />
                <span>
                  <strong>This is a gift</strong>
                  <small>Add a short message to go with it.</small>
                </span>
              </label>
              {isGift ? (
                <div className="ckc-indent">
                  <label htmlFor="gift-message" className="ckc-lbl">
                    Gift message
                  </label>
                  <textarea
                    id="gift-message"
                    className="ckc-in"
                    maxLength={200}
                    value={giftMessage}
                    onChange={(e) => setGiftMessage(e.target.value)}
                  />
                </div>
              ) : null}
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="ckc-stage" aria-label="Delivery">
            {savedAddresses.length > 0 ? (
              <fieldset className="ckc-set">
                <legend className="ckc-cap">Your addresses</legend>
                <div className="ckc-stack">
                  {savedAddresses.map((a) => (
                    <label key={a.id} className={clsx("ckc-row", addressId === a.id && "is-on")}>
                      <input type="radio" name="addr" checked={addressId === a.id} onChange={() => chooseSaved(a)} />
                      <span>
                        {a.firstName} {a.lastName}
                        <small>{[a.street, a.city, a.state].filter(Boolean).join(", ")}</small>
                      </span>
                    </label>
                  ))}
                  <label className={clsx("ckc-row", !addressId && "is-on")}>
                    <input type="radio" name="addr" checked={!addressId} onChange={() => setAddressId(null)} />
                    <span>Use a different address</span>
                  </label>
                </div>
              </fieldset>
            ) : null}

            {isGuest && otherRecipient ? (
              <div className="ckc-grid">
                <Input
                  id="guest-name"
                  className="ckc-f"
                  label="Your full name"
                  autoComplete="name"
                  value={guestName}
                  error={errors.guestName}
                  onBlur={() => {
                    if (!guestName.trim()) setFieldError("guestName", "Full name is required");
                    else clearFieldError("guestName");
                  }}
                  onChange={(e) => {
                    setGuestName(e.target.value);
                    clearFieldError("guestName");
                  }}
                />
                <Input
                  id="guest-phone"
                  className="ckc-f"
                  label="Your phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={guestPhone}
                  error={errors.guestPhone}
                  onBlur={() => {
                    if (guestPhone.replace(/\D/g, "").length < 7) {
                      setFieldError("guestPhone", "Enter a phone number we can reach you on");
                    } else clearFieldError("guestPhone");
                  }}
                  onChange={(e) => {
                    setGuestPhone(e.target.value);
                    clearFieldError("guestPhone");
                  }}
                />
              </div>
            ) : null}

            {!addressId ? (
              <div className="ckc-grid">
                <Input
                  id="addr-first-name"
                  className="ckc-f"
                  label={otherRecipient ? "Their first name" : "First name"}
                  autoComplete={otherRecipient ? "off" : "given-name"}
                  value={addr.firstName ?? ""}
                  error={errors.firstName}
                  onBlur={() => {
                    if (!addr.firstName?.trim()) setFieldError("firstName", "First name is required");
                    else clearFieldError("firstName");
                  }}
                  onChange={(e) => {
                    setAddr((p) => ({ ...p, firstName: e.target.value }));
                    clearFieldError("firstName");
                  }}
                />
                <Input
                  id="addr-last-name"
                  className="ckc-f"
                  label={otherRecipient ? "Their last name" : "Last name"}
                  autoComplete={otherRecipient ? "off" : "family-name"}
                  value={addr.lastName ?? ""}
                  error={errors.lastName}
                  onBlur={() => {
                    if (!addr.lastName?.trim()) setFieldError("lastName", "Last name is required");
                    else clearFieldError("lastName");
                  }}
                  onChange={(e) => {
                    setAddr((p) => ({ ...p, lastName: e.target.value }));
                    clearFieldError("lastName");
                  }}
                />
                <Input
                  id="addr-phone"
                  className="ckc-f"
                  label={otherRecipient ? "Their phone (for the rider)" : "Phone (for the rider)"}
                  type="tel"
                  inputMode="tel"
                  autoComplete={otherRecipient ? "off" : "tel"}
                  value={addr.phone ?? ""}
                  error={errors.phone}
                  onBlur={() => {
                    if (!addr.phone?.trim() || addr.phone.replace(/\D/g, "").length < 7) {
                      setFieldError("phone", "Enter a phone number");
                    } else clearFieldError("phone");
                  }}
                  onChange={(e) => {
                    setAddr((p) => ({ ...p, phone: e.target.value }));
                    clearFieldError("phone");
                  }}
                />
                <div>
                  <label htmlFor="addr-country" className="ckc-lbl">
                    Country
                  </label>
                  <select
                    id="addr-country"
                    className="ckc-in"
                    value={addr.country ?? "NG"}
                    onChange={(e) => {
                      const country = e.target.value;
                      setAddr((p) => ({
                        ...p,
                        country,
                        state: country === "NG" ? p.state || "Lagos" : "",
                      }));
                      clearFieldError("country");
                    }}
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <FieldError message={errors.country} />
                </div>
                {addr.country === "NG" ? (
                  <div>
                    <label htmlFor="addr-state" className="ckc-lbl">
                      State
                    </label>
                    <select
                      id="addr-state"
                      className="ckc-in"
                      value={addr.state ?? ""}
                      onChange={(e) => {
                        setAddr((p) => ({ ...p, state: e.target.value }));
                        clearFieldError("state");
                      }}
                    >
                      <option value="">Select state</option>
                      {NIGERIA_STATES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <FieldError message={errors.state} />
                  </div>
                ) : (
                  <Input
                    id="addr-state"
                    className="ckc-f"
                    label="Region or state"
                    autoComplete="address-level1"
                    value={addr.state ?? ""}
                    error={errors.state}
                    onChange={(e) => {
                      setAddr((p) => ({ ...p, state: e.target.value }));
                      clearFieldError("state");
                    }}
                  />
                )}
                {!isPickup ? (
                  <Input
                    id="addr-city"
                    className="ckc-f"
                    label="City"
                    autoComplete="address-level2"
                    value={addr.city ?? ""}
                    error={errors.city}
                    onBlur={() => {
                      if (!addr.city?.trim()) setFieldError("city", "City is required");
                      else clearFieldError("city");
                    }}
                    onChange={(e) => {
                      setAddr((p) => ({ ...p, city: e.target.value }));
                      clearFieldError("city");
                    }}
                  />
                ) : null}
                {isGuest ? (
                  <label className="ckc-check ckc-span">
                    <input
                      type="checkbox"
                      checked={otherRecipient}
                      onChange={(e) => setOtherRecipient(e.target.checked)}
                    />
                    <span>Someone else will receive this order</span>
                  </label>
                ) : null}
              </div>
            ) : null}

            {offerOfficePickup || offerDispatchPickup ? (
              <fieldset id="receive-choice" className="ckc-set">
                <legend className="ckc-cap">How would you like to receive it?</legend>
                <div className="ckc-ways">
                  {ways.map(({ value, Icon, title, note, price }) => (
                    <label key={value} className={clsx("ckc-way", receive === value && "is-on")}>
                      <input
                        type="radio"
                        name="receive"
                        className="sr-only"
                        checked={receive === value}
                        onChange={() => {
                          setReceive(value);
                          clearFieldError("dispatchOffice");
                        }}
                      />
                      <span className="ckc-ico">
                        <Icon aria-hidden />
                      </span>
                      <strong>{title}</strong>
                      <small>{note}</small>
                      {price ? <span className={clsx("ckc-way-price", price === "Free" && "ckc-free")}>{price}</span> : null}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}

            {isDispatch ? (
              <Input
                id="dispatch-office"
                className="ckc-f"
                label="Which dispatch office will you collect from?"
                placeholder="For example: GIG Logistics, Ring Road, Ibadan"
                value={dispatchOffice}
                error={errors.dispatchOffice}
                onChange={(e) => {
                  setDispatchOffice(e.target.value);
                  clearFieldError("dispatchOffice");
                }}
              />
            ) : null}

            {!addressId && !isPickup && !isDispatch ? (
              <Input
                id="addr-line1"
                className="ckc-f"
                label="Address"
                placeholder="House number and street"
                autoComplete="address-line1"
                value={addr.line1 ?? ""}
                error={errors.line1}
                onBlur={() => {
                  if (!addr.line1?.trim() || addr.line1.trim().length < 3) {
                    setFieldError("line1", "Street address is required");
                  } else clearFieldError("line1");
                }}
                onChange={(e) => {
                  setAddr((p) => ({ ...p, line1: e.target.value }));
                  clearFieldError("line1");
                }}
              />
            ) : null}
            {!addressId && session?.user ? (
              <label className="ckc-check">
                <input
                  type="checkbox"
                  checked={Boolean(addr.saveAddress)}
                  onChange={(e) => setAddr((p) => ({ ...p, saveAddress: e.target.checked }))}
                />
                <span>Save this address</span>
              </label>
            ) : null}

            <fieldset id="shipping-method" className="ckc-set">
              <legend className="ckc-cap">{isPickup ? "Where to collect" : "Delivery options"}</legend>
              <div className="ckc-stack">
                {shipLoading && shippingOpts.length === 0 ? (
                  <div aria-busy="true" aria-label="Loading delivery options">
                    <div className="ckc-skel" style={{ height: 56 }} />
                  </div>
                ) : null}
                {!shipLoading && shippingOpts.length === 0 ? (
                  <p className="ckc-mut">
                    {addr.country === "NG" && !addr.state
                      ? "Choose your state to see delivery options and prices."
                      : "No delivery option for this place yet. Please contact us."}
                  </p>
                ) : null}
                {visibleShipOpts.map((z) => (
                  <label key={z.zoneId} className={clsx("ckc-row", zoneId === z.zoneId && "is-on")}>
                    <input type="radio" name="ship" checked={zoneId === z.zoneId} onChange={() => setZoneId(z.zoneId)} />
                    <span>
                      {z.zoneName}
                      <small>{z.estimatedDays}</small>
                      {z.kind === "PICKUP" && (z.pickupAddress || z.description) ? (
                        <small className="whitespace-pre-line">
                          {[z.pickupAddress, z.description].filter(Boolean).join("\n")}
                        </small>
                      ) : null}
                      {z.requiresConsent && z.description !== quoteConsent ? <small>{z.description}</small> : null}
                    </span>
                    <span className="ckc-num">{shipPrice(z)}</span>
                  </label>
                ))}
              </div>
              {needsConsent ? (
                <>
                  <label className="ckc-check">
                    <input
                      type="checkbox"
                      checked={shippingConsent}
                      onChange={(e) => {
                        setShippingConsent(e.target.checked);
                        clearFieldError("consent");
                      }}
                    />
                    <span>{quoteConsent}</span>
                  </label>
                  <fieldset className="ckc-reach">
                    <legend>How should we reach you about delivery?</legend>
                    <div className="ckc-seg">
                      {(
                        [
                          ["WHATSAPP", "WhatsApp"],
                          ["CALL", "Phone call"],
                          ["EMAIL", "Email"],
                        ] as const
                      ).map(([value, label]) => (
                        <label key={value} className={clsx(preferredContact === value && "is-on")}>
                          <input
                            type="radio"
                            name="preferred-contact"
                            className="sr-only"
                            checked={preferredContact === value}
                            onChange={() => setPreferredContact(value)}
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                    <p className="ckc-mut">We contact you once the piece is packed, to agree the courier and cost.</p>
                  </fieldset>
                </>
              ) : null}
              <FieldError message={errors.shipping} />
              <FieldError message={errors.consent} />
            </fieldset>

            {hasCustom && customNotReturnable ? (
              <div id="custom-return">
                <label className="ckc-check">
                  <input
                    type="checkbox"
                    checked={customReturnConsent}
                    onChange={(e) => {
                      setCustomReturnConsent(e.target.checked);
                      clearFieldError("customReturn");
                    }}
                  />
                  <span>{CUSTOM_RETURNS_COPY}</span>
                </label>
                <FieldError message={errors.customReturn} />
              </div>
            ) : null}

            <div>
              <label htmlFor="order-notes" className="ckc-lbl">
                Anything we should know? (optional)
              </label>
              <textarea id="order-notes" className="ckc-in" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="ckc-stage" aria-label="Payment">
            <div className="ckc-payin">
              <div>
                <p className="ckc-mut">To pay</p>
                <p className="ckc-payin-sum">{formatPrice(payableShopper, currency)}</p>
                {currency !== "NGN" ? (
                  <p className="ckc-mut">
                    About ₦{Math.round(payable).toLocaleString("en-NG")} at today’s atelier rate
                  </p>
                ) : null}
              </div>
              <div className="ckc-seg" role="group" aria-label="Currency">
                {(["NGN", "USD", "GBP"] as ShopCurrency[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCurrency(c)}
                    aria-pressed={currency === c}
                    className={clsx(currency === c && "is-on")}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            {payable > 0.01 ? (
              <div id="payment-method" className="ckc-pay">
                <PrudentPointsPayOption
                  isGuest={status !== "authenticated"}
                  availablePoints={availablePoints}
                  maxPts={maxPts}
                  minRedemption={minRedemption}
                  pointsToRedeem={pointsToRedeem}
                  onChange={setPointsToRedeem}
                  maxValueLabel={money(maxPtsValue)}
                  remainingLabel={formatPrice(payableShopper, currency)}
                  applied={pointsValueNGN > 0}
                />
                <PaymentMethodSelector
                  currency={currency}
                  businessLine="RTW"
                  amount={payableShopper}
                  amountNGN={payable}
                  paymentReference={paymentRef}
                  selected={gateway}
                  rollaMode={rollaMode}
                  onRollaCardAvailable={setRollaCardReady}
                  onRollaMode={(m) => {
                    setRollaMode(m);
                    rolla.reset();
                  }}
                  onSelect={(g) => {
                    setGateway(g);
                    if (g !== "ROLLAPAY") rolla.reset();
                    clearFieldError("gateway");
                    if (g !== "BANK_TRANSFER") setReceiptUrl(null);
                  }}
                  receiptUrl={receiptUrl}
                  onReceiptUploaded={(url) => {
                    setReceiptUrl(url);
                    clearFieldError("receipt");
                    const existing = createdOrderRef.current;
                    // An outdated order must not take the receipt: Confirm places the new one with it.
                    if (!existing?.id || existing.choices !== choices) return;
                    void (async () => {
                      try {
                        const bt = await fetch("/api/checkout/bank-transfer", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            orderId: existing.id,
                            receiptUrl: url,
                            guestEmail: guestEmail || undefined,
                          }),
                        });
                        const btj = await readJsonBody(bt);
                        if (!bt.ok) throw new Error(jsonErrorMessage(btj.error, "Could not submit receipt"));
                        window.location.href = btj.redirectUrl as string;
                      } catch (e) {
                        toast.error(e instanceof Error ? e.message : "Could not submit receipt");
                      }
                    })();
                  }}
                  guestEmail={guestEmail || session?.user?.email}
                />
                <FieldError message={errors.gateway} />
                <FieldError message={errors.receipt} />
              </div>
            ) : (
              <p className="ckc-card">
                Prudent Points cover this order. Delivery is not included: collection and quoted delivery stay payable
                separately when they apply.
              </p>
            )}
            {isInternational && dduDisclosure ? <p className="ckc-mut">{dduDisclosure}</p> : null}
            <div ref={panelRef} className="ckc-panel">
              {orderOutdated ? null : rolla.panel}
            </div>
            {stripeClientSecret && stripePk && createdOrder && !orderOutdated && stripeReturnUrl && (
              <StripePayBlock clientSecret={stripeClientSecret} publishableKey={stripePk} returnUrl={stripeReturnUrl} />
            )}
          </section>
        )}

        {/* One clear next action, always in the same place. */}
        {step === 3 && paying ? null : (
          <div className="ckc-bar">
            {step > 1 ? (
              <button type="button" className="ckc-btn is-big" disabled={submitting} onClick={() => setStep(step - 1)}>
                Back
              </button>
            ) : null}
            <button
              type="button"
              className={clsx("ckc-btn is-big is-go", step === 3 && "is-pay")}
              disabled={step === 3 && (submitting || (payable > 0.01 && !gateway))}
              aria-busy={step === 3 && submitting}
              onClick={() => {
                if (step === 1) goToDelivery();
                else if (step === 2) goToPayment();
                else void submitOrder();
              }}
            >
              {step === 3 && submitting ? <span className="ckc-spin" aria-hidden /> : null}
              {nextLabel}
            </button>
            <p className="ckc-bar-hint">{nextHint}</p>
          </div>
        )}
      </div>
    </div>
  );
}
