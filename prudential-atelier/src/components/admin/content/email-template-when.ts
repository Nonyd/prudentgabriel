import type { EmailTemplateKey } from "@/lib/admin-email-catalog";

/**
 * When each email goes out, read from the code that sends it. `null`: nothing sends
 * it by itself today; it is only a starting point on the Send email page.
 * Change a line here when the sender changes.
 */
export const EMAIL_SENT_WHEN: Record<EmailTemplateKey, string | null> = {
  // Ready to wear
  rtw_order_confirmed: "A shop order is paid",
  rtw_production_started: "A shop order is marked as cutting",
  rtw_order_shipped: "A shop order is marked as shipped",
  rtw_order_delivered: "A shop order is marked as delivered",
  rtw_fulfilment_refused: "A paid order cannot be made",
  pickup_ready: "A shop order is ready for collection",
  uncollected_pickup: "A collection order has waited too long",
  shipping_quote: "A delivery price is sent to the client",
  abandoned_cart: "A signed-in client leaves pieces in her bag",
  product_review_request: "A day after a shop order is delivered",

  // Made to order
  atelier_stage_update: "A step the atelier added is completed",
  atelier_stage_consultation_booking: "Consultation booking is completed",
  atelier_stage_consultation_session: "Consultation session is completed",
  atelier_stage_invoice: "Invoice issuance is completed",
  atelier_stage_payment: "Consultation fee is completed",
  atelier_stage_sketching: "Sketching is completed",
  atelier_stage_fabric: "Fabric sourcing is completed",
  atelier_stage_design_approval: "Design approval is completed",
  atelier_stage_tailoring: "Tailoring is completed",
  atelier_stage_first_fitting: "First fitting is completed",
  atelier_stage_alterations: "Alterations are completed",
  atelier_stage_beading: "Beading and finishing is completed",
  atelier_stage_final_fitting: "Final fitting is completed",
  atelier_stage_delivery: null,
  stage_approval_request: "A step is sent to her for approval",
  stage_approval_reminder: "She has not answered an approval for 3 days",
  bespoke_confirmation: "A made-to-order request comes in",
  bespoke_balance_link: "A request is given a balance to pay",
  bespoke_delivered: "Delivery is completed",
  bespoke_review_request: "She confirms receipt, or 14 days after delivery",
  receipt_reminder: "She has not confirmed receipt for 7 days",
  invoice_issued: "An invoice is sent",
  quote_approval: null,
  balance_reminder: null,

  // Consultation
  consultation_enquiry_received: "A consultation enquiry comes in",
  consultation_enquiry_approved: "An enquiry is approved",
  consultation_enquiry_declined: "An enquiry is declined",
  consultation_pending: "An in-person consultation is paid",
  consultation_pending_virtual: "A virtual consultation is paid",
  consultation_confirmed: "A consultation date is confirmed",
  consultation_reschedule: "A consultation is moved",
  consultation_cancelled: "A consultation is cancelled",
  consultation_day_before: "The day before a consultation",
  meeting_link: "The link for a virtual consultation is sent",
  session_summary: "A consultation session is completed",
  consultation_review_request: "After a completed consultation",
  event_reminder: null,

  // Account and points
  welcome: "She signs up on the website",
  welcome_credentials: "An order, consultation or commission makes her account",
  account_exists: "Someone signs up with an email already in use",
  password_reset: "A password reset is asked for",
  payment_confirmed: "A payment is confirmed",
  payment_rejected: "A payment is not confirmed",
  bank_transfer_received: "She uploads a transfer receipt",
  bank_transfer_confirmed: null,
  loyalty_tier_upgrade: "She reaches a new tier",
  points_expiry: "Her points expire within 30 days",
  referral_success: null,
  referral_reward: "A friend she sent makes a first purchase",
  birthday_wish: "On her birthday",
  chat_reply: "We reply after the visitor has left the chat",
  job_application_confirmation: "Someone applies for a job",
  job_application_status: null,

  // Marketing
  collection_campaign: "Sent by hand from Send email",

  // Admin
  daily_report: null,
  weekly_report: null,
  contact_form: null,
  late_staff: null,
  job_application: null,
  bank_transfer_admin: "A client uploads a transfer receipt",
  rtw_fulfilment_refused_admin: "A paid order cannot be made and needs a refund",
  admin_consultation: null,

  // Staff
  staff_invitation: null,
  stage_assignment: "Someone is put on a commission",
  stage_changes_requested: "A client asks for changes to a step",
  team_birthday_wish: "On a team member's birthday",
};

/** The house's own groups (admin-email-catalog: group, and lane for client mail). */
export const EMAIL_GROUPS = [
  { id: "rtw", label: "Ready to wear" },
  { id: "mto", label: "Made to order" },
  { id: "consult", label: "Consultation" },
  { id: "account", label: "Account" },
  { id: "marketing", label: "Marketing" },
  { id: "admin", label: "Admin" },
  { id: "staff", label: "Staff" },
] as const;
export type EmailGroupId = (typeof EMAIL_GROUPS)[number]["id"];

export function emailGroupOf(t: { group: "client" | "admin" | "staff"; lane: string }): EmailGroupId {
  if (t.group !== "client") return t.group;
  return (EMAIL_GROUPS.some((g) => g.id === t.lane) ? t.lane : "account") as EmailGroupId;
}
