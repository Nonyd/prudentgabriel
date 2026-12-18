"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { AlterationPricing } from "@prisma/client";
import { avatarTone, getInitials } from "@/lib/utils";
import {
  CalmChip,
  CalmEmpty,
  CalmPageHeader,
  calmBtnPrimary,
  calmBtnSecondary,
  calmBtnSmall,
  calmCard,
  calmInput,
  calmLabel,
} from "@/components/admin/calm/CalmKit";

type Row = {
  id: string;
  reason: string;
  status: string;
  description: string;
  pricingDefault?: string | null;
  order: { id: string; orderRef: string; clientName: string; deliveredAt: string | null };
};

export function AlterationsAdminClient() {
  const [items, setItems] = useState<Row[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [pricingDefault, setPricingDefault] = useState<AlterationPricing>("FREE");
  const [decision, setDecision] = useState<AlterationPricing>("FREE");
  const [overrideReason, setOverrideReason] = useState("");
  const [estimatedValue, setEstimatedValue] = useState("15000");
  const [quoteAmount, setQuoteAmount] = useState("25000");

  async function load() {
    const res = await fetch("/api/admin/alterations?status=REQUESTED");
    if (res.ok) {
      const data = (await res.json()) as { items: Row[] };
      setItems(data.items);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function openTriage(id: string) {
    setSelected(id);
    const res = await fetch(`/api/admin/alterations/${id}`);
    if (!res.ok) return;
    const data = await res.json();
    const d = data.pricingDefault as AlterationPricing;
    setPricingDefault(d);
    setDecision(d);
  }

  async function triage(action: "ACCEPT" | "DECLINE") {
    if (!selected) return;
    const body: Record<string, unknown> = {
      action,
      pricingDecision: decision,
      pricingOverrideReason: decision !== pricingDefault ? overrideReason : null,
    };
    if (action === "ACCEPT" && decision === "FREE") {
      body.complimentaryEstimatedValue = Number(estimatedValue);
    }
    if (action === "ACCEPT" && decision === "CHARGEABLE") {
      const amt = Number(quoteAmount);
      body.quoteLineItems = [
        {
          description: "Post-delivery alteration",
          quantity: 1,
          unitPrice: amt,
          total: amt,
        },
      ];
    }
    if (action === "DECLINE") body.declineReason = "Declined by atelier";

    const res = await fetch(`/api/admin/alterations/${selected}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error ?? "Failed");
      return;
    }
    toast.success(action === "ACCEPT" ? "Accepted" : "Declined");
    if (data.quotationId) {
      toast.success(`Quotation created`);
    }
    setSelected(null);
    await load();
  }

  const current = selected ? items.find((r) => r.id === selected) : null;

  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Alterations"
        sub="Changes asked for after delivery. Warranty defaults apply; override with a reason."
      />

      <div className={`grid gap-6 ${selected ? "lg:grid-cols-[minmax(0,1fr)_360px]" : ""}`}>
        <div className="min-w-0">
          {items.length === 0 ? (
            <CalmEmpty>No open requests.</CalmEmpty>
          ) : (
            <ul className="space-y-2.5">
              {items.map((row) => (
                <li
                  key={row.id}
                  data-selected={selected === row.id ? "" : undefined}
                  className={`calm-catalogue-row flex flex-wrap items-center gap-4 rounded-full border px-4 py-3 sm:flex-nowrap ${
                    selected === row.id ? "border-gold bg-gold/10" : "border-sand bg-bg-card"
                  }`}
                >
                  <span className="calm-avatar" data-tone={avatarTone(row.order.clientName)} aria-hidden>
                    {getInitials(row.order.clientName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-sans text-sm text-ink">
                      {row.order.clientName}{" "}
                      <Link href={`/admin/bespoke/${row.order.id}`} className="text-text-mid hover:underline">
                        · {row.order.orderRef}
                      </Link>
                    </p>
                    <p className="truncate font-sans text-xs text-text-mid">
                      {row.reason} · {row.description.slice(0, 80)}
                    </p>
                  </div>
                  <CalmChip tone="needs">Open</CalmChip>
                  <button type="button" className={calmBtnSmall} onClick={() => void openTriage(row.id)}>
                    Decide
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {selected ? (
          <section className={`${calmCard} calm-now h-fit p-5 lg:sticky lg:top-24`} aria-label="Decide on this alteration">
            <h2 className="font-display text-[22px] font-semibold text-ink">
              {current ? current.order.clientName : "Alteration"}
            </h2>
            {current ? <p className="mt-1 font-sans text-sm text-text-mid">{current.description}</p> : null}
            <p className="mt-3 font-sans text-sm text-text-mid">
              Policy default: <strong className="text-ink">{pricingDefault === "FREE" ? "Complimentary" : "Chargeable"}</strong>
            </p>
            <label className="mt-4 block">
              <span className={calmLabel}>Decision</span>
              <select
                className={`${calmInput} mt-1.5`}
                value={decision}
                onChange={(e) => setDecision(e.target.value as AlterationPricing)}
              >
                <option value="FREE">Complimentary (free)</option>
                <option value="CHARGEABLE">Quote for it</option>
              </select>
            </label>
            {decision !== pricingDefault ? (
              <label className="mt-3 block">
                <span className={calmLabel}>Why it differs from the policy</span>
                <input
                  className={`${calmInput} mt-1.5`}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                />
              </label>
            ) : null}
            {decision === "FREE" ? (
              <label className="mt-3 block">
                <span className={calmLabel}>Estimated complimentary value (₦)</span>
                <input
                  type="number"
                  className={`${calmInput} mt-1.5`}
                  value={estimatedValue}
                  onChange={(e) => setEstimatedValue(e.target.value)}
                />
              </label>
            ) : (
              <label className="mt-3 block">
                <span className={calmLabel}>Quote amount (₦)</span>
                <input
                  type="number"
                  className={`${calmInput} mt-1.5`}
                  value={quoteAmount}
                  onChange={(e) => setQuoteAmount(e.target.value)}
                />
              </label>
            )}
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" className={calmBtnPrimary} onClick={() => void triage("ACCEPT")}>
                Accept
              </button>
              <button type="button" className={`${calmBtnSecondary} text-wine`} onClick={() => void triage("DECLINE")}>
                Decline
              </button>
              <button type="button" className={calmBtnSecondary} onClick={() => setSelected(null)}>
                Cancel
              </button>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
