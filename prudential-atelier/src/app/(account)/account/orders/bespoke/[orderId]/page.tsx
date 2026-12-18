import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import { OrderStatus } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getOrCreateClientProfile } from "@/lib/account-helpers";
import { BespokeApprovalClient } from "@/components/account/BespokeApprovalClient";
import { MessageStudio } from "@/components/account/MessageStudio";
import { BespokePostDeliveryClient } from "@/components/account/BespokePostDeliveryClient";
import { BespokeStageTracker } from "@/components/bespoke/BespokeStageTracker";
import { ConsultationBriefPanel } from "@/components/admin/ConsultationBriefPanel";
import { clientMediaSrcs } from "@/lib/media/client-media-src";
import { formatBespokeBook } from "@/lib/atelier-fx";
import { formatDate } from "@/lib/utils";
import { clientStepHistory } from "@/lib/atelier/live-stages";
import { clientSteps } from "@/lib/atelier/pipeline";
import { ensureSteps } from "@/lib/atelier/pipeline-db";
import { maybeArchiveBespokeOrder } from "@/lib/bespoke-archive";
import { isChatOpen } from "@/lib/chat";
import { provenEmail } from "@/lib/email-verification";
import {
  alterationWindowClosesAt,
  getAlterationWarrantyDays,
  isAlterationWindowOpen,
} from "@/lib/alterations/policy";

