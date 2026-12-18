import Link from "next/link";
import { ConsultationEnquiryQueue } from "@/components/admin/ConsultationEnquiryQueue";

export const dynamic = "force-dynamic";

/** BA2: the enquiry queue. Pending first, oldest first; approve or decline with a reason. */
export default async function AdminConsultationEnquiriesPage({
  searchParams,
}: {
  searchParams?: Promise<{ open?: string }>;
}) {
  const sp = (await searchParams) ?? {};
  return (
    <div className="space-y-6">
      <div>
      <h1 className="font-display text-ink">Enquiries</h1>
      <p className="calm-ops-sub max-w-2xl">
        Every consultation starts here. Approving emails the client a booking link;{" "}
        <Link href="/admin/consultations" className="underline underline-offset-2 hover:text-ink">
          bookings
        </Link>{" "}
        appear once she has proposed dates and paid.
      </p>
      </div>
      <ConsultationEnquiryQueue openId={sp.open ?? null} />
    </div>
  );
}
