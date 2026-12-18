import type { BespokeStage } from "@prisma/client";
import { STAGE_ORDER, STAGE_SHORT_LABELS } from "@/lib/bespoke-stages";
import type { ClientStep } from "@/lib/atelier/pipeline";

type Seg = { id: string; label: string; status: ClientStep["status"] };

/** Her steps, or the fixed stages for an order read without them. */
function segmentsFor(
  steps: ClientStep[] | undefined,
  currentStage: BespokeStage,
  doneStages: BespokeStage[],
): Seg[] {
  if (steps?.length) return steps.map((s) => ({ id: s.id, label: s.label, status: s.status }));
  const done = new Set(doneStages);
  const idx = STAGE_ORDER.indexOf(currentStage);
  return STAGE_ORDER.map((stage, i) => ({
    id: stage,
    label: STAGE_SHORT_LABELS[stage],
    status: done.has(stage) ? "DONE" : i === idx ? "ACTIVE" : "PENDING",
  }));
}

/**
 * The stage bar on her commission cards: one segment per step, done in green,
 * under way in gold, the rest waiting; one line saying where it is.
 */
export function CommissionStageBar({
  steps,
  currentStage,
  doneStages = [],
  delivered,
}: {
  steps?: ClientStep[];
  currentStage: BespokeStage;
  doneStages?: BespokeStage[];
  delivered?: boolean;
}) {
  const segs = segmentsFor(steps, currentStage, doneStages).map((s) =>
    delivered ? { ...s, status: "DONE" as const } : s,
  );
  const doneCount = segs.filter((s) => s.status === "DONE").length;
  const active = segs.filter((s) => s.status === "ACTIVE");
  const activeIdx = segs.findIndex((s) => s.status === "ACTIVE");
  const where = delivered
    ? "Delivered"
    : active.length > 0
      ? `Step ${activeIdx + 1} of ${segs.length}: ${active.map((s) => s.label).join(" · ")}`
      : doneCount === segs.length
        ? "All steps done"
        : `${doneCount} of ${segs.length} steps done`;

  return (
    <div>
      <div
        className="calm-account-stages"
        role="img"
        aria-label={`${doneCount} of ${segs.length} steps done. ${where}`}
      >
        {segs.map((s) => (
          <span key={s.id} className="calm-account-stage" data-status={s.status} title={s.label} />
        ))}
      </div>
      <p className="mt-2 font-sans text-[13px] text-text-mid">
        <span className="font-medium text-ink dark:text-cream">{where}</span>
      </p>
    </div>
  );
}
