"use client";

import Link from "next/link";
import { Lock, MessageCircle } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { usePublicSettings, getSettingFromPublic } from "@/hooks/usePublicSettings";
import { toWhatsAppDigits } from "@/lib/shipping/whatsapp";

/** Checkout's own quiet bar. The shop menu and footer are hidden while this page is open (calm-checkout.css). */
export function CheckoutTop() {
  const settings = usePublicSettings();
  const digits = toWhatsAppDigits(getSettingFromPublic(settings, "social_whatsapp", ""));
  const help = (
    <>
      <MessageCircle aria-hidden />
      <span>
        <span className="ckc-wide">Questions? </span>
        {digits ? "WhatsApp us" : "Contact us"}
      </span>
    </>
  );
  return (
    <header className="ckc-top">
      <Logo size="sm" className="shrink-0" />
      <p className="ckc-secure">
        <Lock aria-hidden />
        Secure checkout
      </p>
      {digits ? (
        <a className="ckc-help" href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer">
          {help}
        </a>
      ) : (
        <Link className="ckc-help" href="/contact">
          {help}
        </Link>
      )}
    </header>
  );
}
