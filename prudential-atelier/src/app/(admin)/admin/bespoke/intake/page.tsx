import { prisma } from "@/lib/prisma";
import { BespokeAdminTable } from "@/components/admin/BespokeAdminTable";
import { CalmPageHeader } from "@/components/admin/calm/CalmKit";

export default async function BespokeIntakePage() {
  const rows = await prisma.bespokeRequest.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Intake"
        sub="Requests from the website form, waiting to be looked at. Separate from the pipeline."
      />
      <BespokeAdminTable initial={rows} />
    </div>
  );
}
