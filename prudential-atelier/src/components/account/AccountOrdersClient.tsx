"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Package } from "lucide-react";
import type { BespokeOrder, BespokeStage, Order, OrderItem, Product, ProductImage, StageUpdate } from "@prisma/client";
import { STAGE_SHORT_LABELS } from "@/lib/bespoke-stages";
import type { ClientStep } from "@/lib/atelier/pipeline";
import { formatDate, formatPrice } from "@/lib/utils";
import { formatBespokeBook } from "@/lib/atelier-fx";
import { defaultAccountOrdersTab, rtwTrackerStatusLabel } from "@/lib/rtw-tracker";
import { CommissionStageBar } from "@/components/account/CommissionStageBar";

type RtwOrder = Order & {
  items: (OrderItem & {
    product: Product & { images: ProductImage[] };
  })[];
};

type Bespoke = BespokeOrder & {
  /** Her order's real steps (clientSteps). */
  steps?: ClientStep[];
  stageHistory: StageUpdate[];
  consultation?: { bookingNumber: string } | null;
};

type Tab = "bespoke" | "rtw";
type CommissionFilter = "all" | "making" | "delivered";
type OrderFilter = "all" | "on_the_way" | "delivered";

const COMMISSION_FILTERS: { id: CommissionFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "making", label: "Being made" },
  { id: "delivered", label: "Delivered" },
];

const ORDER_FILTERS: { id: OrderFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "on_the_way", label: "On the way" },
  { id: "delivered", label: "Delivered" },
];

const DONE_ORDER = new Set(["DELIVERED", "COLLECTED", "ARCHIVED"]);
const CLOSED_ORDER = new Set(["CANCELLED", "REFUNDED", "ABANDONED"]);

function isDelivered(o: Bespoke): boolean {
  return o.status === "DELIVERED" || o.status === "ARCHIVED" || !!o.deliveredAt;
}

function orderTone(o: RtwOrder): "done" | "needs" | "wine" | "neutral" {
  if (DONE_ORDER.has(o.status)) return "done";
  if (CLOSED_ORDER.has(o.status)) return "wine";
  if (o.status === "PENDING" && o.paymentStatus !== "PAID") return "needs";
  return "neutral";
}

/** The picture on her commission card: her mood board first, then the workroom. */
function coverFor(o: Bespoke): string | null {
  if (o.moodboardImages?.[0]) return o.moodboardImages[0];
  for (let i = o.stageHistory.length - 1; i >= 0; i--) {
    const img = o.stageHistory[i].images?.[0];
    if (img) return img;
  }
  return null;
}

function commissionMeta(o: Bespoke, delivered: boolean): string {
  if (o.status === "ARCHIVED") return o.deliveredAt ? `Delivered ${formatDate(o.deliveredAt)}` : "Archived";
  if (delivered) return o.deliveredAt ? `Delivered ${formatDate(o.deliveredAt)}` : "Delivered";
  const now =
    o.steps?.filter((s) => s.status === "ACTIVE").map((s) => s.label).join(" · ") ||
    STAGE_SHORT_LABELS[o.currentStage as BespokeStage];
  return o.deliveryDate ? `${now} · ready by ${formatDate(o.deliveryDate)}` : now;
}

