"use client";

import { useEffect, useState, type ComponentProps } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { Coupon } from "@prisma/client";
import toast from "react-hot-toast";
import { X, Lock } from "lucide-react";
import { formatNGN } from "@/lib/utils";
import { SEED_SHOP_CATEGORIES, UNCATEGORIZED_SLUG } from "@/lib/shop-category-slug";

const formSchema = z
  .object({
    code: z.string().min(3, "Use at least 3 letters or numbers.").max(30, "Use 30 letters or fewer."),
    description: z.string().optional(),
    type: z.enum(["PERCENTAGE", "FIXED_AMOUNT", "FREE_SHIPPING"]),
    value: z.number("Type a number.").min(0, "This cannot be less than 0."),
    minOrderNGN: z.number("Type a number, or leave it empty.").optional(),
    maxUsesTotal: z.number("Type a number, or leave it empty.").int("Use a whole number.").optional().nullable(),
    maxUsesPerUser: z.number("Type a number.").int("Use a whole number.").min(1, "At least 1."),
    appliesToAll: z.boolean(),
    categoryScope: z.array(z.string()),
    isActive: z.boolean(),
    startsAt: z.string().min(1, "Choose a start date."),
    expiresAt: z.string().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.type === "PERCENTAGE" && data.value > 100) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "The most is 100%." });
    }
  });

type FormValues = z.infer<typeof formSchema>;

const FALLBACK_CATEGORIES = SEED_SHOP_CATEGORIES.filter((c) => c.slug !== UNCATEGORIZED_SLUG);

function toYmd(d: Date) {
  return d.toISOString().slice(0, 10);
}

function ymdInDays(days: number) {
  const end = new Date();
  end.setDate(end.getDate() + days);
  return toYmd(end);
}

/** An empty box means "not set", never a broken number that silently blocks the save. */
const numberOr =
  <T extends null | undefined>(empty: T) =>
  (v: unknown) =>
    v === "" || v === null || v === undefined ? empty : Number(v);

