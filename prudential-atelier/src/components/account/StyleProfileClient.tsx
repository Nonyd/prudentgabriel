"use client";

import { useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import type { ClientProfile } from "@prisma/client";
import { ProductCardGrid } from "@/components/common/ProductCardGrid";
import type { ProductListItem } from "@/types/product";
import { styleProfileComplete } from "@/lib/style-profile";
import { BirthdayField } from "@/components/common/BirthdayField";

const SILHOUETTES = ["A-line", "Fitted", "Flowy", "Structured", "Wrap", "Oversized"];
const COLORS = ["Neutrals", "Earth tones", "Bold & Bright", "Pastels", "Monochrome", "Metallics"];
const OCCASIONS = ["Work", "Events", "Church", "Casual", "Bridal", "Black tie"];
const BUDGETS = ["₦50k–₦150k", "₦150k–₦350k", "₦350k–₦750k", "₦750k+"];

export function StyleProfileClient({
  profile,
  picks,
}: {
  profile: ClientProfile;
  picks: ProductListItem[];
}) {
  const [step, setStep] = useState(0);
  const [silhouettes, setSilhouettes] = useState<string[]>(profile.preferredSilhouettes);
  const [colors, setColors] = useState<string[]>(profile.preferredColors);
  const [occasions, setOccasions] = useState<string[]>(profile.occasions);
  const [budget, setBudget] = useState(profile.budgetRange ?? "");
  const [editing, setEditing] = useState(!styleProfileComplete(profile));
  const [saving, setSaving] = useState(false);

  function toggle(arr: string[], val: string, set: (v: string[]) => void) {
    set(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);
  }

  async function save() {
    setSaving(true);
    try {
      const res = await fetch("/api/account/profile/merged", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preferredSilhouettes: silhouettes,
          preferredColors: colors,
          occasions,
          budgetRange: budget || null,
        }),
      });
      if (!res.ok) throw new Error();
      setEditing(false);
      toast.success("Your style profile is saved");
    } catch {
      toast.error("Could not save profile");
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    const groups: [string, string[]][] = [
      ["Silhouettes", silhouettes],
      ["Colours", colors],
      ["Occasions", occasions],
    ];
    return (
      <div className="mx-auto flex max-w-5xl flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="calm-account-title">Style profile</h1>
            <p className="calm-account-lede">Helps us suggest pieces you will love</p>
          </div>
          <button type="button" onClick={() => setEditing(true)} className="calm-account-btn-ghost">
            Edit profile
          </button>
        </div>
        <section className="calm-account-card flex flex-col gap-4 px-5 py-5 sm:px-6">
          <h2 className="calm-account-h2 text-[24px]">What you like</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {groups.map(([label, chips]) =>
              chips.length ? (
                <div key={label}>
                  <p className="font-sans text-[13px] text-text-mid">{label}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {chips.map((c) => (
                      <span key={c} className="calm-chip" data-tone="neutral">
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null,
            )}
            {budget ? (
              <div>
                <p className="font-sans text-[13px] text-text-mid">Budget</p>
                <p className="mt-1.5 font-sans text-[15px] text-choc dark:text-cream">{budget}</p>
              </div>
            ) : null}
          </div>
          <p className="calm-account-inset px-3.5 py-2.5 font-sans text-[13px] text-text-mid">
            We read this before every consultation.
          </p>
        </section>
        <section className="mt-4 flex flex-col gap-3">
          <h2 className="calm-account-h2 text-[26px]">Picked for you</h2>
          <ProductCardGrid
            products={picks}
            mobileColumns={1}
            variant="teaser"
            className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 px-0"
          />
          <Link href="/rtw" className="calm-account-btn mt-4 self-start">
            Browse the full collection
          </Link>
        </section>
      </div>
    );
  }

  const steps = [
    {
      title: "What silhouettes do you love?",
      options: SILHOUETTES,
      selected: silhouettes,
      set: setSilhouettes,
    },
    {
      title: "Your colour palette",
      options: COLORS,
      selected: colors,
      set: setColors,
    },
    {
      title: "What occasions do you dress for?",
      options: OCCASIONS,
      selected: occasions,
      set: setOccasions,
    },
  ];

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div>
        <h1 className="calm-account-title">Style profile</h1>
        <p className="calm-account-lede">Step {step + 1} of 4</p>
      </div>
      <section className="calm-account-card flex flex-col gap-5 px-5 py-6 sm:px-7">
        <div
          className="calm-account-bar"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={4}
          aria-valuenow={step + 1}
          aria-label="Style profile progress"
        >
          <span
            className="transition-[width] duration-300"
            style={{ width: `${((step + 1) / 4) * 100}%`, background: "#442913" }}
          />
        </div>
        {step < 3 ? (
          <>
            <h2 className="calm-account-h2 text-[26px]">{steps[step]!.title}</h2>
            <div className="flex flex-wrap gap-2">
              {steps[step]!.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={steps[step]!.selected.includes(opt)}
                  onClick={() => toggle(steps[step]!.selected, opt, steps[step]!.set)}
                  className="calm-account-chip"
                >
                  {opt}
                </button>
              ))}
            </div>
            <div className="mt-2 flex justify-between gap-3">
              <button
                type="button"
                disabled={step === 0}
                onClick={() => setStep((s) => s - 1)}
                className="calm-account-btn-ghost"
              >
                Back
              </button>
              <button type="button" onClick={() => setStep((s) => s + 1)} className="calm-account-btn">
                Next
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 className="calm-account-h2 text-[26px]">Your typical budget range</h2>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Budget range">
              {BUDGETS.map((b) => (
                <label
                  key={b}
                  className="calm-account-chip cursor-pointer has-[:checked]:border-choc has-[:checked]:bg-choc has-[:checked]:text-ivory has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#c9a84c]"
                >
                  <input
                    type="radio"
                    name="budget"
                    checked={budget === b}
                    onChange={() => setBudget(b)}
                    className="sr-only"
                  />
                  {b}
                </label>
              ))}
            </div>
            <BirthdayField
              tone="storefront"
              hint="Optional. Day and month only: a birthday wish and 2,500 Prudent Points each year."
            />
            <div className="mt-2 flex justify-between gap-3">
              <button type="button" onClick={() => setStep((s) => s - 1)} className="calm-account-btn-ghost">
                Back
              </button>
              <button type="button" onClick={save} disabled={saving} className="calm-account-btn">
                {saving ? "Saving…" : "Complete profile"}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
