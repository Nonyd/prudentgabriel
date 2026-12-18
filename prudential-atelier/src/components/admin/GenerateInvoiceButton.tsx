"use client";

import { useRouter } from "next/navigation";
import toast from "react-hot-toast";

export function GenerateInvoiceButton({ bespokeId }: { bespokeId: string }) {
  const router = useRouter();

  return (
    <button
      type="button"
      className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-choc px-5 font-sans text-sm font-medium text-cream transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lightbr focus-visible:ring-offset-2"
      onClick={async () => {
        const res = await fetch("/api/admin/invoices", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bespokeRequestId: bespokeId }),
        });
        if (!res.ok) {
          toast.error("Could not create invoice");
          return;
        }
        const j = (await res.json()) as { id: string };
        toast.success("Invoice created");
        router.push(`/admin/invoices/${j.id}/edit`);
      }}
    >
      Generate invoice
    </button>
  );
}