export default async function AccountBespokeOrderPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  const session = await auth();
  const userId = session!.user!.id!;
  const profile = await getOrCreateClientProfile(userId);
  // A commission staff filed under her email opens once she has proven the address.
  const email = await provenEmail(userId);

  const order = await prisma.bespokeOrder.findFirst({
    where: {
      id: orderId,
      OR: [
        { clientProfileId: profile.id },
        ...(email ? [{ clientEmail: { equals: email, mode: "insensitive" as const } }] : []),
      ],
    },
    include: {
      stageHistory: { orderBy: { completedAt: "asc" } },
      stageDrafts: true,
      stageMedia: { orderBy: { createdAt: "asc" } },
      stageApprovals: { orderBy: { requestedAt: "desc" } },
      consultation: { select: { bookingNumber: true } },
      steps: {
        orderBy: { position: "asc" },
        select: { id: true, position: true, stage: true, label: true, clientDescription: true, status: true },
      },
    },
  });

  if (!order) notFound();
  if (!order.steps.length) {
    // An order written before steps existed: give it its steps, then read them.
    await ensureSteps(prisma, order.id);
    order.steps = await prisma.orderStage.findMany({
      where: { orderId: order.id },
      orderBy: { position: "asc" },
      select: { id: true, position: true, stage: true, label: true, clientDescription: true, status: true },
    });
  }

  await maybeArchiveBespokeOrder(order.id);
  const fresh = await prisma.bespokeOrder.findUnique({
    where: { id: order.id },
    select: { status: true, archivedReason: true },
  });
  const status = fresh?.status ?? order.status;

  // Her order's real steps; an approval waits on whichever step under way asked for it.
  const steps = clientSteps(order.steps);
  const running = steps.filter((s) => s.status === "ACTIVE");
  const pendingApproval = order.stageApprovals.find(
    (a) => a.status === "PENDING" && running.some((s) => s.id === a.orderStageId),
  );
  const approvalStep = pendingApproval ? running.find((s) => s.id === pendingApproval.orderStageId) : undefined;
  const draft = approvalStep ? order.stageDrafts.find((d) => d.orderStageId === approvalStep.id) : undefined;
  const media = approvalStep ? order.stageMedia.filter((m) => m.orderStageId === approvalStep.id) : [];
  const doneIds = steps.filter((s) => s.status === "DONE").map((s) => s.id);
  const delivered =
    status === OrderStatus.DELIVERED ||
    status === OrderStatus.ARCHIVED ||
    !!order.deliveredAt;
  const canConfirm = delivered && !order.receiptConfirmedAt && status !== OrderStatus.ARCHIVED;
  const warrantyDays = await getAlterationWarrantyDays();
  const windowOpen = isAlterationWindowOpen({
    receiptConfirmedAt: order.receiptConfirmedAt,
    warrantyDays,
  });
  const warrantyEndsAt = order.receiptConfirmedAt
    ? alterationWindowClosesAt(order.receiptConfirmedAt, warrantyDays).toISOString()
    : null;

  const history = clientStepHistory(order.stageHistory, doneIds);
  const updates = [...history].sort((a, b) => b.completedAt.getTime() - a.completedAt.getTime());
  const workroom = updates.flatMap((u) => u.images ?? []).slice(0, 8);
  const doneCount = doneIds.length;
  const pct = steps.length ? Math.round((doneCount / steps.length) * 100) : 0;
  const nowLabel = running.map((s) => s.label).join(" · ");
  const title = order.outfitDescription?.trim().slice(0, 80) || order.orderRef;
  const brief = order.outfitBrief ?? order.outfitDescription;
  const occasion = order.occasionDetails ?? order.occasionType;
  const archived = status === OrderStatus.ARCHIVED;
  // An admin viewing as her can read this page but never writes in her name.
  const canMessage = !session!.user!.viewAs && (await isChatOpen().catch(() => false));
  const chipLabel = archived ? "Archived" : nowLabel || (delivered ? "Delivered" : "Waiting to begin");
  const chipTone = archived ? "neutral" : delivered && !nowLabel ? "done" : pendingApproval ? "needs" : "neutral";
  const lede = pendingApproval
    ? `${approvalStep?.label ?? "A step"} is waiting for your approval.`
    : nowLabel
      ? `We are on ${nowLabel.toLowerCase()} now.`
      : delivered
        ? "Your piece has been delivered."
        : "Your commission is with the atelier.";

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <Link href="/account/orders?tab=bespoke" className="calm-account-back">
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        My commissions
      </Link>

      <header
        className="calm-account-rise flex flex-col gap-4 sm:flex-row sm:items-end"
        style={{ "--d": "0.03s" } as React.CSSProperties}
      >
        <div className="min-w-0 flex-1">
          <h1 className="calm-account-title">{title}</h1>
          <p className="calm-account-lede">{lede}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="calm-chip" data-tone={chipTone}>
              {chipLabel}
            </span>
            <span className="calm-account-label">{order.orderRef}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/track/${order.trackingToken}`}
            target="_blank"
            className="calm-account-btn-ghost"
          >
            Share tracking
            <ExternalLink className="h-4 w-4" strokeWidth={1.75} aria-hidden />
          </Link>
          {canMessage ? <MessageStudio pieceName={title} path={`/account/orders/bespoke/${order.id}`} /> : null}
          {order.balance > 0 && !archived ? (
            <Link href={`/account/orders/bespoke/${order.id}/pay`} className="calm-account-btn">
              Pay balance
            </Link>
          ) : null}
        </div>
      </header>

      <div
        className="calm-account-rise flex flex-col gap-5 lg:flex-row lg:items-start"
        style={{ "--d": "0.1s" } as React.CSSProperties}
      >
        <div className="grid min-w-0 flex-1 grid-cols-1 content-start gap-4 md:grid-cols-2">
          {pendingApproval || !delivered ? (
            <div className="md:col-span-2">
              <BespokeApprovalClient
                orderId={order.id}
                orderRef={order.orderRef}
                stageLabel={approvalStep?.label ?? ""}
                notes={draft?.notes ?? null}
                media={media.map((m) => ({ id: m.id, url: m.url, kind: m.kind }))}
                approvals={pendingApproval ? [pendingApproval] : []}
              />
            </div>
          ) : null}

          <div className="md:col-span-2 empty:hidden">
            <BespokePostDeliveryClient
              orderId={order.id}
              canConfirmReceipt={canConfirm}
              receiptConfirmedAt={order.receiptConfirmedAt?.toISOString() ?? null}
              isArchived={archived}
              windowOpen={windowOpen}
              warrantyEndsAt={warrantyEndsAt}
            />
          </div>

          <section className="calm-account-card flex flex-col gap-3 p-5 sm:px-6 md:col-span-2">
            <h2 className="calm-account-h2">Where it is</h2>
            <div
              className="calm-account-bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
              aria-label="Progress"
            >
              <span style={{ width: `${pct}%` }} />
            </div>
            <p className="flex flex-wrap justify-between gap-2 font-sans text-[14px] text-ink">
              <span>
                {steps.length
                  ? `${doneCount} of ${steps.length} steps done${nowLabel ? `: ${nowLabel.toLowerCase()} now` : ""}`
                  : "Steps to come"}
              </span>
              {order.deliveryDate ? (
                <span className="font-medium text-wine dark:text-cream">
                  Ready by {formatDate(order.deliveryDate)}
                </span>
              ) : null}
            </p>
          </section>

          {workroom.length > 0 ? (
            <section className="calm-account-card flex flex-col gap-3 p-5 sm:px-6 md:col-span-2">
              <h2 className="calm-account-h2">From the workroom</h2>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {workroom.map((src) => (
                  <a
                    key={src}
                    href={src}
                    target="_blank"
                    rel="noreferrer"
                    className="relative block aspect-[4/5] overflow-hidden rounded-[10px] border border-sand"
                  >
                    <Image src={src} alt="" fill className="object-cover" sizes="(max-width:640px) 50vw, 180px" unoptimized />
                  </a>
                ))}
              </div>
            </section>
          ) : null}

          <section className="calm-account-card flex flex-col gap-3 p-5 sm:px-6">
            <h2 className="calm-account-h2">Your brief</h2>
            {brief ? (
              <p className="whitespace-pre-wrap font-sans text-[15px] leading-relaxed text-ink">{brief}</p>
            ) : (
              <p className="font-sans text-[15px] text-text-mid">Your brief will appear here once it is written up.</p>
            )}
            {occasion || order.eventDate ? (
              <p className="font-sans text-[14px] text-text-mid">
                {[occasion, order.eventDate ? `Event ${formatDate(order.eventDate)}` : null].filter(Boolean).join(" · ")}
              </p>
            ) : null}
          </section>

          <section className="calm-account-card flex flex-col gap-3 p-5 sm:px-6">
            <h2 className="calm-account-h2">Money</h2>
            <dl className="grid grid-cols-2 gap-x-5 gap-y-3.5">
              <div>
                <dt className="font-sans text-[13px] text-text-mid">Total</dt>
                <dd className="mt-0.5 font-sans text-[15px] text-ink">{formatBespokeBook(order.totalAmount, order)}</dd>
              </div>
              <div>
                <dt className="font-sans text-[13px] text-text-mid">Paid</dt>
                <dd className="mt-0.5 font-sans text-[15px] text-ink">{formatBespokeBook(order.amountPaid, order)}</dd>
              </div>
              <div>
                <dt className="font-sans text-[13px] text-text-mid">Balance</dt>
                <dd
                  className={`mt-0.5 font-sans text-[15px] ${order.balance > 0 ? "font-medium text-wine dark:text-cream" : "text-success"}`}
                >
                  {order.balance > 0 ? formatBespokeBook(order.balance, order) : "Fully paid"}
                </dd>
              </div>
              {order.deliveryDate ? (
                <div>
                  <dt className="font-sans text-[13px] text-text-mid">Ready by</dt>
                  <dd className="mt-0.5 font-sans text-[15px] text-ink">{formatDate(order.deliveryDate)}</dd>
                </div>
              ) : null}
            </dl>
          </section>

          {order.consultationId ? (
            <section className="calm-account-card p-5 sm:px-6 md:col-span-2">
              <h2 className="calm-account-h2 mb-3">From your consultation</h2>
              <ConsultationBriefPanel
                variant="client"
                brief={{
                  bookingNumber: order.consultation?.bookingNumber ?? "",
                  occasion: order.occasionDetails ?? order.occasionType,
                  outfitBrief: order.outfitBrief ?? order.sessionNotes ?? order.outfitDescription,
                  moodboardImages: clientMediaSrcs(order.moodboardImages),
                  adminHref: "/account/moodboards",
                }}
              />
            </section>
          ) : null}

          <section className="calm-account-card p-5 sm:px-6 md:col-span-2">
            <h2 className="calm-account-h2 mb-2">All stages</h2>
            <BespokeStageTracker steps={steps} currentStage={order.currentStage} stageHistory={history} />
          </section>
        </div>

        <aside className="w-full shrink-0 lg:w-[320px]">
          <section className="calm-account-card flex flex-col gap-4 p-5">
            <h2 className="calm-account-h2">Updates</h2>
            {updates.length === 0 ? (
              <p className="font-sans text-[14px] text-text-mid">
                News from the workroom will appear here as each step is finished.
              </p>
            ) : (
              <ol className="flex flex-col gap-4">
                {updates.map((u, i) => {
                  const step = steps.find((s) => s.id === u.orderStageId);
                  return (
                    <li key={u.id} className="flex gap-3">
                      <span className="calm-account-dot" data-tone={i === 0 ? "now" : "done"} aria-hidden />
                      <div className="min-w-0">
                        <p className="font-sans text-[15px] text-ink">{step?.label ?? "Step finished"}</p>
                        {u.notes ? (
                          <p className="mt-0.5 line-clamp-3 font-sans text-[13px] text-text-mid">{u.notes}</p>
                        ) : null}
                        <p className="mt-0.5 font-sans text-[13px] text-text-light">{formatDate(u.completedAt)}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
