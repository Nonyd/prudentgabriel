import type { CronJobDefinition, CronJobHandler } from "@/lib/cron/types";
import { CRON_CATALOG, cronPath } from "@/lib/cron/catalog";
import { run as runBalanceReminders } from "@/lib/cron/jobs/balance-reminders";
import { run as runStageApprovalReminders } from "@/lib/cron/jobs/stage-approval-reminders";
import { run as runUnsentQuoteAlerts } from "@/lib/cron/jobs/unsent-quote-alerts";
import { run as runReviewRequests } from "@/lib/cron/jobs/review-requests";
import { run as runReceiptReminders } from "@/lib/cron/jobs/receipt-reminders";
import { run as runArchiveExpiredWarranty } from "@/lib/cron/jobs/archive-expired-warranty";
import { run as runUpdatePerformance } from "@/lib/cron/jobs/update-performance";
import { run as runEmailOutbox } from "@/lib/cron/jobs/email-outbox";
import { run as runAbandonedCart } from "@/lib/cron/jobs/abandoned-cart";
import { run as runAbandonedCheckout } from "@/lib/cron/jobs/abandoned-checkout";
import { run as runUncollectedPickup } from "@/lib/cron/jobs/uncollected-pickup";
import { run as runPrudentPoints } from "@/lib/cron/jobs/prudent-points";
import { run as runBirthdayWishes } from "@/lib/cron/jobs/birthday-wishes";
import { run as runCheckoutReservations } from "@/lib/cron/jobs/checkout-reservations";
import { run as runMeetingLinkReminders } from "@/lib/cron/jobs/meeting-link-reminders";
import { run as runAnalyticsRollup } from "@/lib/cron/jobs/analytics-rollup";
import { run as runOrphanUploads } from "@/lib/cron/jobs/orphan-uploads";
import { run as runRestoreDrillReminder } from "@/lib/cron/jobs/restore-drill-reminder";
import { run as runConsultationEnquiryAlerts } from "@/lib/cron/jobs/consultation-enquiry-alerts";
import { run as runConsultationDayBefore } from "@/lib/cron/jobs/consultation-day-before";
import { run as runChatRetention } from "@/lib/cron/jobs/chat-retention";
import { run as runChatAutoclose } from "@/lib/cron/jobs/chat-autoclose";
import { run as runChatUnanswered } from "@/lib/cron/jobs/chat-unanswered";
import { run as runDataRetention } from "@/lib/cron/jobs/data-retention";
import { run as runSaleCampaigns } from "@/lib/cron/jobs/sale-campaigns";

const HANDLERS: Record<string, CronJobHandler> = {
  "abandoned-cart": runAbandonedCart,
  "abandoned-checkout": runAbandonedCheckout,
  "update-performance": runUpdatePerformance,
  "review-requests": runReviewRequests,
  "balance-reminders": runBalanceReminders,
  "stage-approval-reminders": runStageApprovalReminders,
  "unsent-quote-alerts": runUnsentQuoteAlerts,
  "receipt-reminders": runReceiptReminders,
  "archive-expired-warranty": runArchiveExpiredWarranty,
  "uncollected-pickup": runUncollectedPickup,
  "prudent-points": runPrudentPoints,
  "birthday-wishes": runBirthdayWishes,
  "checkout-reservations": runCheckoutReservations,
  "meeting-link-reminders": runMeetingLinkReminders,
  "email-outbox": runEmailOutbox,
  "analytics-rollup": runAnalyticsRollup,
  "orphan-uploads": runOrphanUploads,
  "restore-drill-reminder": runRestoreDrillReminder,
  "consultation-enquiry-alerts": runConsultationEnquiryAlerts,
  "consultation-day-before": runConsultationDayBefore,
  "chat-retention": runChatRetention,
  "chat-autoclose": runChatAutoclose,
  "chat-unanswered": runChatUnanswered,
  "data-retention": runDataRetention,
  "sale-campaigns": runSaleCampaigns,
};

/**
 * Catalog + handlers. Schedules are in catalog.ts; production host cron is
 * generated from that list (deploy/cron.d/prudentgabriel). Staging fires the
 * same routes in-process when CRON_SCHEDULER=1.
 */
export const CRON_JOBS: CronJobDefinition[] = CRON_CATALOG.map((entry) => ({
  ...entry,
  handler: HANDLERS[entry.name] ?? null,
}));

export { cronPath };

export function getCronJob(name: string): CronJobDefinition | undefined {
  return CRON_JOBS.find((j) => j.name === name);
}
