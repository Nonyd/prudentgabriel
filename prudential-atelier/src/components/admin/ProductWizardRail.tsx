"use client";

import { Check } from "lucide-react";
import { cn, formatNGN } from "@/lib/utils";
import { minEffectiveNGN, type PricedVariant } from "@/lib/pricing";
import {
  PRODUCT_WIZARD_STEPS,
  missingPublishNeeds,
  publishNeedsFor,
  wizardStepComplete,
  wizardStepHint,
  type PublishSnapshot,
} from "@/lib/product-wizard";

type Props = {
  step: number;
  onStep: (index: number) => void;
  snapshot: PublishSnapshot;
};

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Four steps across the top: a bar, a numbered circle (a tick once the work is there) and a hint. */
export function ProductWizardRail({ step, onStep, snapshot }: Props) {
  return (
    <nav aria-label="Product steps" className="calm-steps-root">
      <ol className="calm-steps-rail">
        {PRODUCT_WIZARD_STEPS.map((s, i) => {
          const hint = wizardStepHint(i, snapshot);
          // An optional step always counts as complete; it only gets a tick if there was work to do.
          const done = wizardStepComplete(i, snapshot) && hint !== "Optional";
          return (
            <li key={s.id} className="min-w-0">
              <button
                type="button"
                onClick={() => onStep(i)}
                aria-current={step === i ? "step" : undefined}
                data-done={done ? "" : undefined}
                className="calm-steps-step"
              >
                <span className="calm-steps-row">
                  <span className="calm-steps-dot" aria-hidden>
                    {done ? <Check className="h-3.5 w-3.5" strokeWidth={2.4} /> : i + 1}
                  </span>
                  <span className="calm-steps-words">
                    <span className="calm-steps-name">{s.label}</span>
                    {/* The last step's full list is in the "In the shop" card. */}
                    <span className="calm-steps-hint">{s.id === "publish" && !done ? "Not ready yet" : hint}</span>
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

type PreviewSnapshot = Omit<PublishSnapshot, "images"> & {
  images?: { url?: string; isPrimary?: boolean }[];
  isOnSale?: boolean;
  optionGroup?: { options?: { priceAdjustmentNGN?: number | null }[] } | null;
};

/** How the piece will look in the shop so far, and what it still needs before it can go live. */
export function ProductWizardPreview({ snapshot, live }: { snapshot: PreviewSnapshot; live: boolean }) {
  const photo = snapshot.images?.find((im) => im.isPrimary && im.url) ?? snapshot.images?.find((im) => im.url);
  const priced = (snapshot.variants ?? []).filter((v) => Number(v.priceNGN) > 0) as PricedVariant[];
  const price = priced.length
    ? minEffectiveNGN(priced, Boolean(snapshot.isOnSale), snapshot.optionGroup?.options)
    : Number(snapshot.basePriceNGN) || 0;
  const missing = new Set(missingPublishNeeds(snapshot).map((n) => n.id));

  return (
    <aside aria-label="In the shop" className="calm-steps-root calm-steps-preview card-surface rounded-2xl p-5 font-sans">
      <h2 className="font-display text-[24px] font-semibold text-ink">In the shop</h2>
      <div className="calm-steps-pic mt-2.5">
        {photo?.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo.url} alt="" />
        ) : (
          <span className="text-sm text-text-mid">No photo yet</span>
        )}
      </div>
      <p className={cn("mt-3 break-words text-base font-medium", snapshot.name?.trim() ? "text-ink" : "text-text-mid")}>
        {snapshot.name?.trim() || "No name yet"}
      </p>
      <p className="mt-0.5 text-sm text-text-mid">{price > 0 ? formatNGN(price) : "No price yet"}</p>
      <div className="mt-3 border-t border-sand pt-3">
        <p className="text-13px text-text-mid">{live ? "Needed to stay in the shop" : "Needed before it can go live"}</p>
        <ul className="calm-steps-needs mt-2.5">
          {publishNeedsFor(snapshot.category).map((need) => {
            const done = !missing.has(need.id);
            return (
              <li key={need.id} data-done={done ? "" : undefined} className="text-sm text-ink">
                <span className="calm-steps-dot" aria-hidden>
                  {done ? <Check className="h-3 w-3" strokeWidth={2.6} /> : null}
                </span>
                {capital(need.label)}
                <span className="sr-only">{done ? "(done)" : "(still needed)"}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
