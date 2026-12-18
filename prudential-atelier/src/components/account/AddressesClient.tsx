"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { MapPin, Plus } from "lucide-react";
import { COUNTRIES } from "@/lib/geo/countries";
import { NIGERIA_STATES } from "@/lib/geo/nigeria-states";
import { ClientDialog } from "./ClientDialog";

export type SavedAddress = {
  id: string;
  label: string | null;
  firstName: string;
  lastName: string;
  phone: string;
  street: string;
  addressLine2: string | null;
  postalCode: string | null;
  city: string;
  state: string;
  country: string;
  isDefault: boolean;
};

const LABELS = ["Home", "Office", "Family"];

type Form = {
  label: string;
  otherLabel: string;
  firstName: string;
  lastName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
};

type Contact = { firstName: string; lastName: string; phone: string };

function formFor(a: SavedAddress | null, contact: Contact, first: boolean): Form {
  if (!a) {
    return {
      label: "Home", otherLabel: "", ...contact, line1: "", line2: "", city: "", state: "Lagos",
      postalCode: "", country: "NG", isDefault: first,
    };
  }
  const known = LABELS.includes(a.label ?? "");
  return {
    label: known ? a.label! : "Other",
    otherLabel: known ? "" : (a.label ?? ""),
    firstName: a.firstName, lastName: a.lastName, phone: a.phone, line1: a.street, line2: a.addressLine2 ?? "",
    city: a.city, state: a.state, postalCode: a.postalCode ?? "", country: a.country, isDefault: a.isDefault,
  };
}

function problems(f: Form): Partial<Record<keyof Form, string>> {
  const p: Partial<Record<keyof Form, string>> = {};
  if (!f.firstName.trim()) p.firstName = "Enter a first name";
  if (!f.lastName.trim()) p.lastName = "Enter a last name";
  if (f.phone.replace(/\D/g, "").length < 7) p.phone = "Enter a phone number";
  if (f.line1.trim().length < 3) p.line1 = "Enter the street address";
  if (!f.city.trim()) p.city = "Enter a city";
  if (!f.state.trim()) p.state = "Enter a state";
  return p;
}

const countryName = (code: string) => COUNTRIES.find((c) => c.code === code)?.name ?? code;

