"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { DarkModeToggle } from "@/components/common/DarkModeToggle";
import { PasswordField } from "@/components/ui/PasswordField";

const LABEL = "block font-sans text-[13px] text-text-mid";
const FIELD_BARE =
  "w-full min-h-[44px] rounded-xl border border-sand bg-bg-card px-3.5 font-sans text-[15px] text-choc dark:text-cream";
const FIELD = `mt-1.5 ${FIELD_BARE}`;

export function ProfileFormClient({
  initial,
}: {
  initial: { firstName: string; lastName: string; email: string; phone: string; image: string };
}) {
  const [firstName, setFirstName] = useState(initial.firstName);
  const [lastName, setLastName] = useState(initial.lastName);
  const [phone, setPhone] = useState(initial.phone ?? "");
  const [saving, setSaving] = useState(false);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName, lastName, phone }),
      });
      if (!res.ok) throw new Error("Save failed");
      toast.success("Profile updated");
    } catch {
      toast.error("Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={saveProfile}
        className="calm-account-card calm-account-rise space-y-4 px-[22px] py-[18px]"
        style={{ ["--d" as string]: "0.04s" }}
      >
        <h2 className="calm-account-h2">About you</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={LABEL}>
            First name
            <input className={FIELD} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </label>
          <label className={LABEL}>
            Last name
            <input className={FIELD} value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </label>
        </div>
        <label className={LABEL}>
          Email (locked)
          <input className={`${FIELD} cursor-not-allowed opacity-60`} value={initial.email} readOnly disabled />
        </label>
        <label className={LABEL}>
          Phone
          <input className={FIELD} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        <button type="submit" disabled={saving} className="calm-account-btn">
          {saving ? "Saving…" : "Save changes"}
        </button>
      </form>

      <PasswordSection />

      <section
        className="calm-account-card calm-account-rise px-[22px] py-[18px]"
        style={{ ["--d" as string]: "0.12s" }}
      >
        <h2 className="calm-account-h2">Display</h2>
        <div className="mt-3 flex items-start justify-between gap-4">
          <div>
            <p className="font-sans text-[15px] text-choc dark:text-cream">Dark mode</p>
            <p className="mt-0.5 font-sans text-[13px] text-text-mid">Switch between light and dark appearance</p>
          </div>
          <DarkModeToggle />
        </div>
        <p className="mt-3 font-sans text-[13px] text-text-mid">Your preference is saved automatically.</p>
      </section>
    </div>
  );
}

function PasswordSection() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/account/profile/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      if (!res.ok) throw new Error();
      toast.success("Password updated");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch {
      toast.error("Could not update password");
    } finally {
      setBusy(false);
    }
  }

  const strength =
    newPassword.length >= 12 && /[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword) && /\d/.test(newPassword)
      ? "strong"
      : newPassword.length >= 8
        ? "fair"
        : "weak";

  return (
    <section
      className="calm-account-card calm-account-rise px-[22px] py-[18px]"
      style={{ ["--d" as string]: "0.08s" }}
    >
      <h2 className="calm-account-h2">Change password</h2>
      <form onSubmit={changePassword} className="mt-4 space-y-3">
        <PasswordField
          placeholder="Current password"
          className={FIELD_BARE}
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />
        <PasswordField
          placeholder="New password"
          className={FIELD_BARE}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          autoComplete="new-password"
        />
        <p
          className={
            strength === "strong" ? "font-sans text-[13px] text-success" : strength === "fair" ? "font-sans text-[13px] text-warning" : "font-sans text-[13px] text-error"
          }
        >
          {strength === "strong" ? "Strong" : strength === "fair" ? "Fair" : "Weak"}
        </p>
        <PasswordField
          placeholder="Confirm new password"
          className={FIELD_BARE}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          autoComplete="new-password"
        />
        <button type="submit" disabled={busy} className="calm-account-btn-ghost">
          Update password
        </button>
      </form>
    </section>
  );
}
