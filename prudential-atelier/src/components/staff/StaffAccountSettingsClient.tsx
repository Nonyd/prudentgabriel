"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { signOut, useSession } from "next-auth/react";
import { submitPasswordChange } from "@/lib/client-auth";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/Button";
import { PasswordField } from "@/components/ui/PasswordField";
import { uploadAccountImage } from "@/lib/admin-upload-xhr";
import { UploadProgressBar } from "@/components/admin/UploadProgressBar";
import { avatarTone, getInitials } from "@/lib/utils";
import { BirthdayField } from "@/components/common/BirthdayField";
import { StaffCardTitle, StaffPageHeader } from "@/components/staff/StaffPageHeader";

type Props = {
  initial: {
    name: string;
    email: string;
    image: string;
    jobTitle?: string;
    department?: string;
  };
};

export function StaffAccountSettingsClient({ initial }: Props) {
  const { update } = useSession();
  const [name, setName] = useState(initial.name);
  const [email] = useState(initial.email);
  const [image, setImage] = useState(initial.image);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Name is required");
      return;
    }
    setSavingProfile(true);
    try {
      const parts = name.trim().split(/\s+/);
      const body: { firstName: string; lastName?: string } = {
        firstName: parts[0] ?? name.trim(),
      };
      if (parts.length > 1) body.lastName = parts.slice(1).join(" ");

      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Save failed");

      const trimmed = name.trim();
      setName(trimmed);
      await update({ name: trimmed, image });
      toast.success("Profile updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save profile");
    } finally {
      setSavingProfile(false);
    }
  }

  async function onAvatarPick(file: File) {
    setUploading(true);
    setUploadProgress(0);
    try {
      const url = await uploadAccountImage(file, (p) => setUploadProgress(p));
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: url }),
      });
      if (!res.ok) throw new Error("Save failed");
      setImage(url);
      await update({ name, image: url });
      toast.success("Profile photo updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords must match");
      return;
    }
    setSavingPassword(true);
    try {
      const result = await submitPasswordChange("/api/account/password", {
        currentPassword,
        newPassword,
        confirmPassword,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated. Please sign in with your new password.");
      // The change ended every session, this one included: sign out cleanly.
      await signOut({
        callbackUrl: "/login?tab=staff&reason=password-changed",
      });
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="space-y-6">
      <StaffPageHeader title="My profile" subtitle={[name || email, initial.jobTitle].filter(Boolean).join(" · ")} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
        <div className="min-w-0 space-y-6">
          <section className="staff-card p-5 md:p-6">
            <StaffCardTitle>Your picture</StaffCardTitle>
            <p className="mt-1 font-sans text-13px text-text-mid">Shown in the staff menu.</p>
            <div className="mt-5 flex items-center gap-5">
              <div
                className="calm-avatar relative !h-20 !w-20 overflow-hidden !text-lg"
                data-tone={avatarTone(name || email)}
              >
                {image ? (
                  <Image src={image} alt="" fill className="object-cover" sizes="80px" unoptimized />
                ) : (
                  getInitials(name || email)
                )}
              </div>
              <div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void onAvatarPick(file);
                    e.target.value = "";
                  }}
                />
                <Button type="button" variant="secondary" loading={uploading} onClick={() => fileRef.current?.click()}>
                  {uploading ? "Uploading…" : "Upload photo"}
                </Button>
                <UploadProgressBar value={uploadProgress} className="mt-2 w-48" />
              </div>
            </div>
          </section>

          <form onSubmit={saveProfile} className="staff-card space-y-5 p-5 md:p-6">
            <div>
              <StaffCardTitle>About you</StaffCardTitle>
              <p className="mt-1 font-sans text-13px text-text-mid">
                Your display name appears across the staff portal.
              </p>
            </div>
            <label className="block">
              <span className="mb-2 block font-sans text-13px text-text-mid">Full name</span>
              <input className="input-field w-full" value={name} onChange={(e) => setName(e.target.value)} required />
            </label>
            <label className="block">
              <span className="mb-2 block font-sans text-13px text-text-mid">Email</span>
              <input className="input-field w-full cursor-not-allowed opacity-60" value={email} readOnly disabled />
            </label>
            <Button type="submit" loading={savingProfile}>
              Save changes
            </Button>
          </form>

          <section className="staff-card p-5 md:p-6">
            <BirthdayField
              tone="portal"
              hint="Day and month only. The team will be sent a little birthday wish on the day."
            />
          </section>

          <form onSubmit={savePassword} className="staff-card space-y-5 p-5 md:p-6">
            <div>
              <StaffCardTitle>Sign-in</StaffCardTitle>
              <p className="mt-1 font-sans text-13px text-text-mid">
                Change your password. Minimum 8 characters; use one you use nowhere else.
              </p>
            </div>
            <label className="block">
              <span className="mb-2 block font-sans text-13px text-text-mid">Current password</span>
              <PasswordField
                autoComplete="current-password"
                className="input-field w-full"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </label>
            <label className="block">
              <span className="mb-2 block font-sans text-13px text-text-mid">New password</span>
              <PasswordField
                autoComplete="new-password"
                className="input-field w-full"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={8}
                required
              />
            </label>
            <label className="block">
              <span className="mb-2 block font-sans text-13px text-text-mid">Confirm new password</span>
              <PasswordField
                autoComplete="new-password"
                className="input-field w-full"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                minLength={8}
                required
              />
            </label>
            <Button type="submit" loading={savingPassword}>
              Update password
            </Button>
          </form>
        </div>

        <aside className="staff-card p-5 md:p-6 lg:sticky lg:top-0">
          <StaffCardTitle className="mb-3">At the studio</StaffCardTitle>
          <dl className="space-y-2.5 font-sans text-14px">
            <div className="flex justify-between gap-4">
              <dt className="text-text-mid">Role</dt>
              <dd className="text-right text-ink">{initial.jobTitle || "—"}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-text-mid">Department</dt>
              <dd className="text-right">
                {initial.department ? (
                  <span className="calm-tag">{initial.department}</span>
                ) : (
                  <span className="text-ink">—</span>
                )}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-text-mid">Email</dt>
              <dd className="min-w-0 truncate text-right text-ink">{email}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}
