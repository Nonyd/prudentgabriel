import { z } from "zod";
import { SALE_MAX_PERCENT, SALE_MIN_PERCENT } from "@/lib/sales";

const percent = z
  .number()
  .min(SALE_MIN_PERCENT, `At least ${SALE_MIN_PERCENT}% off`)
  .max(SALE_MAX_PERCENT, `At most ${SALE_MAX_PERCENT}% off`);

export const saleAdminSchema = z
  .object({
    name: z.string().trim().min(2, "Give the sale a name").max(80),
    percentOff: percent,
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    products: z
      .array(z.object({ productId: z.string().min(1), percentOff: percent }))
      .min(1, "Choose at least one product")
      .max(500),
  })
  .superRefine((d, ctx) => {
    if (d.endsAt <= d.startsAt) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "The sale must end after it starts" });
    }
    const ids = d.products.map((p) => p.productId);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: "custom", path: ["products"], message: "A product is listed twice" });
    }
  });

export type SaleAdminInput = z.infer<typeof saleAdminSchema>;

export function firstSaleError(err: z.ZodError): string {
  return err.issues[0]?.message ?? "Check the sale details";
}
