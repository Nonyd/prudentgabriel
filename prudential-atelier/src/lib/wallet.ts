import { Prisma, type WalletEntryKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { MAX_WALLET_ENTRY_NGN, signedWalletAmount, walletEntryProblem } from "@/lib/wallet-rules";

/**
 * The client's naira wallet. Append-only: the balance is the sum of her entries and is stored
 * nowhere else. This file is the only writer.
 */

export class InsufficientWalletError extends Error {
  constructor() {
    super("Her wallet does not hold that much.");
    this.name = "InsufficientWalletError";
  }
}

type Db = Prisma.TransactionClient | typeof prisma;

export async function walletBalanceNGN(userId: string, db: Db = prisma): Promise<number> {
  const sum = await db.walletEntry.aggregate({ where: { userId }, _sum: { amountNGN: true } });
  return Number(sum._sum.amountNGN ?? 0);
}

/** True for "the table is not there yet": code can be live a moment before its migration. */
function isMissingTable(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2021";
}

export type WalletView = {
  balanceNGN: number;
  entries: {
    id: string;
    kind: WalletEntryKind;
    amountNGN: number;
    description: string;
    orderRef: string | null;
    createdByName: string | null;
    createdAt: Date;
  }[];
};

/** Her wallet for a page. Null when wallets are not available yet, so the page can leave it out. */
export async function getWalletView(userId: string, take = 20): Promise<WalletView | null> {
  try {
    const [balanceNGN, rows] = await Promise.all([
      walletBalanceNGN(userId),
      prisma.walletEntry.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take }),
    ]);
    return { balanceNGN, entries: rows.map((r) => ({ ...r, amountNGN: Number(r.amountNGN) })) };
  } catch (e) {
    if (isMissingTable(e)) return null;
    throw e;
  }
}

/**
 * Add one entry. The client's row is locked for the length of the transaction, so two people
 * using the same balance at once cannot take it below zero.
 */
export async function addWalletEntry(input: {
  userId: string;
  kind: WalletEntryKind;
  /** As typed: positive, except a correction, which carries its own sign. */
  amountNGN: number;
  description: string;
  orderRef?: string | null;
  idempotencyKey: string;
  actor: { id: string; name: string };
}): Promise<{ balanceNGN: number; created: boolean }> {
  const problem = walletEntryProblem(input);
  if (problem) throw new Error(problem);
  const amount = signedWalletAmount(input.kind, input.amountNGN);

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${input.userId} FOR UPDATE`;
    const before = await walletBalanceNGN(input.userId, tx);
    const same = await tx.walletEntry.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (same) {
      if (same.userId !== input.userId) throw new Error("Please reload the page and try again.");
      return { balanceNGN: before, created: false };
    }
    const after = Math.round((before + amount) * 100) / 100;
    if (after < 0) throw new InsufficientWalletError();
    await tx.walletEntry.create({
      data: {
        userId: input.userId,
        kind: input.kind,
        amountNGN: new Prisma.Decimal(amount.toFixed(2)),
        description: input.description.trim(),
        orderRef: input.orderRef?.trim() || null,
        idempotencyKey: input.idempotencyKey,
        createdById: input.actor.id,
        createdByName: input.actor.name,
      },
    });
    return { balanceNGN: after, created: true };
  });
}

export { MAX_WALLET_ENTRY_NGN };
