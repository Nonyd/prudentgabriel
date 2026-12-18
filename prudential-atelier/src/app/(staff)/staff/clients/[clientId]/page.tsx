import { ClientFileClient } from "@/components/admin/ClientFileClient";
import { StaffBackLink } from "@/components/staff/StaffPageHeader";

type Props = { params: Promise<{ clientId: string }> };

/**
 * Slice BC1 — the client file from the workroom. The API decides what shows:
 * only the commissions this person is on, and only what the staff portal
 * already shows for them (measurements for the tailor or pattern cutter).
 */
export default async function StaffClientFilePage({ params }: Props) {
  const { clientId } = await params;
  return (
    <div className="space-y-6">
      <StaffBackLink href="/staff">Back</StaffBackLink>
      <ClientFileClient clientId={clientId} portal="staff" />
    </div>
  );
}