export function AddressesClient({ addresses, contact }: { addresses: SavedAddress[]; contact: Contact }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SavedAddress | null>(null);
  const [form, setForm] = useState<Form>(() => formFor(null, contact, true));
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const start = (a: SavedAddress | null) => {
    setEditing(a);
    setForm(formFor(a, contact, addresses.length === 0));
    setErrors({});
    setConfirmRemove(false);
    setOpen(true);
  };
  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function call(url: string, init: RequestInit, done: string) {
    setBusy(true);
    try {
      const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } });
      const data = (await res.json().catch(() => ({}))) as { error?: unknown };
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : "Please check the address and try again.");
      toast.success(done);
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function save() {
    const found = problems(form);
    setErrors(found);
    const firstBad = Object.keys(found)[0];
    if (firstBad) {
      document.getElementById(`address-${firstBad}`)?.focus();
      return;
    }
    const payload = {
      label: (form.label === "Other" ? form.otherLabel.trim() : form.label) || null,
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      phone: form.phone.trim(),
      line1: form.line1.trim(),
      line2: form.line2.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      postalCode: form.postalCode.trim(),
      country: form.country,
      isDefault: form.isDefault,
    };
    void call(
      editing ? `/api/account/addresses/${editing.id}` : "/api/account/addresses",
      { method: editing ? "PATCH" : "POST", body: JSON.stringify(payload) },
      editing ? "Address updated" : "Address saved",
    );
  }

  const field = (key: keyof Form, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="calm-cd-field">
      <span>{label}</span>
      <input
        id={`address-${key}`}
        className="calm-cd-input"
        value={String(form[key])}
        onChange={(e) => set(key, e.target.value as Form[typeof key])}
        aria-invalid={Boolean(errors[key])}
        aria-describedby={errors[key] ? `address-${key}-error` : undefined}
        {...props}
      />
      {errors[key] ? (
        <p id={`address-${key}-error`} className="calm-cd-error">
          {errors[key]}
        </p>
      ) : null}
    </label>
  );

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="calm-account-title">Addresses</h1>
          <p className="calm-account-lede">Where we deliver to you</p>
        </div>
        <button type="button" className="calm-account-btn" onClick={() => start(null)}>
          <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden />
          Add address
        </button>
      </div>

      {addresses.length === 0 ? (
        <div className="calm-account-card flex flex-col items-center px-6 py-14 text-center">
          <MapPin className="h-9 w-9 text-sand" strokeWidth={1.25} aria-hidden />
          <p className="mt-4 font-display text-2xl text-choc dark:text-cream">No saved addresses yet</p>
          <p className="mt-2 font-sans text-sm text-text-mid">Add one and we fill it in for you at checkout.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {addresses.map((a, i) => (
            <article
              key={a.id}
              className="calm-account-card calm-account-rise flex flex-col overflow-hidden"
              style={{ "--d": `${0.1 + Math.min(i, 8) * 0.04}s` } as React.CSSProperties}
            >
              <div className="calm-account-swatch relative h-[96px]" data-tone={(i + 4) % 5}>
                {a.isDefault ? (
                  <span className="calm-chip absolute left-2.5 top-2.5" data-tone="done">
                    Default
                  </span>
                ) : null}
              </div>
              <div className="flex flex-1 flex-col gap-1 px-4 py-3.5">
                <p className="font-sans text-[15px] font-medium text-choc dark:text-cream">
                  {a.label || `${a.firstName} ${a.lastName}`}
                </p>
                <p className="font-sans text-[13px] text-text-mid">
                  {a.label ? `${a.firstName} ${a.lastName} · ` : ""}
                  {a.phone}
                </p>
                <p className="mt-1 font-sans text-[14px] leading-relaxed text-text-dark">
                  {a.street}
                  {a.addressLine2 ? `, ${a.addressLine2}` : ""}
                  <br />
                  {a.city}, {a.state} · {countryName(a.country)}
                </p>
                <button
                  type="button"
                  className="calm-account-btn-ghost mt-auto self-start"
                  onClick={() => start(a)}
                  aria-label={`Edit ${a.label || `${a.street}, ${a.city}`}`}
                >
                  Edit
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <ClientDialog
        open={open}
        onOpenChange={setOpen}
        title={editing ? "Edit address" : "Add an address"}
        sub="Where should we deliver?"
        footer={
          <>
            {editing && addresses.length > 1 ? (
              <button
                type="button"
                className="calm-cd-btn-ghost calm-cd-danger mr-auto"
                disabled={busy}
                onClick={() =>
                  confirmRemove
                    ? void call(`/api/account/addresses/${editing.id}`, { method: "DELETE" }, "Address removed")
                    : setConfirmRemove(true)
                }
              >
                {confirmRemove ? "Yes, remove it" : "Remove"}
              </button>
            ) : null}
            <button type="button" className="calm-cd-btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="button" className="calm-cd-btn" disabled={busy} onClick={save}>
              {busy ? "Saving" : "Save address"}
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div role="group" aria-label="Call it">
            <p className="mb-1.5 text-[13px] text-text-mid">Call it</p>
            <div className="flex flex-wrap gap-2">
              {[...LABELS, "Other"].map((l) => (
                <button
                  key={l}
                  type="button"
                  className="calm-cd-chip"
                  aria-pressed={form.label === l}
                  onClick={() => set("label", l)}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          {form.label === "Other" ? field("otherLabel", "Name for this address", { maxLength: 40, placeholder: "Optional" }) : null}
          <div className="grid gap-3.5 sm:grid-cols-2">
            {field("firstName", "First name", { autoComplete: "given-name" })}
            {field("lastName", "Last name", { autoComplete: "family-name" })}
          </div>
          {field("phone", "Phone (for the rider)", { type: "tel", autoComplete: "tel" })}
          {field("line1", "Street address", { autoComplete: "address-line1", placeholder: "House number and street" })}
          {field("line2", "Flat, estate or landmark", { autoComplete: "address-line2", placeholder: "Optional" })}
          <div className="grid gap-3.5 sm:grid-cols-3">
            {field("city", "City", { autoComplete: "address-level2" })}
            {form.country === "NG" ? (
              <label className="calm-cd-field">
                <span>State</span>
                <select
                  id="address-state"
                  className="calm-cd-input"
                  value={form.state}
                  aria-invalid={Boolean(errors.state)}
                  onChange={(e) => set("state", e.target.value)}
                >
                  <option value="">Choose</option>
                  {/* An older address may hold a spelling that is not on the list: keep it. */}
                  {form.state && !(NIGERIA_STATES as readonly string[]).includes(form.state) ? (
                    <option value={form.state}>{form.state}</option>
                  ) : null}
                  {NIGERIA_STATES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                {errors.state ? <p className="calm-cd-error">{errors.state}</p> : null}
              </label>
            ) : (
              field("state", "State or region", { autoComplete: "address-level1" })
            )}
            <label className="calm-cd-field">
              <span>Country</span>
              <select
                className="calm-cd-input"
                value={form.country}
                onChange={(e) => {
                  set("country", e.target.value);
                  set("state", e.target.value === "NG" ? "Lagos" : "");
                }}
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {form.country !== "NG" ? field("postalCode", "Postcode", { autoComplete: "postal-code" }) : null}
          <div className="flex items-center gap-4 border-t border-sand/60 pt-3.5">
            <div className="min-w-0 flex-1">
              <p id="address-default" className="text-[15px] font-medium text-choc dark:text-cream">
                Use this address first
              </p>
              <p className="text-[13px] text-text-mid">We fill it in for you at checkout.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-labelledby="address-default"
              aria-checked={form.isDefault}
              // One address is always the first choice: choose another instead of switching this off.
              disabled={addresses.length === 0 || Boolean(editing?.isDefault)}
              className="calm-cd-toggle"
              onClick={() => set("isDefault", !form.isDefault)}
            />
          </div>
        </div>
      </ClientDialog>
    </div>
  );
}
