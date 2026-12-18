"use client";

import { useState } from "react";

/** Shown in the account area until she confirms her email. */
export function VerifyEmailBanner({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function resend() {
    setState("sending");
    setMessage(null);
    try {
      const res = await fetch("/api/auth/verify-email/resend", { method: "POST" });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error ?? "We could not send the email just now.");
      setState("sent");
    } catch (e) {
      setState("error");
      setMessage(e instanceof Error ? e.message : "We could not send the email just now.");
    }
  }

  return (
    <div
      role="status"
      className="calm-account-card mx-auto mb-6 max-w-6xl border-l-[3px] !border-l-[#c9a84c] px-5 py-4 md:px-6"
    >
      <p className="font-sans text-[14px] leading-6 text-ink dark:text-cream">
        <strong className="font-medium">Please confirm your email.</strong> We sent a link to{" "}
        <span className="break-all">{email}</span>. Until you confirm it, consultations, commissions and chats the
        atelier filed under this email before you signed up stay hidden here.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void resend()}
          disabled={state === "sending" || state === "sent"}
          className="calm-account-btn-ghost min-h-[40px] px-4 text-[14px] disabled:opacity-60"
        >
          {state === "sending" ? "Sending…" : state === "sent" ? "Link sent" : "Send a new link"}
        </button>
        {state === "sent" ? (
          <span className="font-sans text-[13px] text-text-mid">Check your inbox, and the spam folder.</span>
        ) : null}
        {message ? <span className="font-sans text-[13px] text-error">{message}</span> : null}
      </div>
    </div>
  );
}
