import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { AddressesClient } from "@/components/account/AddressesClient";

export default async function AddressesPage() {
  const session = await auth();
  const userId = session!.user!.id!;
  const [addresses, user] = await Promise.all([
    prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: "desc" }, { id: "desc" }],
      select: {
        id: true, label: true, firstName: true, lastName: true, phone: true, street: true, addressLine2: true,
        postalCode: true, city: true, state: true, country: true, isDefault: true,
      },
    }),
    prisma.user.findUnique({ where: { id: userId }, select: { name: true, phone: true } }),
  ]);

  const [firstName = "", ...rest] = (user?.name ?? "").trim().split(/\s+/);
  return (
    <AddressesClient addresses={addresses} contact={{ firstName, lastName: rest.join(" "), phone: user?.phone ?? "" }} />
  );
}
