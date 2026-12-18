import { Suspense } from "react";
import { EmailOutboxClient } from "@/components/admin/EmailOutboxClient";
import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";

export default function AdminSystemEmailsPage() {
  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Emails sent"
        subtitle="Every outbound message is recorded here. Failed sends retry on their own; DEAD means a person needs to look. BOUNCED and SUPPRESSED come from Resend after the send: correct the address and send again. Filter a campaign with relatedId in the address bar."
      />
      <Suspense fallback={<p className="font-sans text-sm text-text-mid">Loading…</p>}>
        <EmailOutboxClient />
      </Suspense>
    </div>
  );
}
