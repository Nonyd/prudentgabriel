"use client";

import Link from "next/link";
import { useEffect, useState, use } from "react";
import { format } from "date-fns";
import { Loader2 } from "lucide-react";
import { ConsultationBriefPanel } from "@/components/admin/ConsultationBriefPanel";
import { SpecificationPanel } from "@/components/admin/CommissionFilePanels";
import { StaffBackLink, StaffCardTitle, StaffPageHeader } from "@/components/staff/StaffPageHeader";

type OrderDetail = {
  orderRef: string;
  outfitDescription: string | null;
  occasionType: string | null;
  occasionDetails: string | null;
  outfitBrief: string | null;
  moodboardImages: string[];
  deliveryDate: string | null;
  currentStage: string;
  currentStageLabel?: string;
  assignment: { role: string; assignedAt: string };
  clientFirstName: string;
  /** The set this commission is cut to, in the house sheet's order. */
  measurements: {
    unit: string;
    notes: string | null;
    rows: { label: string; value: number | string; text: boolean }[];
  } | null;
  materials: { name: string; quantity: string | null; notes: string | null }[];
  stageNotes: { stage: string; notes: string | null; completedAt: string }[];
  images: string[];
  clientProfileId: string | null;
  specification: { key: string; label: string; note: string | null }[];
};

type Tab = "piece" | "measurements" | "pictures";

