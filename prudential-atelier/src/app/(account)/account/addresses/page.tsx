import Link from "next/link";
import { MapPin } from "lucide-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export default async function AddressesPage() {
  const session = await auth();
  const addresses = await prisma.address.findMany({
    where: { userId: session!.user!.id! },
    orderBy: [{ isDefault: "desc" }, { id: "desc" }],
  });

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <div>
        <h1 className="calm-account-title">Addresses</h1>
        <p className="calm-account-lede">Where we deliver to you. Saved at checkout.</p>
      </div>

      {addresses.length === 0 ? (
        <div className="calm-account-card flex flex-col items-center px-6 py-14 text-center">
          <MapPin className="h-9 w-9 text-sand" strokeWidth={1.25} aria-hidden />
          <p className="mt-4 font-display text-2xl text-choc dark:text-cream">No saved addresses yet</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {addresses.map((a, i) => (
            <article
              key={a.id}
              className="calm-account-card calm-account-rise flex flex-col overflow-hidden"
              style={{ "--d": `${0.1 + Math.min(i, 8) * 0.04}s` } as React.CSSProperties}
            >
              <div className="calm-account-swatch relative h-[96px]" data-tone={(i + 4) % 5}>
                {a.isDefault ? (
                  <span className="calm-chip absolute left-2.5 top-2.5" data-tone="done">
                    Default
                  </span>
                ) : null}
              </div>
              <div className="flex flex-col gap-1 px-4 py-3.5">
                <p className="font-sans text-[15px] font-medium text-choc dark:text-cream">
                  {a.firstName} {a.lastName}
                </p>
                <p className="font-sans text-[13px] text-text-mid">{a.phone}</p>
                <p className="mt-1 font-sans text-[14px] leading-relaxed text-text-dark">
                  {a.street}
                  {a.addressLine2 ? `, ${a.addressLine2}` : ""}
                  <br />
                  {a.city}, {a.state} · {a.country}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}

      <p className="calm-account-inset px-4 py-3 font-sans text-[14px] text-text-mid">
        To add or edit addresses, use{" "}
        <Link href="/checkout" className="font-medium text-nut underline underline-offset-2 hover:text-choc">
          checkout
        </Link>{" "}
        and tick &quot;Save this address&quot;, or contact support.
      </p>
    </div>
  );
}
