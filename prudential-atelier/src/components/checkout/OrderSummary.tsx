"use client";

import Image from "next/image";
import type { CartItem } from "@/store/cartStore";
import { formatPrice, type ExchangeRatesNGN, type ShopCurrency } from "@/lib/currency";
import { cartLineAmountInCurrency, extrasAmountInCurrency } from "@/lib/pricing";
import { cashSpendNGN, purchasePointsFromSpend } from "@/lib/points-value";
import { useEffect, useState } from "react";
import { ChevronDown, ShoppingBag, Truck } from "lucide-react";
import { useMadeThenShippedCopy } from "@/components/layout/ProductionTimeContext";

interface CouponResult {
  valid: boolean;
  discountNGN: number;
  isFreeShipping: boolean;
}

export function OrderSummary({
  items,
  couponResult,
  pointsToRedeem,
  pointsValueNGN,
  shippingCostNGN,
  shippingIsFree,
  shippingQuoted,
  currency,
  pointsPer100,
}: {
  items: CartItem[];
  couponResult: CouponResult | null;
  pointsToRedeem: number;
  pointsValueNGN: number;
  shippingCostNGN: number | null;
  shippingIsFree?: boolean;
  shippingQuoted?: boolean;
  currency: ShopCurrency;
  /** Points earned per ₦100 paid for the pieces, at this client's level. */
  pointsPer100: number;
}) {
  const [open, setOpen] = useState(false);
  const madeCopy = useMadeThenShippedCopy();
  const [rates, setRates] = useState<ExchangeRatesNGN>({ NGN: 1, USD: 0.00065, GBP: 0.00052 });

  useEffect(() => {
    void fetch("/api/currency/rates")
      .then((r) => r.json())
      .then((j: ExchangeRatesNGN) => {
        if (typeof j.USD === "number" && j.USD > 0) {
          setRates({ NGN: 1, USD: j.USD, GBP: j.GBP > 0 ? j.GBP : 0.00052 });
        }
      })
      .catch(() => undefined);
  }, []);

  const subtotalNGN = items.reduce((s, i) => s + i.priceNGN * i.quantity, 0);
  const disc = couponResult?.valid ? couponResult.discountNGN : 0;
  const ship = shippingCostNGN ?? 0;
  const ptsValue = pointsValueNGN;
  const totalNGN = Math.max(0, subtotalNGN + ship - disc);
  const remainingNGN = Math.max(0, totalNGN - ptsValue);
  const extrasNGN = ship - disc;
  const subtotalShopper = items.reduce((s, i) => s + cartLineAmountInCurrency(i, currency, rates), 0);
  const remainingShopper = Math.max(
    0,
    subtotalShopper + extrasAmountInCurrency(extrasNGN, currency, rates) - extrasAmountInCurrency(ptsValue, currency, rates),
  );

  const fmtLine = (item: CartItem) => formatPrice(cartLineAmountInCurrency(item, currency, rates), currency);
  const fmtExtra = (n: number) => formatPrice(extrasAmountInCurrency(n, currency, rates), currency);

  const pieces = items.reduce((n, i) => n + i.quantity, 0);
  const earn = purchasePointsFromSpend(cashSpendNGN(subtotalNGN - disc, ptsValue), pointsPer100);
  const total = formatPrice(remainingShopper, currency);

  return (
    <div className="ckc-sum" data-open={open ? "" : undefined}>
      {/* Phones: the order folds into one line that always shows the total. */}
      <button type="button" className="ckc-sum-fold" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <ShoppingBag aria-hidden />
        <span>{open ? "Hide your order" : "Show your order"}</span>
        <ChevronDown aria-hidden className="ckc-sum-chev" />
        <strong>{total}</strong>
      </button>
      <div className="ckc-sum-body">
        <div className="ckc-sum-head">
          <h2>Your order</h2>
          <span>
            {pieces} {pieces === 1 ? "piece" : "pieces"}
          </span>
        </div>
        <ul className="ckc-sum-items">
          {items.map((i) => (
            <li key={i.id}>
              <div className="ckc-thumb">
                <div>{i.imageUrl ? <Image src={i.imageUrl} alt="" fill className="object-cover" sizes="52px" /> : null}</div>
                <span aria-label={`Quantity ${i.quantity}`}>{i.quantity}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p>{i.productName}</p>
                <p className="ckc-mut">
                  {[i.optionLabel, i.sizeMode === "CUSTOM" ? "Made to measure" : i.size ? `Size ${i.size}` : null, i.color]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <p className="ckc-num">{fmtLine(i)}</p>
            </li>
          ))}
        </ul>
        <dl className="ckc-sum-rows">
          <div>
            <dt>Subtotal</dt>
            <dd>{formatPrice(subtotalShopper, currency)}</dd>
          </div>
          {disc > 0 ? (
            <div className="is-off">
              <dt>Coupon</dt>
              <dd>−{fmtExtra(disc)}</dd>
            </div>
          ) : null}
          {ptsValue > 0 ? (
            <div className="is-off">
              <dt>Prudent Points ({pointsToRedeem.toLocaleString()})</dt>
              <dd>−{fmtExtra(ptsValue)}</dd>
            </div>
          ) : null}
          <div>
            <dt>Delivery</dt>
            <dd>
              {shippingCostNGN == null
                ? "Next step"
                : shippingQuoted
                  ? "Quoted after packing"
                  : shippingIsFree || ship === 0
                    ? <span className="ckc-free">Free</span>
                    : fmtExtra(ship)}
            </dd>
          </div>
        </dl>
        <div className="ckc-sum-total">
          <span>{ptsValue > 0 ? "To pay" : "Total"}</span>
          <span>{total}</span>
        </div>
        {ptsValue > 0 && remainingNGN > 0.01 && ship > 0 ? (
          <p className="ckc-note">Points cover the pieces only. Delivery is paid in cash.</p>
        ) : null}
        <p className="ckc-note ckc-note-icon">
          <Truck aria-hidden />
          <span>
            {madeCopy}
            {earn > 0 ? ` You'll earn about ${earn.toLocaleString()} Prudent Points.` : ""}
          </span>
        </p>
      </div>
    </div>
  );
}