function sayDate(ymd: string) {
  return new Date(ymd).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** What the form will do at checkout, in words (the rules live in src/lib/coupon.ts). */
function couponSentence(v: FormValues, categories: Array<{ slug: string; label: string }>): string {
  const min = Number(v.minOrderNGN);
  const picked = v.appliesToAll
    ? []
    : v.categoryScope.map((slug) => categories.find((c) => c.slug === slug)?.label ?? slug);
  let orders = min > 0 ? `orders of ${formatNGN(min)} or more` : picked.length ? "orders" : "any order";
  if (picked.length) {
    const list = picked.length === 1 ? picked[0] : `${picked.slice(0, -1).join(", ")} or ${picked[picked.length - 1]}`;
    orders += ` with a piece from ${list}`;
  }

  const value = Number(v.value);
  const amount = value > 0 ? (v.type === "PERCENTAGE" ? `${value}%` : formatNGN(value)) : "nothing";
  const parts = [v.type === "FREE_SHIPPING" ? `gives free delivery on ${orders}` : `takes ${amount} off ${orders}`];

  const each = Number(v.maxUsesPerUser);
  if (each === 1) parts.push("once per client");
  else if (each > 1) parts.push(`up to ${each} times per client`);
  const total = Number(v.maxUsesTotal);
  if (total > 0) parts.push(total === 1 ? "for one use in all" : `for ${total.toLocaleString("en-NG")} uses in all`);
  if (v.startsAt && new Date(v.startsAt).getTime() > Date.now()) parts.push(`from ${sayDate(v.startsAt)}`);
  parts.push(v.expiresAt ? `until ${sayDate(v.expiresAt)}` : "with no end date");

  let text = `${parts.join(", ")}.`;
  if (!v.isActive) text += " It is switched off, so clients cannot use it.";
  else if (v.expiresAt && new Date(v.expiresAt).getTime() < Date.now()) text += " That date has passed, so it does not work now.";
  return text;
}

function SwitchRow({ title, hint, ...input }: { title: string; hint: string } & ComponentProps<"input">) {
  const id = `coupon-${input.name}`;
  return (
    <label className="calm-dialog-switchrow">
      <span>
        <b id={id}>{title}</b>
        <span className="calm-dialog-hint" id={`${id}-hint`}>
          {hint}
        </span>
      </span>
      <input
        {...input}
        type="checkbox"
        role="switch"
        aria-labelledby={id}
        aria-describedby={`${id}-hint`}
        className="calm-dialog-switch"
      />
    </label>
  );
}

const TYPE_CARDS = [
  { id: "PERCENTAGE", title: "Percent off", hint: "e.g. 15% off" },
  { id: "FIXED_AMOUNT", title: "Amount off", hint: "e.g. ₦10,000 off" },
  { id: "FREE_SHIPPING", title: "Free delivery", hint: "We pay the courier" },
] as const;

export function CouponFormModal({
  open,
  onOpenChange,
  coupon,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  coupon: Coupon | null;
  onSaved: () => void;
}) {
  const isEdit = Boolean(coupon);
  const [categories, setCategories] = useState<Array<{ slug: string; label: string }>>(FALLBACK_CATEGORIES);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      code: "",
      description: "",
      type: "PERCENTAGE",
      value: 10,
      minOrderNGN: undefined,
      maxUsesTotal: null,
      maxUsesPerUser: 1,
      appliesToAll: true,
      categoryScope: [],
      isActive: true,
      startsAt: toYmd(new Date()),
      expiresAt: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    void fetch("/api/admin/shop-categories", { credentials: "include" })
      .then((res) => res.json())
      .then((data: { items?: Array<{ slug: string; label: string }> }) => {
        const items = (data.items ?? []).filter((item) => item.slug !== UNCATEGORIZED_SLUG);
        if (items.length) setCategories(items);
      })
      .catch(() => {
        /* keep seed fallback */
      });
    if (coupon) {
      form.reset({
        code: coupon.code,
        description: coupon.description ?? "",
        type: coupon.type,
        value: coupon.value,
        minOrderNGN: coupon.minOrderNGN ?? undefined,
        maxUsesTotal: coupon.maxUsesTotal,
        maxUsesPerUser: coupon.maxUsesPerUser,
        appliesToAll: coupon.appliesToAll,
        categoryScope: coupon.categoryScope ?? [],
        isActive: coupon.isActive,
        startsAt: toYmd(new Date(coupon.startsAt)),
        expiresAt: coupon.expiresAt ? toYmd(new Date(coupon.expiresAt)) : "",
      });
    } else {
      form.reset({
        code: "",
        description: "",
        type: "PERCENTAGE",
        value: 10,
        minOrderNGN: undefined,
        maxUsesTotal: null,
        maxUsesPerUser: 1,
        appliesToAll: true,
        categoryScope: [],
        isActive: true,
        startsAt: toYmd(new Date()),
        expiresAt: "",
      });
    }
  }, [open, coupon, form]);

  const values = form.watch();
  const { type, appliesToAll } = values;
  const errors = form.formState.errors;
  const invalid = (name: keyof FormValues) => (errors[name] ? true : undefined);
  const fieldError = (name: keyof FormValues) =>
    errors[name]?.message ? (
      <span className="calm-dialog-error" role="alert">
        {errors[name]?.message}
      </span>
    ) : null;

  const checkCode = async () => {
    const code = form.getValues("code").trim().toUpperCase();
    if (isEdit || code.length < 3) return;
    const res = await fetch(`/api/admin/coupons/check?code=${encodeURIComponent(code)}`);
    const j = (await res.json()) as { exists?: boolean };
    if (j.exists) form.setError("code", { message: "Code already exists" });
  };

  const onSubmit = form.handleSubmit(async (values) => {
    // The save route has no way to take these away once set, so say so instead of pretending.
    if (isEdit && coupon?.expiresAt && !values.expiresAt?.trim()) {
      form.setError("expiresAt", { message: "An end date cannot be removed. Choose a later date." });
      return;
    }
    if (isEdit && coupon?.maxUsesTotal != null && values.maxUsesTotal == null) {
      form.setError("maxUsesTotal", { message: "A limit cannot be removed. Type a bigger number." });
      return;
    }
    const maxTotal =
      values.maxUsesTotal != null && Number.isFinite(values.maxUsesTotal) ? values.maxUsesTotal : undefined;
    const body: Record<string, unknown> = {
      description: values.description || undefined,
      type: values.type,
      value: values.type === "FREE_SHIPPING" ? 0 : values.value,
      // 0 means no smallest order, so emptying the box on an old coupon clears it.
      minOrderNGN: values.minOrderNGN ?? (isEdit && coupon?.minOrderNGN ? 0 : undefined),
      maxUsesTotal: maxTotal,
      maxUsesPerUser: values.maxUsesPerUser,
      appliesToAll: values.appliesToAll,
      categoryScope: values.appliesToAll ? [] : values.categoryScope,
      isActive: values.isActive,
      startsAt: new Date(values.startsAt).toISOString(),
      // Left out when empty: the API reads null as 1 Jan 1970, which would end the coupon at once.
      expiresAt: values.expiresAt?.trim() ? new Date(values.expiresAt).toISOString() : undefined,
    };
    if (!isEdit) {
      body.code = values.code.toUpperCase();
    }

    const url = isEdit ? `/api/admin/coupons/${coupon!.id}` : "/api/admin/coupons";
    const res = await fetch(url, {
      method: isEdit ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = (j as { error?: unknown }).error;
      toast.error(typeof message === "string" ? message : "Could not save. Please check the fields.");
      return;
    }
    toast.success(isEdit ? "Coupon saved" : "Coupon created");
    onOpenChange(false);
    onSaved();
  });

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="calm-dialog-veil z-[120]" />
        <Dialog.Content className="calm-dialog-panel z-[121]" data-size="one" data-lenis-prevent>
          <div className="calm-dialog-head">
            <div className="min-w-0 flex-1">
              <Dialog.Title className="calm-dialog-title">{isEdit ? "Edit coupon" : "New coupon"}</Dialog.Title>
              <Dialog.Description className="calm-dialog-sub">A code clients type at checkout</Dialog.Description>
            </div>
            <Dialog.Close className="calm-dialog-x" aria-label="Close">
              <X size={18} aria-hidden />
            </Dialog.Close>
          </div>

          <form noValidate className="calm-dialog-form" onSubmit={onSubmit}>
            <div className="calm-dialog-body">
              <p className="calm-dialog-summary">
                <b>{values.code?.trim().toUpperCase() || "This code"}</b> {couponSentence(values, categories)}
              </p>

              <div className="flex flex-col gap-1.5">
                <div className="calm-dialog-inline">
                  <label className="calm-dialog-field">
                    Code clients type
                    <input
                      {...form.register("code", { onBlur: () => void checkCode() })}
                      disabled={isEdit}
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      aria-invalid={invalid("code")}
                      className="calm-dialog-input uppercase"
                    />
                  </label>
                  {!isEdit ? (
                    <button
                      type="button"
                      className="calm-dialog-btn shrink-0"
                      onClick={() => {
                        const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
                        let s = "";
                        for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
                        form.clearErrors("code");
                        form.setValue("code", s);
                      }}
                    >
                      Make one up
                    </button>
                  ) : null}
                </div>
                {isEdit ? (
                  <p className="calm-dialog-hint flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    The code cannot be changed once it is made.
                  </p>
                ) : null}
                {fieldError("code")}
              </div>

              <label className="calm-dialog-field">
                Note (optional)
                <input {...form.register("description")} className="calm-dialog-input" />
              </label>

              <div role="radiogroup" aria-label="What it gives" className="calm-dialog-types">
                {TYPE_CARDS.map((t) => (
                  <label key={t.id} className="calm-dialog-type">
                    <input type="radio" value={t.id} {...form.register("type")} className="sr-only" />
                    <b>{t.title}</b>
                    <span className="calm-dialog-hint">{t.hint}</span>
                  </label>
                ))}
              </div>

              <div className="calm-dialog-grid" data-cols="4">
                {type !== "FREE_SHIPPING" ? (
                  <label className="calm-dialog-field">
                    {type === "PERCENTAGE" ? "Percent off" : "Amount off ₦"}
                    <input
                      type="number"
                      step="0.01"
                      inputMode="decimal"
                      {...form.register("value", { valueAsNumber: true })}
                      aria-invalid={invalid("value")}
                      className="calm-dialog-input"
                    />
                    {fieldError("value")}
                  </label>
                ) : null}
                <label className="calm-dialog-field">
                  Smallest order ₦
                  <input
                    type="number"
                    inputMode="numeric"
                    {...form.register("minOrderNGN", { setValueAs: numberOr(undefined) })}
                    aria-invalid={invalid("minOrderNGN")}
                    className="calm-dialog-input"
                    placeholder="Any"
                  />
                  {fieldError("minOrderNGN")}
                </label>
                <label className="calm-dialog-field">
                  Total uses
                  <input
                    type="number"
                    inputMode="numeric"
                    {...form.register("maxUsesTotal", { setValueAs: numberOr(null) })}
                    aria-invalid={invalid("maxUsesTotal")}
                    className="calm-dialog-input"
                    placeholder="No limit"
                  />
                  {fieldError("maxUsesTotal")}
                </label>
                <label className="calm-dialog-field">
                  Uses per client
                  <input
                    type="number"
                    inputMode="numeric"
                    {...form.register("maxUsesPerUser", { valueAsNumber: true })}
                    aria-invalid={invalid("maxUsesPerUser")}
                    className="calm-dialog-input"
                  />
                  {fieldError("maxUsesPerUser")}
                </label>
              </div>

              <div className="flex flex-col gap-2.5">
                <div className="calm-dialog-grid">
                  <label className="calm-dialog-field">
                    Starts
                    <input
                      type="date"
                      {...form.register("startsAt")}
                      aria-invalid={invalid("startsAt")}
                      className="calm-dialog-input"
                    />
                    {fieldError("startsAt")}
                  </label>
                  <label className="calm-dialog-field">
                    Ends (optional)
                    <input
                      type="date"
                      {...form.register("expiresAt")}
                      aria-invalid={invalid("expiresAt")}
                      className="calm-dialog-input"
                    />
                    {fieldError("expiresAt")}
                  </label>
                </div>
                <div role="group" aria-label="End it after" className="calm-dialog-picks items-center">
                  <span className="calm-dialog-hint" aria-hidden>
                    End it after
                  </span>
                  {[7, 30, 90].map((d) => (
                    <button
                      key={d}
                      type="button"
                      className="calm-dialog-pick"
                      aria-pressed={values.expiresAt === ymdInDays(d)}
                      onClick={() => {
                        form.clearErrors("expiresAt");
                        form.setValue("expiresAt", ymdInDays(d));
                      }}
                    >
                      {d} days
                    </button>
                  ))}
                </div>
              </div>

              <div className="calm-dialog-rule">
                <SwitchRow
                  title="Works on every product"
                  hint="Turn off to choose categories."
                  {...form.register("appliesToAll")}
                />
                {!appliesToAll ? (
                  <div>
                    <div role="group" aria-label="Categories" className="calm-dialog-picks">
                      {categories.map((c) => (
                        <label key={c.slug} className="calm-dialog-pick">
                          <input
                            type="checkbox"
                            className="sr-only"
                            checked={values.categoryScope.includes(c.slug)}
                            onChange={(e) => {
                              const cur = form.getValues("categoryScope");
                              form.setValue(
                                "categoryScope",
                                e.target.checked ? [...cur, c.slug] : cur.filter((x) => x !== c.slug),
                              );
                            }}
                          />
                          {c.label}
                        </label>
                      ))}
                    </div>
                    <p className="calm-dialog-hint mt-2">
                      {values.categoryScope.length
                        ? "The order needs at least one piece from these. The coupon then works on the whole order."
                        : "Choose at least one. With none chosen it works on every product."}
                    </p>
                  </div>
                ) : null}
                <SwitchRow
                  title="Coupon is active"
                  hint="When this is off, checkout refuses the code."
                  {...form.register("isActive")}
                />
              </div>
            </div>

            <div className="calm-dialog-foot">
              <Dialog.Close asChild>
                <button type="button" className="calm-dialog-btn">
                  Cancel
                </button>
              </Dialog.Close>
              <button type="submit" data-main disabled={form.formState.isSubmitting} className="calm-dialog-btn">
                {form.formState.isSubmitting ? "Saving…" : "Save coupon"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
