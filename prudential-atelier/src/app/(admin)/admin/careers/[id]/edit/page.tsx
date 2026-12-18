import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";
import { JobEditorClient } from "@/components/admin/careers/JobEditorClient";

export default async function AdminCareersEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await prisma.jobPosting.findUnique({ where: { id } });
  if (!job) notFound();

  return (
    <div className="space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/careers", label: "Careers" }}
        title={job.title}
        subtitle="Changes show on the careers page once saved"
      />
      <JobEditorClient job={job} />
    </div>
  );
}
