import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { GenerateInvoiceButton } from "@/components/admin/GenerateInvoiceButton";
import { BespokeStatus } from "@prisma/client";
import Image from "next/image";
import { CalmPageHeader, calmCard, calmLabel } from "@/components/admin/calm/CalmKit";

export default async function AdminBespokeIntakeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const row = await prisma.bespokeRequest.findUnique({ where: { id } });
  if (!row) notFound();

  const existingInvoice = await prisma.invoice.findFirst({
    where: { bespokeRequestId: id },
    select: { id: true },
  });

  const agreed = row.agreedPrice ?? row.estimatedPrice;
  const deposit = row.depositPaid ?? 0;
  const balance = agreed != null ? Math.max(0, agreed - deposit) : null;
  const showGenerate =
    (row.status === BespokeStatus.CONFIRMED || row.status === BespokeStatus.IN_PROGRESS) &&
    !existingInvoice;

  const facts: [string, string | null | undefined][] = [
    ["Piece", row.occasion],
    ["Budget", row.budgetRange ?? row.budget],
    ["When", row.timeline],
    ["Country", row.country],
    ["Came from", row.source ?? row.entrySource],
    ["Sent", row.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })],
  ];

  return (
    <div className="space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/bespoke/intake", label: "Intake" }}
        title={`${row.name} · ${row.requestNumber}`}
        sub={
          <>
            {row.email} · {row.phone}
          </>
        }
        tags={<span className="calm-tag">{row.status.replace(/_/g, " ").toLowerCase()}</span>}
        actions={showGenerate ? <GenerateInvoiceButton bespokeId={row.id} /> : undefined}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <section className={`${calmCard} p-5 sm:p-6`}>
            <h2 className={calmLabel}>What she asked for</h2>
            <p className="mt-3 whitespace-pre-wrap font-sans text-sm text-ink">{row.description}</p>
          </section>

          {row.sketchUrls.length > 0 ? (
            <section className={`${calmCard} p-5 sm:p-6`}>
              <h2 className={calmLabel}>Sketches and pictures</h2>
              <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
                {row.sketchUrls.map((url) => (
                  <div key={url} className="relative aspect-square overflow-hidden rounded-xl border border-sand">
                    <Image src={url} alt="" fill className="object-cover" sizes="200px" unoptimized />
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="space-y-4">
          <section className={`${calmCard} p-5`}>
            <h2 className="font-display text-[22px] font-semibold text-ink">The request</h2>
            <dl className="mt-3 space-y-2.5 font-sans text-sm">
              {facts
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4">
                    <dt className="text-text-mid">{k}</dt>
                    <dd className="text-right text-ink">{v}</dd>
                  </div>
                ))}
            </dl>
          </section>

          {agreed != null ? (
            <section className={`${calmCard} p-5`}>
              <h2 className="font-display text-[22px] font-semibold text-ink">Pricing</h2>
              <dl className="mt-3 space-y-2.5 font-sans text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-text-mid">Agreed price</dt>
                  <dd className="tabular-nums text-ink">₦{agreed.toLocaleString("en-NG")}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-text-mid">Deposit paid</dt>
                  <dd className="tabular-nums text-ink">₦{deposit.toLocaleString("en-NG")}</dd>
                </div>
                <div className="flex justify-between gap-4 border-t border-sand pt-2.5">
                  <dt className="font-semibold text-ink">Balance</dt>
                  <dd className="font-semibold tabular-nums text-ink">₦{(balance ?? 0).toLocaleString("en-NG")}</dd>
                </div>
              </dl>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
