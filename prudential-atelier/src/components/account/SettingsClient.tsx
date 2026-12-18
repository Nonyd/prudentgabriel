"use client";

import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import { NETWORK_ERROR_MESSAGE, authResponseMessage, submitPasswordChange } from "@/lib/client-auth";
import toast from "react-hot-toast";
import { PasswordField } from "@/components/ui/PasswordField";
import { BirthdayField } from "@/components/common/BirthdayField";
import { UploadProgressBar } from "@/components/ui/UploadProgressBar";
import { xhrPostFormData } from "@/lib/admin-upload-xhr";
import { MARKETING_CONSENT_LABEL } from "@/lib/marketing-consent-copy";

const CARD = "calm-account-card px-[22px] py-[18px]";
const LABEL = "block font-sans text-[13px] text-text-mid";
const FIELD_BARE =
  "w-full min-h-[44px] rounded-xl border border-sand bg-bg-card px-3.5 font-sans text-[15px] text-choc dark:text-cream";
const FIELD = `mt-1.5 ${FIELD_BARE}`;

type MarketingState = { optedIn: boolean; consentAt: string | null; source: string | null };

type Prefs = {
  orderStage: boolean;
  newCollections: boolean;
  eventReminders: boolean;
};

export function SettingsClient({
  initial,
  prefs: initialPrefs,
}: {
  initial: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    image: string | null;
  };
  prefs: Prefs;
}) {
  const [firstName, setFirstName] = useState(initial.firstName);
  const [lastName, setLastName] = useState(initial.lastName);
  const [phone, setPhone] = useState(initial.phone ?? "");
  const [image, setImage] = useState(initial.image ?? "");
  const [prefs, setPrefs] = useState(initialPrefs);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [photoProgress, setPhotoProgress] = useState<number | null>(null);
  const [marketing, setMarketing] = useState<MarketingState | null>(null);
  const [marketingSaving, setMarketingSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let live = true;
    fetch("/api/account/marketing")
      .then((r) => (r.ok ? (r.json() as Promise<MarketingState>) : null))
      .then((j) => {
        if (live && j) setMarketing(j);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  async function setMarketingConsent(optIn: boolean) {
    setMarketingSaving(true);
    try {
      const res = await fetch("/api/account/marketing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optIn }),
      });
      if (!res.ok) {
        toast.error(await authResponseMessage(res, "Could not save your choice."));
        return;
      }
      setMarketing((await res.json()) as MarketingState);
      toast.success(optIn ? "You will hear about new collections and private events" : "Marketing emails turned off");
    } catch {
      toast.error(NETWORK_ERROR_MESSAGE);
    } finally {
      setMarketingSaving(false);
    }
  }

  async function downloadData() {
    setExporting(true);
    try {
      const res = await fetch("/api/account/export");
      if (!res.ok) {
        toast.error(await authResponseMessage(res, "Could not prepare your data."));
        return;
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "prudent-gabriel-data.json";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(NETWORK_ERROR_MESSAGE);
    } finally {
      setExporting(false);
    }
  }

  async function saveProfile() {
    const res = await fetch("/api/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ firstName, lastName, phone, image: image || "" }),
    });
    if (res.ok) toast.success("Profile updated");
    else toast.error("Update failed");
  }

  async function savePrefs() {
    const res = await fetch("/api/account/profile/merged", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notificationPrefs: prefs }),
    });
    if (res.ok) toast.success("Preferences saved");
    else toast.error("Save failed");
  }

  async function changePassword() {
    const result = await submitPasswordChange("/api/account/password", { currentPassword, newPassword, confirmPassword });
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
      toast.success("Password updated. Please sign in with your new password.");
      // The change ended every session, this one included: sign out cleanly.
      await signOut({ callbackUrl: "/auth/login?reason=password-changed" });
  }

  async function deleteAccount() {
    let res: Response;
    try {
      res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "DELETE" }),
      });
    } catch {
      toast.error(NETWORK_ERROR_MESSAGE);
      return;
    }
    if (res.ok) {
      await signOut({ callbackUrl: "/" });
    } else toast.error(await authResponseMessage(res, "Could not close your account."));
  }

  async function uploadPhoto(file: File) {
    const fd = new FormData();
    fd.append("file", file);
    setPhotoProgress(0);
    try {
      const j = (await xhrPostFormData("/api/account/upload", fd, {
        onProgress: setPhotoProgress,
        credentials: true,
      })) as { url: string };
      setImage(j.url);
    } catch {
      toast.error("Upload failed");
    } finally {
      setPhotoProgress(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <header className="calm-account-rise">
        <h1 className="calm-account-title">Settings</h1>
        <p className="calm-account-lede">Your details, how we keep in touch, and your account</p>
      </header>

      <section className={`${CARD} calm-account-rise`} style={{ ["--d" as string]: "0.04s" }}>
        <h2 className="calm-account-h2">Personal information</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className={LABEL}>
            First name
            <input value={firstName} onChange={(e) => setFirstName(e.target.value)} className={FIELD} />
          </label>
          <label className={LABEL}>
            Last name
            <input value={lastName} onChange={(e) => setLastName(e.target.value)} className={FIELD} />
          </label>
          <label className={`${LABEL} sm:col-span-2`}>
            Email (read-only)
            <input value={initial.email} disabled className={`${FIELD} opacity-70`} />
          </label>
          <label className={`${LABEL} sm:col-span-2`}>
            Phone
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className={FIELD} />
          </label>
          <div className="sm:col-span-2">
            <label className={LABEL}>
              Profile photo
              <input
                type="file"
                accept="image/*"
                disabled={photoProgress !== null}
                onChange={(e) => e.target.files?.[0] && uploadPhoto(e.target.files[0])}
                className="mt-1.5 w-full font-sans text-sm text-text-mid file:mr-3 file:min-h-[40px] file:rounded-full file:border file:border-sand file:bg-transparent file:px-4 file:font-sans file:text-sm file:text-choc dark:file:text-cream"
              />
            </label>
            <UploadProgressBar value={photoProgress} label="Photo" tone="storefront" className="mt-2" />
          </div>
        </div>
        <button type="button" onClick={saveProfile} className="calm-account-btn mt-5">
          Save
        </button>
      </section>

      <section className={`${CARD} calm-account-rise`} style={{ ["--d" as string]: "0.06s" }}>
        <BirthdayField tone="storefront" />
      </section>

      <section className={`${CARD} calm-account-rise`} style={{ ["--d" as string]: "0.08s" }}>
        <h2 className="calm-account-h2">Tell me by email</h2>
        <ul className="mt-2" role="list">
          {(
            [
              ["orderStage", "When my order moves on", "Email me when my order advances a stage"],
              [
                "eventReminders",
                "Before my saved dates",
                "Email me 60 days, 30 days, and 14 days before my saved event dates",
              ],
            ] as const
          ).map(([key, title, label], i) => (
            <li
              key={key}
              className={`flex items-center justify-between gap-4 py-3.5 ${i > 0 ? "border-t border-sand/50" : ""}`}
            >
              <span className="min-w-0 font-sans text-[15px] text-choc dark:text-cream">
                {title}
                <span className="mt-0.5 block text-[13px] text-text-mid">{label}</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={prefs[key]}
                aria-label={label}
                onClick={() => setPrefs((p) => ({ ...p, [key]: !p[key] }))}
                className="calm-account-toggle"
              />
            </li>
          ))}
        </ul>
        <button type="button" onClick={savePrefs} className="calm-account-btn mt-4">
          Save preferences
        </button>
      </section>

      <section className={`${CARD} calm-account-rise`} style={{ ["--d" as string]: "0.1s" }}>
        <h2 className="calm-account-h2">Marketing emails</h2>
        <div className="mt-3 flex items-start justify-between gap-4">
          <span className="min-w-0 font-sans text-[15px] text-choc dark:text-cream">
            {MARKETING_CONSENT_LABEL}
            <span className="mt-1 block text-[13px] text-text-mid">
              {marketing?.optedIn && marketing.consentAt
                ? `On since ${new Date(marketing.consentAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}.`
                : "Off. Emails about your orders, bookings and account still reach you."}
            </span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={marketing?.optedIn ?? false}
            aria-label="Marketing emails"
            disabled={marketing === null || marketingSaving}
            onClick={() => void setMarketingConsent(!(marketing?.optedIn ?? false))}
            className="calm-account-toggle disabled:opacity-50"
          />
        </div>
      </section>

      <section className={`${CARD} calm-account-rise`} style={{ ["--d" as string]: "0.12s" }}>
        <h2 className="calm-account-h2">Password</h2>
        <div className="mt-4 space-y-3">
          <PasswordField
            placeholder="Current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className={FIELD_BARE}
          />
          <PasswordField
            placeholder="New password (min 8 chars)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
            className={FIELD_BARE}
          />
          <PasswordField
            placeholder="Confirm new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            className={FIELD_BARE}
          />
        </div>
        <button type="button" onClick={changePassword} className="calm-account-btn mt-5">
          Update password
        </button>
      </section>

      <section className={`${CARD} calm-account-rise`} style={{ ["--d" as string]: "0.14s" }}>
        <h2 className="calm-account-h2">Your data</h2>
        <p className="mt-2 font-sans text-sm leading-relaxed text-text-mid">
          Download a copy of the personal data we hold about you: your profile, addresses, measurements,
          orders, payments, bookings, commissions, reviews, points and chats.
        </p>
        <button
          type="button"
          onClick={() => void downloadData()}
          disabled={exporting}
          className="calm-account-btn-ghost mt-4"
        >
          {exporting ? "Preparing…" : "Download my data"}
        </button>
      </section>

      <section
        className="calm-account-rise rounded-2xl border border-[#e9c9cf] bg-[#fbf1f2] px-[22px] py-[18px] dark:border-error/30 dark:bg-error-soft"
        style={{ ["--d" as string]: "0.16s" }}
      >
        <h2 className="font-display text-[22px] font-semibold text-[#6b1c2a] dark:text-error">Close my account</h2>
        <p className="mt-2 font-sans text-sm leading-relaxed text-[#6b1c2a] dark:text-error">
          Close your account and erase your personal details: addresses, measurements, style profile,
          moodboards, event dates, wishlist, saved cards, chats and marketing preferences. Orders,
          payments, invoices and commission records are kept, as the law requires us to keep
          financial records. This cannot be undone.
        </p>
        <button
          type="button"
          onClick={() => setDeleteOpen(true)}
          className="mt-4 inline-flex min-h-[44px] items-center rounded-full border border-[#6b1c2a] px-5 font-sans text-[15px] font-medium text-[#6b1c2a] transition-colors hover:bg-[#6b1c2a] hover:text-[#f7f2ec] dark:border-error dark:text-error"
        >
          Delete my account
        </button>
      </section>

      {deleteOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Delete my account"
        >
          <div className="calm-account-card w-full max-w-md p-6 shadow-xl">
            <p className="font-sans text-sm text-choc dark:text-cream">
              Type DELETE to close your account. You may want to download your data first.
            </p>
            <input value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} className={FIELD} />
            <div className="mt-4 flex justify-end gap-3">
              <button type="button" onClick={() => setDeleteOpen(false)} className="calm-account-btn-ghost">
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteConfirm !== "DELETE"}
                onClick={deleteAccount}
                className="inline-flex min-h-[44px] items-center rounded-full bg-[#6b1c2a] px-5 font-sans text-[15px] font-medium text-[#f7f2ec] disabled:opacity-50"
              >
                Delete account
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
