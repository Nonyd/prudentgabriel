import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { savedAddressSchema } from "@/validations/order";

export async function GET() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const addresses = await prisma.address.findMany({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { id: "desc" }],
  });

  return NextResponse.json({ addresses });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = savedAddressSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const a = parsed.data;

  const created = await prisma.$transaction(async (tx) => {
    // Her first address is the one checkout fills in.
    const isDefault = Boolean(a.isDefault) || (await tx.address.count({ where: { userId } })) === 0;
    if (isDefault) {
      await tx.address.updateMany({
        where: { userId },
        data: { isDefault: false },
      });
    }

    return tx.address.create({
      data: {
        userId,
        label: a.label ?? null,
        firstName: a.firstName,
        lastName: a.lastName,
        phone: a.phone,
        street: a.line1,
        addressLine2: a.line2 ?? null,
        postalCode: a.postalCode ?? null,
        city: a.city,
        state: a.state,
        country: a.country,
        isDefault,
      },
    });
  });

  return NextResponse.json({ address: created });
}
