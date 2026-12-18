import Link from "next/link";
import { Plus } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { CalmPageHeader, calmPill } from "@/components/admin/calm-house/CalmHouse";
import { CareersJobsAdminClient } from "@/components/admin/careers/CareersJobsAdminClient";

export default async function AdminCareersPage() {
  const jobs = await prisma.jobPosting.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { applications: true } } },
  });

  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Careers"
        subtitle="Open roles shown on the careers page"
        actions={
          <>
            <Link href="/admin/careers/applications" className={calmPill("ghost")}>
              Applications
            </Link>
            <Link href="/admin/careers/new" className={calmPill("primary")}>
              <Plus className="h-4 w-4" aria-hidden />
              New role
            </Link>
          </>
        }
      />
      <CareersJobsAdminClient jobs={jobs} />
    </div>
  );
}
