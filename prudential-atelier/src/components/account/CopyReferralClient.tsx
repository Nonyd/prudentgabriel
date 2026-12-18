"use client";

import toast from "react-hot-toast";
import { Copy, MessageCircle } from "lucide-react";

export function CopyReferralClient({ link }: { link: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard.writeText(link).then(() => toast.success("Link copied"));
        }}
        className="calm-account-btn"
      >
        <Copy className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        Copy link
      </button>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(`Join me at Prudential Atelier:\n${link}`)}`}
        target="_blank"
        rel="noreferrer"
        className="calm-account-btn-ghost"
      >
        <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        Share on WhatsApp
      </a>
    </div>
  );
}
