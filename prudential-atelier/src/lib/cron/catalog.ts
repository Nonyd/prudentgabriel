export type CronCatalogEntry = {
  name: string;
  schedule: string;
  description: string;
  migrated: boolean;
  budgetMs?: number;
};

/**
 * Schedules and names only — safe to import from the Node instrumentation hook.
 * Handlers live in jobs.ts so nodemailer stays off the instrumentation graph.
 */
export const CRON_CATALOG: CronCatalogEntry[] = [
  {
    name: "abandoned-cart",
    schedule: "0 0 * * *",
    description: "Abandoned cart recovery emails",
    migrated: true,
  },
  {
    name: "abandoned-checkout",
    schedule: "*/15 * * * *",
    description: "Abandoned checkout recovery (email captured at step 1)",
    migrated: true,
    budgetMs: 50_000,
  },
  {
    name: "expired-coupons",
    schedule: "0 0 * * *",
    description: "Expire coupons past their end date",
    migrated: false,
  },
  {
    name: "rotate-qr",
    schedule: "0 0 * * *",
    description: "Rotate staff attendance QR secrets",
    migrated: false,
  },
  {
    name: "late-alert",
    schedule: "0 9 * * 1-6",
    description: "Staff late-clock-in alerts (Mon–Sat)",
    migrated: false,
  },
  {
    name: "event-reminders",
    schedule: "0 9 * * *",
    description: "Client event date reminders",
    migrated: false,
  },
  {
    name: "checkout-reservations",
    schedule: "*/15 * * * *",
    description: "Expire stale unpaid checkout holds (points, coupon). Bag was never cleared.",
    migrated: true,
    budgetMs: 50_000,
  },
  {
    name: "sale-campaigns",
    schedule: "* * * * *",
    description: "Start and end the timed sales set up in Admin → Sales (the shop also checks on its own reads)",
    migrated: true,
  },
  {
    name: "daily-report",
    schedule: "0 23 * * *",
    description: "Daily atelier operations report",
    migrated: false,
  },
  {
    name: "weekly-report",
    schedule: "0 7 * * 1",
    description: "Weekly operations report (Mondays)",
    migrated: false,
  },
  {
    name: "update-performance",
    schedule: "0 2 * * *",
    description: "Staff performance score refresh",
    migrated: true,
  },
  {
    name: "review-requests",
    schedule: "0 9 * * *",
    description: "Product + consultation + bespoke review request emails",
    migrated: true,
  },
  {
    name: "balance-reminders",
    schedule: "0 9 * * *",
    description: "Bespoke outstanding-balance reminders (14-day delivery window) and unpaid RTW shipping reminders",
    migrated: true,
  },
  {
    name: "stage-approval-reminders",
    schedule: "0 10 * * *",
    description: "Client stage-approval reminders after 72h pending",
    migrated: true,
  },
  {
    name: "chat-autoclose",
    schedule: "30 2 * * *",
    description: "BA5: close chat conversations after 30 quiet days (reversible; nothing deleted)",
    migrated: true,
  },
  {
    name: "chat-unanswered",
    schedule: "* * * * *",
    description: "BF6: tell the recipients again about an unanswered chat, then tell her honestly that nobody is free",
    migrated: true,
  },
  {
    name: "chat-retention",
    schedule: "45 2 * * *",
    description: "BA5: delete chat conversations older than Prudent Gabriel's retention period",
    migrated: true,
  },
  {
    name: "consultation-enquiry-alerts",
    schedule: "15 * * * *",
    description: "BA2: raise consultation enquiries still undecided after a day (once each)",
    migrated: true,
  },
  {
    name: "consultation-day-before",
    schedule: "0 8 * * *",
    description: "BA2: remind clients the day before a confirmed consultation",
    migrated: true,
  },
  {
    name: "unsent-quote-alerts",
    schedule: "0 11 * * *",
    description: "Alert when COMPLETED consultations have no quotation after 48h",
    migrated: true,
  },
  {
    name: "receipt-reminders",
    schedule: "0 10 * * *",
    description: "Remind clients to confirm bespoke garment receipt after 7 days",
    migrated: true,
  },
  {
    name: "archive-expired-warranty",
    schedule: "0 12 * * *",
    description: "Archive delivered commissions after the alteration window has elapsed",
    migrated: true,
  },
  {
    name: "uncollected-pickup",
    schedule: "0 10 * * *",
    description: "Remind customers of uncollected store pickup after N days",
    migrated: true,
  },
  {
    name: "prudent-points",
    schedule: "0 9 * * *",
    description: "Expire Prudent Points and send 30-day lapse reminders",
    migrated: true,
  },
  {
    name: "birthday-wishes",
    // 08:00 in Lagos.
    schedule: "0 7 * * *",
    description: "Send birthday wishes (and client birthday Prudent Points) to everyone whose birthday is today",
    migrated: true,
  },
  {
    name: "meeting-link-reminders",
    schedule: "*/15 * * * *",
    description: "About an hour before a virtual consultation: email the client the saved link, or remind admin to send one",
    migrated: true,
    budgetMs: 50_000,
  },
  {
    name: "email-outbox",
    schedule: "* * * * *",
    description:
      "Drain queued emails. Transactional first; marketing capped at 60/min. 90s budget ≈ a 500-recipient campaign in ~9 minutes.",
    migrated: true,
    budgetMs: 90_000,
  },
  {
    name: "analytics-rollup",
    schedule: "15 1 * * *",
    description: "Roll daily first-party page counts older than the retention window into monthly totals",
    migrated: true,
  },
  {
    name: "restore-drill-reminder",
    schedule: "0 9 1 1,4,7,10 *",
    description: "Quarterly reminder to run the timed backup restore drill (AZ10, deploy/DEPLOY.md)",
    migrated: true,
  },
  {
    name: "orphan-uploads",
    schedule: "30 3 * * *",
    description: "Delete careers/consultation uploads older than 48h that no row in the database references (Slice AZ5)",
    migrated: true,
  },
  {
    name: "data-retention",
    schedule: "0 4 * * *",
    description:
      "NDPA/GDPR retention: delete declined enquiries, rejected applications, old contact messages, error logs, abandoned checkouts, stored emails, routine activity and read notifications past their periods",
    migrated: true,
  },
];

export function cronPath(name: string): string {
  return `/api/cron/${name}`;
}
