import { NextResponse } from "next/server";
import { getMinRedemptionPoints, getPointRateNGN } from "@/lib/points";
import { auth } from "@/auth";
import { getTierConfigs, shopPointsPer100 } from "@/lib/loyalty-tiers";
import { ensureLoyaltySettingKeys } from "@/lib/loyalty-settings-bootstrap";

export const revalidate = 0;

export async function GET() {
  await ensureLoyaltySettingKeys();
  const session = await auth();
  const userId = session?.user?.id;
  const [rateNGN, minRedemption, pointsPer100] = await Promise.all([
    getPointRateNGN(),
    getMinRedemptionPoints(),
    // What a shop order really earns: her own level, or the first level for a guest.
    userId
      ? shopPointsPer100(userId)
      : getTierConfigs().then((c) => c.find((t) => t.tier === "BRONZE")?.pointsPer100 ?? 0),
  ]);
  return NextResponse.json(
    { rateNGN, minRedemption, pointsPer100 },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
