import type { CronJobContext, JobResult } from "@/lib/cron/types";
import { syncSales } from "@/lib/sales";

export async function run(ctx: CronJobContext): Promise<JobResult> {
  const r = await syncSales(ctx.now);
  return {
    processed: r.started.length + r.ended.length,
    failed: 0,
    hasMore: false,
    detail: { started: r.started.length, ended: r.ended.length },
  };
}
