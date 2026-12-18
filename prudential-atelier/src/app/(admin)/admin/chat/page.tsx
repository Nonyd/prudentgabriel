import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";
import { AdminChatClient } from "@/components/admin/AdminChatClient";

export const dynamic = "force-dynamic";

/** BA5: live chat inbox and its settings. */
export default async function AdminChatPage({ searchParams }: { searchParams?: Promise<{ open?: string }> }) {
  const sp = (await searchParams) ?? {};
  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Chat"
        subtitle="General support: the shop, orders, sizing, delivery. Commissions go through the enquiry form; never quote a gown here."
      />
      <AdminChatClient openId={sp.open ?? null} />
    </div>
  );
}
