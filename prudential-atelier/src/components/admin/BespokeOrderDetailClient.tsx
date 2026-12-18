"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import toast from "react-hot-toast";
import {
  ClientMeasurementsPanel,
  patchCommissionMeasurements,
  type MeasurementData,
} from "@/components/admin/ClientMeasurementsPanel";
import { measurementFromRecord } from "@/lib/measurements";
import {
  CommissionIdentityPanel,
  CommissionMeasurementsCard,
  CostPanel,
  LockedSection,
  SpecificationPanel,
} from "@/components/admin/CommissionFilePanels";
import { NotesStream } from "@/components/admin/NotesStream";
import { CommissionDeleteControl } from "@/components/admin/CommissionDeleteControl";
import { RecordProgressControl } from "@/components/admin/RecordProgressControl";
import { OrderStepsPanel, type PanelStep } from "@/components/admin/OrderStepsPanel";
import { NOTE_SECTIONS } from "@/lib/atelier/commission-notes-shared";
import { formatNgnKobo } from "@/lib/money";
import type {
  BespokeOrder,
  ClientProfile,
  CommissionFeature,
  ConstructionFeature,
  Material,
  Measurement,
  OrderAssignment,
  OrderStageCompletion,
  OrderStageDraft,
  OrderStageMedia,
  Payment,
  Quotation,
  StageApproval,
  StageUpdate,
  StaffProfile,
  User,
} from "@prisma/client";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { ConsultationBriefPanel } from "@/components/admin/ConsultationBriefPanel";
import { CommissionSpecPanel } from "@/components/admin/CommissionSpecPanel";
import { specificationRows } from "@/lib/atelier/spec-rows";
import { BESPOKE_MANAGER_ROLES, sessionHasRole } from "@/lib/bespoke-roles";
import { useHasPermission } from "@/hooks/useHasPermission";
import { STAGE_LABELS } from "@/lib/bespoke-stages";
import { stageRoleAllows } from "@/lib/atelier/stage-requirements";
import { leadStep, sortSteps, stepLabel, stepProgress, stepRequirement, visibleSteps } from "@/lib/atelier/pipeline";
import {
  buildStageChecklistFacts,
  mergeStageMedia,
  notesDraftForStage,
  presentStageChecklist,
} from "@/lib/atelier/stage-checklist";
import { Check, ChevronLeft, ExternalLink, ImagePlus, Minus, Video } from "lucide-react";
import { avatarTone, cn, formatDate, getInitials } from "@/lib/utils";
import { uploadAdminAsset, uploadAdminVideo } from "@/lib/admin-upload-xhr";
import { UploadProgressBar } from "@/components/admin/UploadProgressBar";

type LedgerPayment = Payment & {
  confirmedBy?: Pick<User, "id" | "name" | "email"> | null;
  amount: number | { toString(): string };
};

type OrderWithRelations = BespokeOrder & {
  /** The commission's own steps, in their order (several can be under way). */
  steps?: PanelStep[];
  stageHistory: StageUpdate[];
  stageCompletions?: OrderStageCompletion[];
  stageMedia?: OrderStageMedia[];
  stageDrafts?: OrderStageDraft[];
  stageApprovals?: StageApproval[];
  assignments: (OrderAssignment & {
    staffProfile: StaffProfile & { user: Pick<User, "name" | "email"> };
  })[];
  materials: Material[];
  quotation: Quotation | null;
  clientProfile: (ClientProfile & { measurements: Measurement | null }) | null;
  consultation?: {
    id: string;
    bookingNumber: string;
    occasion: string;
  } | null;
  payments?: LedgerPayment[];
  /** Slice BC2: ticked construction features. */
  features?: (CommissionFeature & {
    feature: Pick<ConstructionFeature, "key" | "label" | "group" | "sortOrder">;
  })[];
  /** Slice AZ8: set by the API when this viewer may not see payments / measurements. */
  paymentsHidden?: boolean;
  measurementsHidden?: boolean;
  /** BD4: the balance itself is hidden from non-money viewers; this says whether it is cleared. */
  balanceCleared?: boolean;
};

/** The step the completion panel works on: the one chosen, else the first under way. */
function workingStep(steps: PanelStep[] | undefined, preferId?: string | null): PanelStep | null {
  const sorted = sortSteps(steps ?? []);
  const running = sorted.filter((s) => s.status === "ACTIVE");
  return running.find((s) => s.id === preferId) ?? running[0] ?? leadStep(sorted);
}

function ledgerAmount(p: LedgerPayment): number {
  return typeof p.amount === "number" ? p.amount : Number(p.amount.toString());
}

/** The order page's sections: what to do now first, the rest a tap away. */
const ORDER_TABS = [
  { id: "now", label: "Now" },
  { id: "stages", label: "All stages" },
  { id: "commission", label: "The commission" },
  { id: "money", label: "Money" },
  { id: "notes", label: "Notes" },
] as const;
type OrderTab = (typeof ORDER_TABS)[number]["id"];

type StaffOption = { id: string; userId: string; name: string; department: string; activeOrders: number };

