import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { addCartLine, listCartLines } from "@/lib/cart-service";

const postSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1).optional().nullable(),
  colorId: z.string().optional().nullable(),
  quantity: z.number().int().min(1).default(1),
  sizeMode: z.enum(["STANDARD", "CUSTOM"]).optional().default("STANDARD"),
  measurements: z
    .array(
      z.object({
        key: z.string().min(1),
        value: z.number(),
        unit: z.enum(["cm", "in"]),
      }),
    )
    .optional(),
  typedUnit: z.enum(["cm", "in"]).optional(),
  optionId: z.string().min(1).optional().nullable(),
  /** A piece chosen before signing in: keep the larger quantity, never add twice. */
  joining: z.boolean().optional(),
});

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { items, removed } = await listCartLines(session.user.id);
  return NextResponse.json({ items, removed });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const json = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const result = await addCartLine(session.user.id, parsed.data);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ success: true, cartItem: result.cartItem });
}