export default function StaffOrderDetailPage(props: { params: Promise<{ orderId: string }> }) {
  const params = use(props.params);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("piece");

  useEffect(() => {
    void fetch(`/api/staff/orders/${params.orderId}`)
      .then(async (r) => {
        if (!r.ok) {
          const d = (await r.json()) as { error?: string };
          setError(d.error ?? "Failed to load");
          return;
        }
        setOrder((await r.json()) as OrderDetail);
      })
      .finally(() => setLoading(false));
  }, [params.orderId]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-choc" aria-label="Loading" />
      </div>
    );
  }
  if (error || !order) {
    return (
      <div className="space-y-4">
        <StaffBackLink href="/staff">Back</StaffBackLink>
        <p className="staff-card p-5 font-sans text-sm text-text-mid">{error ?? "Order not found"}</p>
      </div>
    );
  }

  const stage = order.currentStageLabel ?? order.currentStage.replace(/_/g, " ");
  const piece = order.outfitDescription ?? "Atelier order";
  const unit = order.measurements?.unit === "cm" ? " cm" : "″";

  const tabs: { key: Tab; label: string }[] = [
    { key: "piece", label: "The piece" },
    ...(order.measurements ? [{ key: "measurements" as const, label: "Measurements" }] : []),
    ...(order.images.length > 0 ? [{ key: "pictures" as const, label: "Pictures" }] : []),
  ];

  return (
    <div className="space-y-6">
      <StaffBackLink href="/staff">Back</StaffBackLink>

      <StaffPageHeader
        title={`${order.clientFirstName} · ${piece}`}
        subtitle={[
          order.orderRef,
          order.deliveryDate ? `delivery ${format(new Date(order.deliveryDate), "EEEE d MMMM yyyy")}` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        <span className="calm-chip" data-tone="needs">
          {stage}
        </span>
        <span className="calm-chip" data-tone="neutral">
          Your part: {order.assignment.role}
        </span>
      </StaffPageHeader>

      {tabs.length > 1 ? (
        <nav aria-label="Order sections" className="calm-tabs -mx-1 flex gap-1 overflow-x-auto px-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              aria-current={tab === t.key ? "true" : undefined}
              onClick={() => setTab(t.key)}
              className="calm-tab min-h-[40px] shrink-0 rounded-full px-4 font-sans text-14px focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#c9a84c]"
            >
              {t.label}
            </button>
          ))}
        </nav>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div key={tab} className="calm-tabpanel min-w-0 space-y-6">
          {tab === "piece" ? (
            <>
              {order.outfitBrief || order.occasionDetails || order.moodboardImages.length > 0 ? (
                <ConsultationBriefPanel
                  variant="staff"
                  brief={{
                    bookingNumber: order.orderRef,
                    occasion: order.occasionDetails ?? order.occasionType,
                    outfitBrief: order.outfitBrief ?? order.outfitDescription,
                    moodboardImages: order.moodboardImages,
                  }}
                />
              ) : null}

              {order.specification.length > 0 ? (
                <section className="staff-card p-5 md:p-6">
                  <StaffCardTitle className="mb-3">The gown</StaffCardTitle>
                  <ul className="flex flex-wrap gap-2 font-sans text-14px">
                    {order.specification.map((f) => (
                      <li key={f.key} className="rounded-full border border-sand px-3.5 py-1.5 text-ink">
                        {f.label}
                        {f.note ? <span className="text-text-mid"> — {f.note}</span> : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {/* BD3/BD4: beads and fabric for her own job; Maju's grant may add to them. Never their cost. */}
              <SpecificationPanel orderId={params.orderId} mayIssue={false} staffList={[]} actorUserId={null} archived={false} />
            </>
          ) : null}

          {tab === "measurements" && order.measurements ? (
            <section className="staff-card p-5 md:p-6">
              <StaffCardTitle className="mb-4">Measurements</StaffCardTitle>
              {order.measurements.rows.length === 0 ? (
                <p className="font-sans text-sm text-text-mid">None taken yet.</p>
              ) : (
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {order.measurements.rows.map((r) => (
                    <div key={r.label} className="rounded-2xl bg-sand/20 px-4 py-3">
                      <dt className="font-sans text-13px text-text-mid">{r.label}</dt>
                      <dd className="mt-0.5 font-display text-24px font-semibold leading-tight text-choc">
                        {r.value}
                        {r.text ? "" : unit}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {order.measurements.notes ? (
                <p className="mt-4 whitespace-pre-wrap font-sans text-sm text-text-mid">{order.measurements.notes}</p>
              ) : null}
            </section>
          ) : null}

          {tab === "pictures" && order.images.length > 0 ? (
            <section className="staff-card p-5 md:p-6">
              <StaffCardTitle className="mb-4">Reference images</StaffCardTitle>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {order.images.map((src) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={src} src={src} alt="" className="aspect-square w-full rounded-2xl object-cover" />
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="min-w-0 space-y-6">
          <section className="staff-card p-5 md:p-6">
            <StaffCardTitle className="mb-3">Your part</StaffCardTitle>
            <dl className="space-y-2.5 font-sans text-14px">
              <div className="flex justify-between gap-4">
                <dt className="text-text-mid">Role</dt>
                <dd className="text-right text-ink">{order.assignment.role}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-text-mid">Given to you</dt>
                <dd className="text-right text-ink">{format(new Date(order.assignment.assignedAt), "d MMM yyyy")}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-text-mid">Stage</dt>
                <dd className="text-right text-ink">{stage}</dd>
              </div>
              {order.deliveryDate ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-text-mid">Delivery</dt>
                  <dd className="text-right text-ink">{format(new Date(order.deliveryDate), "d MMM yyyy")}</dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-4">
                <dt className="text-text-mid">Client</dt>
                <dd className="text-right text-ink">
                  {order.clientProfileId ? (
                    <Link href={`/staff/clients/${order.clientProfileId}`} className="text-nut underline underline-offset-2 hover:text-ink">
                      {order.clientFirstName}
                    </Link>
                  ) : (
                    order.clientFirstName
                  )}
                </dd>
              </div>
            </dl>
            {order.clientProfileId ? (
              <Link
                href={`/staff/clients/${order.clientProfileId}`}
                className="mt-4 inline-flex min-h-[40px] w-full items-center justify-center rounded-full border border-sand font-sans text-sm text-ink transition-colors hover:border-nut"
              >
                Open client file
              </Link>
            ) : null}
          </section>

          {order.stageNotes.length > 0 ? (
            <section className="staff-card p-5 md:p-6">
              <StaffCardTitle className="mb-4">Instructions from the manager</StaffCardTitle>
              <ul className="calm-staff-thread space-y-4">
                {order.stageNotes.map((n) => (
                  <li key={n.completedAt} className="font-sans text-14px">
                    <p className="font-medium text-ink">{n.stage}</p>
                    {n.notes ? <p className="mt-0.5 whitespace-pre-wrap text-text-mid">{n.notes}</p> : null}
                    <p className="mt-0.5 text-13px text-text-light">{format(new Date(n.completedAt), "d MMM, HH:mm")}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
