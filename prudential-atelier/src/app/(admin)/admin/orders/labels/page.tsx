import Link from "next/link";
import { redirect } from "next/navigation";
import { PrintLabelsButton } from "@/components/admin/PrintLabelsButton";
import { requireAdminApi } from "@/lib/admin-auth";
import { cmsGet, getCMSContent } from "@/lib/cms";
import { loadHouseAddressOneLine } from "@/lib/house-address";
import { buildOrderLabel, MAX_LABELS, parseLabelIds, type OrderLabel } from "@/lib/order-label";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Address labels" };

/** Address labels for the orders ticked on the orders list, ready to print and cut. */
export default async function OrderLabelsPage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string | string[] }>;
}) {
  // Same permission as the orders list. The layout checks the path too.
  const gate = await requireAdminApi("shop.orders");
  if (!gate.ok) redirect("/admin");

  const asked = parseLabelIds((await searchParams).ids);
  const ids = asked.slice(0, MAX_LABELS);
  const [orders, houseAddress, cms] = await Promise.all([
    ids.length === 0
      ? []
      : prisma.order.findMany({
          where: { id: { in: ids } },
          select: {
            id: true,
            orderNumber: true,
            shippingMethodKind: true,
            guestName: true,
            guestPhone: true,
            addressSnapshot: true,
            address: true,
            user: { select: { name: true, phone: true } },
          },
        }),
    loadHouseAddressOneLine(),
    getCMSContent(["contact_phone"]),
  ]);

  // An unset phone is stored as a bare "+234" or the sample number; neither belongs on a parcel.
  const savedPhone = cmsGet(cms, "contact_phone", "").trim();
  const digits = savedPhone.replace(/\D/g, "");
  const housePhone = digits.length >= 8 && digits !== "2348012345678" ? savedPhone : null;

  const byId = new Map(orders.map((o) => [o.id, o]));
  const built = ids.flatMap((id) => {
    const order = byId.get(id);
    return order ? [buildOrderLabel(order)] : [];
  });
  const labels = built.filter((l): l is Extract<OrderLabel, { ok: true }> => l.ok);
  const skipped = built.filter((l): l is Extract<OrderLabel, { ok: false }> => !l.ok);
  const missing = ids.length - built.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <h1 className="font-display text-ink">Address labels</h1>
          <p className="calm-ops-sub">
            {labels.length} {labels.length === 1 ? "label" : "labels"}, two across on A4
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/orders" className="calm-ops-btn calm-label-tap" data-variant="ghost">
            Back to orders
          </Link>
          {labels.length > 0 ? <PrintLabelsButton count={labels.length} /> : null}
        </div>
      </div>

      {skipped.length > 0 || missing > 0 || asked.length > MAX_LABELS ? (
        <section className="calm-ops-card font-sans text-sm text-ink print:hidden" aria-labelledby="labels-left-out">
          <h2 id="labels-left-out" className="calm-ops-h2">
            Left out
          </h2>
          <ul className="mt-3 space-y-1">
            {skipped.map((s) => (
              <li key={s.id}>
                <Link href={`/admin/orders/${s.id}`} className="font-medium underline">
                  {s.orderNumber}
                </Link>{" "}
                <span className="text-text-mid">{s.reason}</span>
              </li>
            ))}
            {missing > 0 ? (
              <li className="text-text-mid">
                {missing} {missing === 1 ? "order was" : "orders were"} not found
              </li>
            ) : null}
            {asked.length > MAX_LABELS ? (
              <li className="text-text-mid">
                Only the first {MAX_LABELS} orders are shown. Print the rest separately.
              </li>
            ) : null}
          </ul>
        </section>
      ) : null}

      {labels.length === 0 ? (
        <p className="calm-ops-empty print:hidden">
          {ids.length === 0 ? "Tick some orders on the orders list first." : "None of these orders needs a delivery label."}
        </p>
      ) : (
        <ul className="calm-label-sheet">
          {labels.map((l) => (
            <li key={l.id} className="calm-label-card">
              <p className="calm-label-order">
                Order <strong>{l.orderNumber}</strong>
              </p>
              <div className="calm-label-to">
                <p className="calm-label-small">Deliver to</p>
                <p className="calm-label-name">{l.recipient}</p>
                <address>
                  {l.lines.map((line, i) => (
                    <span key={i}>{line}</span>
                  ))}
                </address>
                <p className="calm-label-phone">{l.phone ?? "No phone on the order"}</p>
              </div>
              <div className="calm-label-from">
                <p className="calm-label-small">From</p>
                <p>
                  Prudential Atelier, {houseAddress}
                  {housePhone ? `, ${housePhone}` : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
