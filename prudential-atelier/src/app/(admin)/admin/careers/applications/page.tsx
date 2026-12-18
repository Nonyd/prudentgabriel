import { prisma } from "@/lib/prisma";
import { CareersApplicationsAdminClient } from "@/components/admin/careers/CareersApplicationsAdminClient";
import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";

export default async function AdminCareersApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ job?: string }>;
}) {
  const sp = await searchParams;
  const [applications, jobs] = await Promise.all([
    prisma.jobApplication.findMany({
      orderBy: { createdAt: "desc" },
      include: { job: { select: { title: true, slug: true } } },
    }),
    prisma.jobPosting.findMany({ orderBy: { title: "asc" }, select: { id: true, title: true } }),
  ]);
  const initialJobId = sp.job && jobs.some((j) => j.id === sp.job) ? sp.job : "";

  return (
    <div className="space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/careers", label: "Careers" }}
        title="Applications"
        subtitle="Everyone who applied, newest first"
      />
      <CareersApplicationsAdminClient applications={applications} jobs={jobs} initialJobId={initialJobId} />
    </div>
  );
}