export function BespokeOrderDetailClient({
  order: initial,
  staffList,
  trackingUrl,
  actorRole,
  actorUserId,
  access,
  title,
}: {
  order: OrderWithRelations;
  staffList: StaffOption[];
  trackingUrl: string;
  actorRole?: string | null;
  actorUserId?: string | null;
  /** What this viewer's APIs allow — the same facts they gate on (bespokeView). */
  access?: {
    manage: boolean;
    money: boolean;
    admin: boolean;
    materialCost?: boolean;
    labourCost?: boolean;
    specEdit?: boolean;
    /** Holds `bespoke.pipeline`: may move, skip, add and start steps. */
    pipeline?: boolean;
  };
  /** BD1: composed on the server ("Mrs. Prudent — 60th birthday outfit — 25 November"). */
  title?: { text: string; composed: string };
}) {
  const [order, setOrder] = useState(initial);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(() => workingStep(initial.steps)?.id ?? null);
  const [notes, setNotes] = useState(() =>
    notesDraftForStage(initial.stageDrafts, workingStep(initial.steps)?.id ?? ""),
  );
  const savedNotesRef = useRef(notes);
  const [images, setImages] = useState<string[]>([]);
  const [videos, setVideos] = useState<string[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadLabel, setUploadLabel] = useState<string | undefined>(undefined);
  const [assignRole, setAssignRole] = useState("TAILOR");
  const [assignStaffId, setAssignStaffId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [measurementsDraft, setMeasurementsDraft] = useState<MeasurementData | null>(null);
  const [requestingApproval, setRequestingApproval] = useState(false);
  const [revertOpen, setRevertOpen] = useState(false);
  /** The done step to reopen. */
  const [revertTarget, setRevertTarget] = useState("");
  const [revertReason, setRevertReason] = useState("");
  const [reverting, setReverting] = useState(false);

  const steps = sortSteps(order.steps ?? []);
  const running = steps.filter((s) => s.status === "ACTIVE");
  const step = workingStep(steps, selectedStepId);
  const stepId = step?.id ?? "";
  const stepName = step ? stepLabel(step) : "";
  const stepsById = new Map(steps.map((s) => [s.id, s]));
  const req = step ? stepRequirement(step) : null;
  const stageMedia = (order.stageMedia ?? []).filter((m) => m.orderStageId === stepId);
  const draftNotes = notes.trim() || notesDraftForStage(order.stageDrafts, stepId).trim();
  const latestApproval = (order.stageApprovals ?? [])
    .filter((a) => a.orderStageId === stepId && a.status !== "SUPERSEDED")
    .sort((a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime())[0];
  const checklist = !step ? [] : presentStageChecklist(
    buildStageChecklistFacts({
      step,
      steps,
      draftNotes,
      mediaCount: stageMedia.length,
      latestApprovalStatus: latestApproval?.status,
      productionUnlockedAt: order.productionUnlockedAt,
      // Non-money viewers get no figure, only whether it is cleared (BD4).
      balance: order.balance ?? (order.balanceCleared ? 0 : Number.POSITIVE_INFINITY),
    }),
  );
  const unmet = checklist.filter((c) => c.required && !c.met);
  const canComplete = Boolean(step) && unmet.length === 0;
  const canRequestApproval =
    Boolean(req?.requiresClientApproval) &&
    latestApproval?.status !== "PENDING" &&
    latestApproval?.status !== "APPROVED" &&
    Boolean(draftNotes) &&
    (!req?.requiresMedia || stageMedia.length >= (req?.minMediaCount ?? 0));
  // The client file opens on the `clients` key; link to it only for those who can open it.
  const canOpenClients = useHasPermission("clients");
  const isAdminActor = access ? access.admin : actorRole === "SUPER_ADMIN" || actorRole === "ADMIN";
  const canManage = access ? access.manage : sessionHasRole(actorRole, null, BESPOKE_MANAGER_ROLES);
  const canRecordMoney = access ? access.money : sessionHasRole(actorRole, null, BESPOKE_MANAGER_ROLES);
  // The stage gate engine's own role rule; the page does not offer what it will refuse.
  const roleMayWorkStage = step ? stageRoleAllows(actorRole, step.stage) : false;
  const isArchived = order.status === "ARCHIVED";
  const [tab, setTab] = useState<OrderTab>("now");
  const progress = stepProgress(steps);
  const numberedSteps = visibleSteps(steps);
  const deliveryDays = order.deliveryDate
    ? Math.round((new Date(order.deliveryDate).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000)
    : null;
  const latestUpdate = [...order.stageHistory].sort(
    (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime(),
  )[0];
  const deliveryComplete = Boolean(order.deliveredAt);

  const seedNotesFromOrder = (next: OrderWithRelations, preferId: string | null = selectedStepId) => {
    const nextStep = workingStep(next.steps, preferId);
    setSelectedStepId(nextStep?.id ?? null);
    const seeded = notesDraftForStage(next.stageDrafts, nextStep?.id ?? "");
    setNotes(seeded);
    savedNotesRef.current = seeded;
  };

  const persistNotes = useCallback(async (value: string) => {
    if (value === savedNotesRef.current) return;
    const res = await fetch(`/api/bespoke/${order.id}/stage-draft`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes: value, orderStageId: stepId }),
    });
    if (!res.ok) return;
    savedNotesRef.current = value;
    setOrder((o) => ({
      ...o,
      stageDrafts: [
        ...(o.stageDrafts ?? []).filter((d) => d.orderStageId !== stepId),
        ...(value.trim() && step
          ? [
              {
                id: `draft-${stepId}`,
                orderId: o.id,
                orderStageId: stepId,
                stage: step.stage,
                notes: value,
                updatedById: null,
                updatedAt: new Date(),
              } satisfies OrderStageDraft,
            ]
          : []),
      ],
    }));
  }, [order.id, stepId, step]);

  /** Work on another step under way: keep the notes typed for this one, open that one's. */
  const selectStep = async (id: string) => {
    if (id === stepId) return;
    await persistNotes(notes);
    setSelectedStepId(id);
    const seeded = notesDraftForStage(order.stageDrafts, id);
    setNotes(seeded);
    savedNotesRef.current = seeded;
    setImages([]);
    setVideos([]);
  };

  useEffect(() => {
    if (notes === savedNotesRef.current) return;
    const t = window.setTimeout(() => {
      void persistNotes(notes);
    }, 800);
    return () => window.clearTimeout(t);
  }, [notes, persistNotes]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (notes !== savedNotesRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [notes]);

  const handleUpload = async (files: FileList | null, type: "images" | "videos") => {
    if (!files?.length) return;
    setUploading(true);
    setUploadProgress(0);
    try {
      const urls: string[] = [];
      const list = Array.from(files);
      for (let i = 0; i < list.length; i++) {
        const file = list[i];
        const folder = type === "videos" ? "bespoke-videos" : "bespoke-stages";
        setUploadLabel(list.length > 1 ? `${i + 1} of ${list.length}` : undefined);
        setUploadProgress(0);
        const onProgress = (p: number) => setUploadProgress(p);
        urls.push(
          type === "videos"
            ? await uploadAdminVideo(file, folder, onProgress)
            : await uploadAdminAsset(file, folder, onProgress),
        );
      }
      const mediaRes = await fetch(`/api/bespoke/${order.id}/stage-media`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ urls, kind: type === "videos" ? "VIDEO" : "IMAGE", orderStageId: stepId }),
      });
      if (!mediaRes.ok) throw new Error("Stage media save failed");
      const mediaData = (await mediaRes.json()) as { items?: OrderStageMedia[] };
      const persisted = mediaData.items ?? [];
      setOrder((o) => mergeStageMedia(o, stepId, persisted));
      if (type === "images") setImages((prev) => [...prev, ...urls]);
      else setVideos((prev) => [...prev, ...urls]);
    } catch {
      toast.error("Upload failed");
    } finally {
      setUploading(false);
      setUploadProgress(null);
      setUploadLabel(undefined);
    }
  };

  const completeStage = async () => {
    setCompleting(true);
    try {
      // BD6: taken at the session, these are this commission's measurements (and her latest).
      if (step?.stage === "CONSULTATION_SESSION" && measurementsDraft) {
        await patchCommissionMeasurements(order.id, measurementsDraft);
      }
      const res = await fetch(`/api/bespoke/${order.id}/complete-stage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes, images, videos, orderStageId: stepId }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string; failures?: { message: string }[] };
        throw new Error(err.failures?.map((f) => f.message).join(" · ") || err.error || "Failed");
      }
      const data = (await res.json()) as { item: OrderWithRelations };
      setOrder((o) => ({ ...o, ...data.item }));
      seedNotesFromOrder(data.item, null);
      setImages([]);
      setVideos([]);
      setConfirmOpen(false);
      toast.success("Stage completed — client emailed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not complete stage");
    } finally {
      setCompleting(false);
    }
  };

  const requestApproval = async () => {
    setRequestingApproval(true);
    try {
      const res = await fetch(`/api/bespoke/${order.id}/request-approval`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes, images, videos, orderStageId: stepId }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string; failures?: { message: string }[] };
        throw new Error(err.failures?.map((f) => f.message).join(" · ") || err.error || "Failed");
      }
      const data = (await res.json()) as { approval?: StageApproval };
      if (data.approval) {
        setOrder((o) => ({
          ...o,
          stageApprovals: [data.approval!, ...(o.stageApprovals ?? []).filter((a) => a.id !== data.approval!.id)],
        }));
      }
      toast.success("Client approval requested");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not request approval");
    } finally {
      setRequestingApproval(false);
    }
  };

  const revertStage = async () => {
    if (!revertTarget || !revertReason.trim()) return;
    setReverting(true);
    try {
      const res = await fetch(`/api/bespoke/${order.id}/revert-stage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderStageId: revertTarget, reason: revertReason }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string; failures?: { message: string }[] };
        throw new Error(err.failures?.map((f) => f.message).join(" · ") || err.error || "Failed");
      }
      const data = (await res.json()) as { item?: OrderWithRelations };
      if (data.item) {
        setOrder((o) => ({ ...o, ...data.item! }));
        seedNotesFromOrder(data.item, revertTarget);
      }
      toast.success("Stage reopened");
      setRevertOpen(false);
      setRevertReason("");
      setRevertTarget("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not revert");
    } finally {
      setReverting(false);
    }
  };

  const stageAssignments = order.assignments.filter((a) => a.orderStageId === stepId);

  const assignStaff = async () => {
    if (!assignStaffId) return;
    const res = await fetch(`/api/bespoke/${order.id}/assign-staff`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        staffProfileId: assignStaffId,
        role: assignRole,
        orderStageId: stepId,
      }),
    });
    if (!res.ok) {
      toast.error("Assignment failed");
      return;
    }
    const data = (await res.json()) as {
      item: OrderWithRelations["assignments"][number];
    };
    setOrder((o) => ({ ...o, assignments: [...o.assignments, data.item] }));
    setAssignStaffId("");
    toast.success("Staff assigned");
  };

  const removeAssignment = async (assignmentId: string) => {
    const res = await fetch(`/api/bespoke/${order.id}/assign-staff?assignmentId=${assignmentId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      toast.error("Could not remove assignment");
      return;
    }
    setOrder((o) => ({
      ...o,
      assignments: o.assignments.filter((a) => a.id !== assignmentId),
    }));
  };

  const recordPayment = async () => {
    const amount = parseFloat(paymentAmount);
    if (!amount) return;
    const res = await fetch(`/api/bespoke/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amountPaid: order.amountPaid + amount }),
    });
    if (!res.ok) {
      toast.error("Payment not recorded");
      return;
    }
    const data = (await res.json()) as { item: BespokeOrder };
    setOrder((o) => ({ ...o, ...data.item }));
    setPaymentAmount("");
    toast.success("Payment recorded");
  };

  return (
    <div className="space-y-6">
      <Link href="/admin/bespoke" className="inline-flex items-center gap-1 font-sans text-sm text-text-mid hover:text-nut">
        <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        Pipeline
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-11px text-text-light">{order.orderRef}</p>
          <h1 className="font-display text-ink">{title?.text ?? order.orderRef}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {isArchived ? (
              <span className="calm-chip" data-tone="neutral">Archived</span>
            ) : deliveryComplete ? (
              <span className="calm-chip" data-tone="done">Delivered</span>
            ) : deliveryDays !== null && deliveryDays < 0 ? (
              <span className="calm-chip" data-tone="wine">
                {-deliveryDays} day{deliveryDays === -1 ? "" : "s"} past delivery
              </span>
            ) : null}
            {!canRecordMoney && order.paymentsHidden ? null : order.balance > 0 ? (
              <span className="calm-chip" data-tone="needs">Balance {formatNgnKobo(order.balance)}</span>
            ) : (
              <span className="calm-chip" data-tone="done">Paid in full</span>
            )}
            {!order.productionUnlockedAt ? (
              <span className="calm-chip" data-tone="needs">Deposit not yet paid</span>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={trackingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-sand px-4 font-sans text-sm text-ink hover:border-nut"
          >
            <ExternalLink className="h-4 w-4" strokeWidth={1.75} aria-hidden />
            Her tracking page
          </a>
          {order.clientProfileId && canOpenClients ? (
            <Link
              href={`/admin/clients/${order.clientProfileId}`}
              className="inline-flex min-h-[40px] items-center rounded-full bg-choc px-5 font-sans text-sm text-cream hover:opacity-90"
            >
              Open her client file
            </Link>
          ) : null}
          {isAdminActor ? <CommissionDeleteControl orderId={order.id} orderRef={order.orderRef} /> : null}
        </div>
      </header>

      <section aria-label="Stages" className="card-surface px-5 py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-sans text-sm text-ink">
            {deliveryComplete || progress.done === progress.total ? (
              "Every stage done"
            ) : (
              <>
                Stage {Math.min(progress.done + 1, progress.total)} of {progress.total}
                {stepName ? <span className="text-text-mid"> · {stepName}</span> : null}
              </>
            )}
          </p>
          <button
            type="button"
            onClick={() => setTab("stages")}
            className="font-sans text-xs text-nut underline underline-offset-2"
          >
            See all stages
          </button>
        </div>
        <ol className="mt-3 flex gap-1" aria-hidden>
          {numberedSteps.map((s) => (
            <li
              key={s.id}
              title={`${s.number}. ${stepLabel(s)}`}
              data-status={s.status}
              className="calm-seg h-2 flex-1 rounded-full"
            />
          ))}
        </ol>
      </section>

      <nav aria-label="Order sections" className="calm-tabs -mx-1 flex gap-1 overflow-x-auto px-1">
        {ORDER_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={tab === t.id ? "true" : undefined}
            onClick={() => setTab(t.id)}
            className="calm-tab min-h-[40px] shrink-0 rounded-full px-4 font-sans text-sm"
          >
            {t.label}
          </button>
        ))}
      </nav>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div key={tab} className="calm-tabpanel min-w-0 space-y-6">
          {tab === "now" ? (
            <>
          <section className="card-surface calm-now p-6 sm:p-7">
            {isArchived ? (
              <>
                <h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-text-light">
                  Archived
                </h2>
                <p className="mt-3 font-sans text-sm text-text-mid">
                  This commission is archived and read-only. Complete and revert are closed.
                </p>
                {order.archivedReason ? (
                  <p className="mt-2 font-sans text-sm text-text-light">{order.archivedReason}</p>
                ) : null}
              </>
            ) : deliveryComplete ? (
              <>
                <h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-text-light">
                  Delivery complete
                </h2>
                <p className="mt-3 font-sans text-sm text-text-mid">
                  Marked delivered {order.deliveredAt ? formatDate(order.deliveredAt) : ""}. Waiting
                  for the client to confirm receipt, then the alteration window.
                </p>
                {order.receiptConfirmedAt ? (
                  <p className="mt-2 font-sans text-sm text-nut">
                    Receipt confirmed {formatDate(order.receiptConfirmedAt)}.
                  </p>
                ) : null}
              </>
            ) : !step ? (
              <p className="font-sans text-sm text-text-mid">No step is under way.</p>
            ) : (
              <>
            {running.length > 1 ? (
              <div className="mb-4">
                <p className="font-sans text-11px font-semibold uppercase tracking-wider text-text-light">
                  {running.length} steps under way
                </p>
                <div className="mt-2 flex flex-wrap gap-2" role="tablist">
                  {running.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      role="tab"
                      aria-selected={s.id === stepId}
                      onClick={() => void selectStep(s.id)}
                      className={cn(
                        "rounded-full border px-3 py-1 font-sans text-xs",
                        s.id === stepId ? "border-nut bg-nut text-cream" : "border-sand text-ink hover:border-nut",
                      )}
                    >
                      {stepLabel(s)}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <p className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">
              Now · {running.length > 1 ? "one of the steps under way" : "the step under way"}
            </p>
            <h2 className="mt-1 font-display text-[28px] font-medium leading-tight text-ink">{stepName}</h2>
            <div className="mt-4">
              <p className="font-sans text-11px font-semibold uppercase tracking-wider text-text-light">
                Assign staff to this stage
              </p>
              {stageAssignments.length > 0 ? (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {stageAssignments.map((a) => (
                    <li
                      key={a.id}
                      className="inline-flex items-center gap-2 rounded-full border border-sand bg-ivory px-3 py-1 font-sans text-xs text-ink"
                    >
                      <span>
                        {a.staffProfile.user.name ?? a.staffProfile.user.email}
                        {a.role ? ` — ${a.role}` : ""}
                      </span>
                      <button
                        type="button"
                        className="text-text-light hover:text-nut"
                        onClick={() => void removeAssignment(a.id)}
                        aria-label="Remove assignment"
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 font-sans text-xs text-text-light">No staff assigned yet.</p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <select
                  value={assignStaffId}
                  onChange={(e) => setAssignStaffId(e.target.value)}
                  className="min-w-[12rem] flex-1 rounded border border-sand px-2 py-2 font-sans text-sm"
                >
                  <option value="">Select staff…</option>
                  {staffList
                    .sort((a, b) => a.activeOrders - b.activeOrders)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} — {s.activeOrders} active order(s)
                      </option>
                    ))}
                </select>
                <select
                  value={assignRole}
                  onChange={(e) => setAssignRole(e.target.value)}
                  className="rounded border border-sand px-2 py-2 font-sans text-sm"
                >
                  <option value="TAILOR">Tailor</option>
                  <option value="PATTERN_CUTTER">Pattern cutter</option>
                  <option value="BEADER">Beader</option>
                  <option value="DESIGNER">Designer</option>
                </select>
                <Button size="sm" variant="secondary" onClick={() => void assignStaff()}>
                  Add staff
                </Button>
              </div>
            </div>
            <div className="mt-6">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">
                  Before it can be marked complete
                </p>
                <p className="font-sans text-xs text-text-mid" aria-live="polite">
                  {checklist.filter((c) => c.required && c.met).length} of {checklist.filter((c) => c.required).length}{" "}
                  ready
                </p>
              </div>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {checklist.filter((item) => item.tone !== "not_required").map((item) => (
                  <li
                    key={item.key}
                    data-tone={item.tone}
                    className="calm-check flex items-center gap-3 rounded-full border px-3 py-2 font-sans text-sm"
                  >
                    <span className="calm-check-mark" aria-hidden>
                      {item.mark === "tick" ? (
                        <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                      ) : item.mark === "open" ? null : (
                        <Minus className="h-3.5 w-3.5" strokeWidth={2} />
                      )}
                    </span>
                    <span>{item.displayLabel}</span>
                    <span className="sr-only">
                      {item.tone === "done" ? " (done)" : item.tone === "not_required" ? " (not needed)" : " (still to do)"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => void persistNotes(notes)}
              placeholder="A note for her about this stage (required)…"
              aria-label={`Note for ${order.clientName} about ${stepName}`}
              rows={4}
              className="mt-5 w-full rounded-xl border border-sand px-4 py-3 font-sans text-sm"
            />
            {step.stage === "CONSULTATION_SESSION" && !order.measurementsHidden ? (
              <div className="mt-4">
                <p className="font-sans text-11px text-text-mid">
                  Capture measurements now to save a trip later (optional)
                </p>
                <ClientMeasurementsPanel
                  compact
                  clientId={order.clientProfileId}
                  clientName={order.clientName}
                  initial={measurementFromRecord(order.clientProfile?.measurements ?? null)}
                  onDraftChange={setMeasurementsDraft}
                />
              </div>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-3">
              <label className="cursor-pointer">
                <span className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-sand px-4 font-sans text-sm">
                  <ImagePlus className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                  {uploading ? "Uploading…" : "Add pictures of the work"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => void handleUpload(e.target.files, "images")}
                />
              </label>
              <label className="cursor-pointer">
                <span className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-sand px-4 font-sans text-sm">
                  <Video className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                  Add videos
                </span>
                <input
                  type="file"
                  accept="video/*"
                  multiple
                  className="hidden"
                  onChange={(e) => void handleUpload(e.target.files, "videos")}
                />
              </label>
            </div>
            <UploadProgressBar value={uploadProgress} label={uploadLabel} className="mt-2 max-w-xs" />
            {stageMedia.length > 0 ? (
              <div className="mt-3">
                <div className="flex flex-wrap gap-2">
                  {stageMedia.map((m) =>
                    m.kind === "VIDEO" ? (
                      <a
                        key={m.id}
                        href={m.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-20 w-20 items-center justify-center rounded-xl border border-sand bg-ivory font-sans text-11px text-nut underline"
                      >
                        Video
                      </a>
                    ) : (
                      <a
                        key={m.id}
                        href={m.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="relative block h-20 w-20 overflow-hidden rounded-xl border border-sand"
                        title="Open full size"
                      >
                        <Image src={m.url} alt={`${stepName} photo`} fill className="object-cover" unoptimized />
                      </a>
                    ),
                  )}
                </div>
                <p className="mt-2 font-sans text-11px text-text-light">
                  {stageMedia.length} uploaded for {stepName}. When you mark it complete they go to her with the stage
                  update (email and tracking page) and stay in All stages.
                </p>
              </div>
            ) : null}
            <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-sand/60 pt-5">
              {req?.requiresClientApproval ? (
                <Button
                  variant="secondary"
                  loading={requestingApproval}
                  disabled={!canRequestApproval}
                  onClick={() => void requestApproval()}
                >
                  Request client approval
                </Button>
              ) : null}
              <Button
                disabled={!canComplete || !roleMayWorkStage}
                onClick={() => setConfirmOpen(true)}
              >
                Mark {stepName} complete
              </Button>
              {isAdminActor ? (
                <RecordProgressControl<OrderWithRelations>
                  orderId={order.id}
                  steps={steps}
                  noEmail={(order.clientEmail ?? "").trim().toLowerCase().endsWith(".invalid")}
                  onRecorded={(item) => {
                    setOrder((o) => ({ ...o, ...item }));
                    seedNotesFromOrder(item);
                  }}
                />
              ) : null}
              {isAdminActor ? (
                <Button variant="ghost" onClick={() => setRevertOpen(true)}>
                  Reopen a stage
                </Button>
              ) : null}
            </div>
            {!roleMayWorkStage ? (
              <p className="mt-2 font-sans text-11px text-text-light">
                Your role can follow this commission but not complete its stages.
              </p>
            ) : !canComplete ? (
              <p className="mt-2 font-sans text-11px text-text-light">
                {unmet.length === 1 ? "One thing" : `${unmet.length} things`} still to do above before this can be
                marked complete.
              </p>
            ) : null}
              </>
            )}
          </section>
            {latestUpdate ? (
              <section className="card-surface p-6">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">
                    Latest update she had
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab("stages")}
                    className="font-sans text-xs text-nut underline underline-offset-2"
                  >
                    All stages
                  </button>
                </div>
                <p className="mt-3 font-sans text-sm font-medium text-ink">
                  {stepsById.get(latestUpdate.orderStageId)
                    ? stepLabel(stepsById.get(latestUpdate.orderStageId)!)
                    : STAGE_LABELS[latestUpdate.stage]}
                </p>
                <p className="mt-1 font-sans text-11px text-text-light">
                  {formatDate(latestUpdate.completedAt)} · {latestUpdate.completedByName ?? "Admin"}
                </p>
                {latestUpdate.notes ? (
                  <p className="mt-2 line-clamp-3 whitespace-pre-wrap font-sans text-sm text-text-mid">{latestUpdate.notes}</p>
                ) : null}
                {latestUpdate.images.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {latestUpdate.images.slice(0, 6).map((url) => (
                      <div key={url} className="relative h-16 w-16 overflow-hidden rounded-xl border border-sand">
                        <Image src={url} alt="" fill className="object-cover" unoptimized />
                      </div>
                    ))}
                  </div>
                ) : null}
              </section>
            ) : null}
            </>
          ) : null}

          {tab === "stages" ? (
            <>
          <OrderStepsPanel<OrderWithRelations>
            orderId={order.id}
            steps={steps}
            assignments={order.assignments}
            canEdit={Boolean(access?.pipeline) && !isArchived && !deliveryComplete}
            canReopen={isAdminActor}
            productionUnlocked={Boolean(order.productionUnlockedAt)}
            onChanged={(item) => {
              setOrder((o) => ({ ...o, ...item }));
              seedNotesFromOrder(item);
            }}
          />
          {order.stageHistory.length > 0 ? (
            <section className="card-surface p-6">
              <h2 className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">
                Stage history
              </h2>
              <ul className="mt-4 space-y-6">
                {order.stageHistory.map((h) => (
                  <li key={h.id} className="border-b border-sand pb-4 last:border-0">
                    <p className="font-sans text-sm font-medium text-ink">
                      {stepsById.get(h.orderStageId) ? stepLabel(stepsById.get(h.orderStageId)!) : STAGE_LABELS[h.stage]}
                    </p>
                    <p className="mt-1 font-sans text-11px text-text-light">
                      {formatDate(h.completedAt)} · {h.completedByName ?? "Admin"}
                    </p>
                    {h.notes ? (
                      <p className="mt-2 whitespace-pre-wrap font-sans text-sm text-text-mid">{h.notes}</p>
                    ) : null}
                    {h.images.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {h.images.map((url) => (
                          <div key={url} className="relative h-16 w-16 overflow-hidden rounded-xl border border-sand">
                            <Image src={url} alt="" fill className="object-cover" unoptimized />
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
            </>
          ) : null}

          {tab === "commission" ? (
            <>
      {order.consultationId ? (
        <ConsultationBriefPanel
          variant="admin"
          brief={{
            consultationId: order.consultationId,
            bookingNumber: order.consultation?.bookingNumber ?? "—",
            occasion: order.occasionDetails ?? order.occasionType,
            outfitBrief: order.outfitBrief ?? order.sessionNotes ?? order.outfitDescription,
            moodboardImages: order.moodboardImages ?? [],
          }}
        />
      ) : null}
          <CommissionIdentityPanel
            orderId={order.id}
            composedTitle={title?.composed ?? order.orderRef}
            canEdit={canManage && !isArchived}
            initial={{
              title: order.title ?? null,
              garmentTypeId: order.garmentTypeId ?? null,
              occasionDetails: order.occasionDetails ?? null,
              eventDate: order.eventDate ? new Date(order.eventDate).toISOString() : null,
              clientLocation: order.clientLocation ?? null,
              eventLocation: order.eventLocation ?? null,
            }}
          />
          <CommissionSpecPanel
            orderId={order.id}
            initialSpec={specificationRows(order.features ?? [])}
            initialDeliveryDate={order.deliveryDate}
            canEdit={canManage}
          />
          {order.measurementsHidden ? (
            <LockedSection title="Measurements" reason="Measurements are kept for managers and the tailor or pattern cutter on this gown." />
          ) : (
            <CommissionMeasurementsCard orderId={order.id} clientId={order.clientProfileId} clientName={order.clientName} />
          )}
          <SpecificationPanel
            orderId={order.id}
            mayIssue={canManage}
            staffList={staffList.map((st) => ({ userId: st.userId, name: st.name }))}
            actorUserId={actorUserId ?? null}
            archived={isArchived}
          />
            </>
          ) : null}

          {tab === "money" ? (
            <>
          {!canRecordMoney && order.paymentsHidden ? (
            <LockedSection title="Price and balance" reason="The price agreed, payments and the balance are kept for managers and finance." />
          ) : (
          <section className="card-surface p-6">
            <h2 className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">Payment</h2>
            <dl className="mt-3 space-y-1 font-sans text-sm">
              <div className="flex justify-between">
                <dt>Total</dt>
                <dd>{formatNgnKobo(order.totalAmount)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Paid</dt>
                <dd>{formatNgnKobo(order.amountPaid)}</dd>
              </div>
              <div className="flex justify-between font-medium text-nut">
                <dt>Balance</dt>
                <dd>{formatNgnKobo(order.balance)}</dd>
              </div>
              {order.productionUnlockedAt ? (
                <div className="flex justify-between text-xs text-text-light">
                  <dt>Production unlocked</dt>
                  <dd>{formatDate(order.productionUnlockedAt)}</dd>
                </div>
              ) : (
                <div className="pt-1 text-xs text-warning">Deposit not yet satisfied — production locked</div>
              )}
            </dl>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse font-sans text-xs">
                <thead>
                  <tr className="border-b border-sand text-left text-10px font-medium uppercase tracking-wide text-text-light">
                    <th className="py-2 pr-2">Date</th>
                    <th className="py-2 pr-2 text-right">Amount</th>
                    <th className="py-2 pr-2">Method</th>
                    <th className="py-2 pr-2">Purpose</th>
                    <th className="py-2 pr-2">Status</th>
                    <th className="py-2">Confirmed by</th>
                  </tr>
                </thead>
                <tbody>
                  {(order.payments ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-3 text-text-light">
                        {order.paymentsHidden ? "Payments are visible to managers and finance." : "No ledger payments yet."}
                      </td>
                    </tr>
                  ) : (
                    (order.payments ?? []).map((p) => (
                      <tr key={p.id} className="border-b border-sand last:border-0">
                        <td className="py-2 pr-2 whitespace-nowrap">
                          {formatDate(p.confirmedAt ?? p.createdAt)}
                        </td>
                        <td className="py-2 pr-2 text-right tabular-nums">
                          {formatNgnKobo(ledgerAmount(p))}
                        </td>
                        <td className="py-2 pr-2">{p.method.replace(/_/g, " ")}</td>
                        <td className="py-2 pr-2">{p.purpose.replace(/_/g, " ")}</td>
                        <td className="py-2 pr-2">{p.status}</td>
                        <td className="py-2 text-text-light">
                          {p.confirmedBy?.name ?? p.confirmedBy?.email ?? "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {canRecordMoney ? (
            <div className="mt-4 flex gap-2">
              <input
                type="number"
                placeholder="Amount"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                className="flex-1 rounded border border-sand px-2 py-2 font-sans text-sm"
              />
              <Button size="sm" onClick={() => void recordPayment()}>
                Record
              </Button>
            </div>
            ) : null}
          </section>

          )}
          {access?.materialCost || access?.labourCost ? (
            <CostPanel
              orderId={order.id}
              canDraftLabour={Boolean(access?.labourCost)}
              assignments={order.assignments.map((a) => ({
                id: a.id,
                role: a.role,
                name: a.staffProfile.user.name ?? a.staffProfile.user.email ?? "Staff",
              }))}
            />
          ) : null}
            </>
          ) : null}

          {tab === "notes" ? (
          <NotesStream
            endpoint={`/api/bespoke/${order.id}/notes`}
            sections={[...NOTE_SECTIONS]}
            defaultSection="brief"
            canAdd={canManage && !isArchived}
            title="Notes"
            intro="Call summaries and changes she asks for. The consultation record and the brief are never rewritten by a note."
          />
          ) : null}
        </div>

        <aside className="space-y-6" aria-label="At a glance">
          {!canRecordMoney && order.paymentsHidden ? null : (
            <section className="card-surface p-6">
              <h2 className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">Payment</h2>
              <p className="mt-2 font-display text-[30px] font-medium leading-none text-ink">
                {formatNgnKobo(order.totalAmount)}
              </p>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-sand/40" aria-hidden>
                <div
                  className="calm-progress h-full rounded-full bg-[#2f5e3d]"
                  style={{ width: `${order.totalAmount ? Math.min(100, Math.round((order.amountPaid / order.totalAmount) * 100)) : 0}%` }}
                />
              </div>
              <dl className="mt-3 space-y-1 font-sans text-sm">
                <div className="flex justify-between">
                  <dt className="text-text-mid">Paid</dt>
                  <dd className="tabular-nums">{formatNgnKobo(order.amountPaid)}</dd>
                </div>
                <div className="flex justify-between font-medium">
                  <dt className={order.balance > 0 ? "text-wine" : "text-[#2f5e3d]"}>Balance</dt>
                  <dd className="tabular-nums">{order.balance > 0 ? formatNgnKobo(order.balance) : "Cleared"}</dd>
                </div>
              </dl>
              <button
                type="button"
                onClick={() => setTab("money")}
                className="mt-4 inline-flex min-h-[40px] w-full items-center justify-center rounded-full border border-sand font-sans text-sm text-ink transition-colors hover:border-nut"
              >
                {canRecordMoney ? "Record a payment" : "See payments"}
              </button>
            </section>
          )}
          <section className="card-surface p-6">
            <div className="flex items-center gap-3">
              <span className="calm-avatar" data-tone={avatarTone(order.clientName)} aria-hidden>
                {getInitials(order.clientName)}
              </span>
              <h2 className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">Client</h2>
            </div>
            <dl className="mt-4 space-y-2 font-sans text-sm">
              <div>
                <dt className="text-text-light">Name</dt>
                <dd>
                  {order.clientProfileId && canOpenClients ? (
                    <Link href={`/admin/clients/${order.clientProfileId}`} className="underline hover:text-nut">
                      {order.clientName}
                    </Link>
                  ) : (
                    order.clientName
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-text-light">Email</dt>
                <dd>{order.clientEmail}</dd>
              </div>
              {order.clientPhone ? (
                <div>
                  <dt className="text-text-light">Phone</dt>
                  <dd>
                    <a href={`tel:${order.clientPhone}`} className="underline decoration-sand underline-offset-2 hover:text-nut">
                      {order.clientPhone}
                    </a>
                  </dd>
                </div>
              ) : (
                <div className="rounded-xl bg-[#f5edd6] px-3 py-2 text-[#6e5010]">
                  No phone number on file. Add one on her client file so the house can call her.
                </div>
              )}
            </dl>
          </section>
          <section className="card-surface p-6">
            <h2 className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">Delivery</h2>
            {order.deliveryDate ? (
              <>
                <p className="mt-2 font-display text-[26px] font-medium leading-tight text-ink">
                  {formatDate(order.deliveryDate, "d MMMM yyyy")}
                </p>
                {deliveryDays !== null && !deliveryComplete ? (
                  <p className={cn("mt-1 font-sans text-sm", deliveryDays < 0 ? "text-wine" : deliveryDays <= 14 ? "text-warning" : "text-text-mid")}>
                    {deliveryDays < 0
                      ? `${-deliveryDays} day${deliveryDays === -1 ? "" : "s"} past delivery`
                      : deliveryDays === 0
                        ? "Due today"
                        : `${deliveryDays} day${deliveryDays === 1 ? "" : "s"} to go`}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="mt-2 font-sans text-sm text-text-light">No delivery date yet. Set one in The commission.</p>
            )}
            {order.eventDate ? (
              <p className="mt-3 font-sans text-sm text-text-mid">Her event {formatDate(order.eventDate, "d MMMM yyyy")}</p>
            ) : null}
          </section>
          <section className="card-surface p-6">
            <h2 className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">
              All stage assignments
            </h2>
            <ul className="mt-3 space-y-2">
              {order.assignments.length === 0 ? (
                <li className="font-sans text-sm text-text-light">No assignments yet.</li>
              ) : (
                order.assignments.map((a) => (
                  <li key={a.id} className="font-sans text-sm">
                    {a.orderStageId && stepsById.get(a.orderStageId)
                      ? `${stepLabel(stepsById.get(a.orderStageId)!)} · `
                      : a.stage
                        ? `${STAGE_LABELS[a.stage]} · `
                        : ""}
                    {a.role}: {a.staffProfile.user.name ?? a.staffProfile.user.email}
                  </li>
                ))
              )}
            </ul>
          </section>
        </aside>
      </div>

      <Modal open={revertOpen} onClose={() => setRevertOpen(false)} title="Reopen a finished stage">
        <p className="font-sans text-sm text-text-mid">
          Staff cannot reverse a stage. Only the stage you choose reopens; steps under way that need it go back to
          waiting. This is logged with your reason.
        </p>
        <select
          value={revertTarget}
          onChange={(e) => setRevertTarget(e.target.value)}
          className="mt-4 w-full rounded border border-sand px-3 py-2 font-sans text-sm"
        >
          <option value="">Select a finished stage…</option>
          {steps
            .filter((s) => s.status === "DONE")
            .map((s) => (
              <option key={s.id} value={s.id}>
                {stepLabel(s)}
              </option>
            ))}
        </select>
        <textarea
          value={revertReason}
          onChange={(e) => setRevertReason(e.target.value)}
          placeholder="Reason (required)"
          rows={3}
          className="mt-3 w-full rounded border border-sand px-3 py-2 font-sans text-sm"
        />
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setRevertOpen(false)}>
            Cancel
          </Button>
          <Button
            loading={reverting}
            disabled={!revertTarget || !revertReason.trim()}
            onClick={() => void revertStage()}
          >
            Reopen
          </Button>
        </div>
      </Modal>

      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Confirm stage completion">
        <p className="font-sans text-sm text-text-mid">
          This will send an email to <strong>{order.clientName}</strong> that {stepName} is complete, and start the
          next stage if no other is under way.
          Proceed?
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
            Cancel
          </Button>
          <Button loading={completing} onClick={() => void completeStage()}>
            Confirm &amp; Send Email
          </Button>
        </div>
      </Modal>
    </div>
  );
}