export function AccountOrdersClient({
  bespokeOrders,
  rtwOrders,
}: {
  bespokeOrders: Bespoke[];
  rtwOrders: RtwOrder[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const asked = searchParams.get("tab");
  const askedTab: Tab | null = asked === "rtw" || asked === "bespoke" ? asked : null;
  const [tab, setTab] = useState<Tab>(() => askedTab ?? defaultAccountOrdersTab(bespokeOrders.length));
  const [commissionFilter, setCommissionFilter] = useState<CommissionFilter>("all");
  const [orderFilter, setOrderFilter] = useState<OrderFilter>("all");

  // The menu opens a tab by link: follow it.
  useEffect(() => {
    if (askedTab) setTab(askedTab);
  }, [askedTab]);

  // No tab asked for: say which one we chose, so the menu marks the same one.
  useEffect(() => {
    if (!askedTab) router.replace(`${pathname}?tab=${tab}`, { scroll: false });
    // Only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (t: Tab) => {
    setTab(t);
    router.replace(`${pathname}?tab=${t}`, { scroll: false });
  };

  const commissions = bespokeOrders.filter((o) => {
    if (commissionFilter === "all") return true;
    const d = isDelivered(o);
    return commissionFilter === "delivered" ? d : !d;
  });

  const orders = rtwOrders.filter((o) => {
    if (orderFilter === "all") return true;
    if (orderFilter === "delivered") return DONE_ORDER.has(o.status);
    return !DONE_ORDER.has(o.status) && !CLOSED_ORDER.has(o.status);
  });

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <header className="calm-account-rise flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <h1 className="calm-account-title">{tab === "bespoke" ? "My commissions" : "Orders"}</h1>
          <p className="calm-account-lede">
            {tab === "bespoke" ? "Everything we are making for you" : "Your ready-to-wear pieces"}
          </p>
        </div>
        <div className="calm-tabs flex gap-1 overflow-x-auto" role="tablist" aria-label="What to show">
          {(["bespoke", "rtw"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => pick(t)}
              className="calm-account-chip whitespace-nowrap"
            >
              {t === "bespoke" ? "Commissions" : "Ready-to-wear"}
              <span className="font-sans text-[12px] opacity-70">
                {t === "bespoke" ? bespokeOrders.length : rtwOrders.length}
              </span>
            </button>
          ))}
        </div>
      </header>

      {tab === "bespoke" ? (
        <div className="calm-tabpanel space-y-4" role="tabpanel" key="bespoke">
          {bespokeOrders.length === 0 ? (
            <section className="calm-account-card flex flex-col items-center px-6 py-12 text-center">
              <p className="font-display text-[26px] text-choc dark:text-cream">No commissions yet</p>
              <p className="mt-2 max-w-sm font-sans text-[15px] text-text-mid">
                Every piece begins with a conversation. Book a consultation to get started.
              </p>
              <Link href="/consultation" className="calm-account-btn mt-5">
                Book a consultation
              </Link>
            </section>
          ) : (
            <>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter commissions">
                {COMMISSION_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={commissionFilter === f.id}
                    onClick={() => setCommissionFilter(f.id)}
                    className="calm-account-chip"
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              {commissions.length === 0 ? (
                <p className="py-8 text-center font-display text-2xl text-text-mid">Nothing here with this filter.</p>
              ) : (
                <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {commissions.map((o, i) => {
                    const delivered = isDelivered(o);
                    const cover = coverFor(o);
                    const archived = o.status === "ARCHIVED";
                    const tag = archived ? "Archived" : delivered ? "Delivered" : "Being made";
                    const tone = archived ? "neutral" : delivered ? "done" : "needs";
                    return (
                      <li
                        key={o.id}
                        className="calm-account-card calm-account-lift calm-account-rise relative flex flex-col overflow-hidden"
                        style={{ "--d": `${0.06 + Math.min(i, 6) * 0.04}s` } as React.CSSProperties}
                      >
                        <div className="relative h-[220px] shrink-0">
                          {cover ? (
                            <Image
                              src={cover}
                              alt=""
                              fill
                              className="object-cover"
                              sizes="(max-width:640px) 100vw, 360px"
                              unoptimized
                            />
                          ) : (
                            <div className="calm-account-swatch h-full w-full" data-tone={i % 5} aria-hidden />
                          )}
                          <span className="calm-chip absolute left-2.5 top-2.5" data-tone={tone}>
                            {tag}
                          </span>
                        </div>
                        <div className="flex flex-1 flex-col gap-3 p-4">
                          <div className="min-w-0">
                            <Link
                              href={`/account/orders/bespoke/${o.id}`}
                              className="block truncate font-display text-[22px] font-semibold leading-tight text-choc outline-none after:absolute after:inset-0 after:content-[''] dark:text-cream"
                            >
                              {o.outfitDescription?.trim().slice(0, 80) || "Atelier commission"}
                            </Link>
                            <p className="mt-0.5 font-sans text-[13px] text-text-mid">{commissionMeta(o, delivered)}</p>
                          </div>
                          <CommissionStageBar
                            steps={o.steps}
                            currentStage={o.currentStage}
                            doneStages={o.stageHistory.map((h) => h.stage)}
                            delivered={delivered}
                          />
                          <div className="mt-auto flex items-center justify-between gap-3 border-t border-sand/60 pt-3">
                            <div className="min-w-0 font-sans text-[13px] text-text-mid">
                              <span className="calm-account-label block">{o.orderRef}</span>
                              {o.balance > 0 ? (
                                <span className="text-wine dark:text-cream">
                                  Balance {formatBespokeBook(o.balance, o)}
                                </span>
                              ) : (
                                <span>Paid {formatBespokeBook(o.amountPaid, o)}</span>
                              )}
                            </div>
                            {o.balance > 0 && !archived ? (
                              <Link
                                href={`/account/orders/bespoke/${o.id}/pay`}
                                className="calm-account-btn relative z-[1] min-h-[40px] px-4 text-[14px]"
                              >
                                Pay balance
                              </Link>
                            ) : (
                              <span className="pill-chevron" aria-hidden>
                                <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                              </span>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="calm-tabpanel space-y-4" role="tabpanel" key="rtw">
          {rtwOrders.length === 0 ? (
            <section className="calm-account-card flex flex-col items-center px-6 py-12 text-center">
              <Package className="h-9 w-9 text-sand" strokeWidth={1.25} aria-hidden />
              <p className="mt-3 font-display text-[26px] text-choc dark:text-cream">No orders yet</p>
              <Link href="/rtw" className="calm-account-btn mt-5">
                Shop now
              </Link>
            </section>
          ) : (
            <>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter orders">
                {ORDER_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={orderFilter === f.id}
                    onClick={() => setOrderFilter(f.id)}
                    className="calm-account-chip"
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              {orders.length === 0 ? (
                <p className="py-8 text-center font-display text-2xl text-text-mid">Nothing here with this filter.</p>
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {orders.map((o) => {
                    const first = o.items[0];
                    const img = first?.product.images[0]?.url;
                    const names = o.items.map((it) => it.product.name);
                    const summary =
                      names.length <= 2 ? names.join(", ") : `${names[0]} and ${names.length - 1} more`;
                    return (
                      <li key={o.id} className="calm-account-row">
                        <div className="relative hidden h-12 w-10 shrink-0 overflow-hidden rounded-[10px] bg-sand/30 sm:block">
                          {img ? (
                            <Image src={img} alt="" fill className="object-cover object-top" sizes="40px" unoptimized />
                          ) : null}
                        </div>
                        <div className="grid min-w-0 flex-1 grid-cols-1 items-center gap-x-4 gap-y-0.5 md:grid-cols-[1fr_1.8fr_0.9fr_1fr]">
                          <Link
                            href={`/account/orders/${o.id}`}
                            className="truncate font-sans text-[15px] font-medium text-ink outline-none after:absolute after:inset-0 after:rounded-[40px] after:content-[''] dark:text-cream"
                          >
                            {o.orderNumber}
                          </Link>
                          <span className="truncate font-sans text-[14px] text-text-mid md:text-ink md:dark:text-cream">
                            {summary || `${o.items.length} item${o.items.length !== 1 ? "s" : ""}`}
                            {o.trackingNumber ? ` · ${o.trackingNumber}` : ""}
                          </span>
                          <span className="font-sans text-[13px] text-text-mid">{formatDate(o.createdAt)}</span>
                          <span className="font-sans text-[15px] text-ink md:text-right dark:text-cream">
                            {formatPrice(o.total, "NGN")}
                          </span>
                        </div>
                        <span className="calm-chip shrink-0" data-tone={orderTone(o)}>
                          {rtwTrackerStatusLabel(o.status, o.paymentStatus)}
                        </span>
                        <span className="pill-chevron shrink-0" aria-hidden>
                          <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
