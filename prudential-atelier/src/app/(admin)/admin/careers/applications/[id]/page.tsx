import { notFound } from "next/navigation";
import { format } from "date-fns";
import { prisma } from "@/lib/prisma";
import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";
import { ApplicationDetailClient } from "@/components/admin/careers/ApplicationDetailClient";

export default async function AdminCareersApplicationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const application = await prisma.jobApplication.findUnique({
    where: { id },
    include: {
      job: true,
      emailsSent: { orderBy: { sentAt: "desc" } },
    },
  });
  if (!application) notFound();

  const statusLabel = application.status.charAt(0) + application.status.slice(1).toLowerCase();
  const statusTone =
    application.status === "HIRED" ? "done" : application.status === "REJECTED" ? "wine" : "needs";

  return (
    <div className="space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/careers/applications", label: "Applications" }}
        title={application.fullName}
        subtitle={`${application.job.title} · applied ${format(new Date(application.createdAt), "d MMMM yyyy")}`}
        status={
          <span className="calm-chip" data-tone={statusTone}>
            {statusLabel}
          </span>
        }
      />
      <ApplicationDetailClient application={application} />
    </div>
  );
}
