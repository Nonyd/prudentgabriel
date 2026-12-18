import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { resolveSessionAccess } from "@/lib/admin-auth";
import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";
import { FounderNoteEditor } from "@/components/admin/content/FounderNoteEditor";

export default async function FounderNotePage() {
  const session = await auth();
  // Only the Super Admin herself; never while she views as someone else.
  const access = session?.user ? await resolveSessionAccess(session) : null;
  if (access?.role !== "SUPER_ADMIN") redirect("/admin/content/email-templates");

  return (
    <div className="space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/content/email-templates", label: "Email templates" }}
        title="Founder’s note"
        subtitle={
          <>
            A personal letter from Mrs Prudent Gabriel-Okopi, emailed ten minutes after a client&apos;s account is
            created: when she signs up, when her first order, consultation or commission creates one, or when she
            first signs in with Google. Only you can change the words.
          </>
        }
      />
      <FounderNoteEditor />
    </div>
  );
}
