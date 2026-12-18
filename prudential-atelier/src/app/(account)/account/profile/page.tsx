import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ProfileFormClient } from "@/components/account/ProfileFormClient";

export default async function ProfilePage() {
  const session = await auth();
  const user = await prisma.user.findUnique({
    where: { id: session!.user!.id! },
    select: { name: true, email: true, phone: true, image: true },
  });
  const parts = (user?.name ?? "").trim().split(/\s+/);
  const firstName = parts[0] ?? "";
  const lastName = parts.slice(1).join(" ");

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header className="calm-account-rise">
        <h1 className="calm-account-title">Profile</h1>
        <p className="calm-account-lede">Your details</p>
      </header>
      <ProfileFormClient
        initial={{ firstName, lastName, email: user?.email ?? "", phone: user?.phone ?? "", image: user?.image ?? "" }}
      />
    </div>
  );
}
