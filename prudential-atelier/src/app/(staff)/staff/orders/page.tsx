"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { differenceInCalendarDays, format } from "date-fns";
import { ChevronRight, Loader2, Search } from "lucide-react";
import { StaffPageHeader } from "@/components/staff/StaffPageHeader";

type Row = {
  id: string;
  orderRef: string;
  title: string;
  clientName: string;
  clientProfileId: string | null;
  deliveryDate: string | null;
  stageLabel: string | null;
  status: string;
  archived: boolean;
  createdAt: string;
};

const FINISHED = new Set(["DELIVERED", "COLLECTED", "CANCELLED", "REFUNDED"]);

function humanStatus(s: string) {
  const t = s.replace(/_/g, " ").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Where the order stands on time: closed, late, due soon, or on time. */
function timing(o: Row): { tone: "done" | "needs" | "wine" | "neutral"; text: string } {
  if (o.archived) return { tone: "neutral", text: "Archived" };
  if (FINISHED.has(o.status)) return { tone: "neutral", text: humanStatus(o.status) };
  if (!o.deliveryDate) return { tone: "neutral", text: "No date" };
  const days = differenceInCalendarDays(new Date(o.deliveryDate), new Date());
  if (days < 0) return { tone: "wine", text: `Late · ${Math.abs(days)} day${days === -1 ? "" : "s"}` };
  if (days <= 7) return { tone: "needs", text: days === 0 ? "Due today" : `${days} day${days === 1 ? "" : "s"} left` };
  return { tone: "done", text: "On time" };
}

/** The Creative Team: every client order, to read. The API refuses anyone else. */
export default function StaffAllOrdersPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [illustrator, setIllustrator] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showFinished, setShowFinished] = useState(false);

  useEffect(() => {
    void fetch("/api/staff/all-orders")
      .then(async (r) => {
        if (!r.ok) {
          setError(r.status === 403 ? "All orders are open to the Creative Team." : "Could not load the orders.");
          return;
        }
        const d = (await r.json()) as { orders: Row[]; illustrator: boolean };
        setRows(d.orders);
        setIllustrator(d.illustrator);
      })
      .catch(() => setError("Could not load the orders."));
  }, []);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? []).filter((o) => {
      if (!showFinished && (o.archived || FINISHED.has(o.status))) return false;
      if (!q) return true;
      return [o.orderRef, o.title, o.clientName].some((v) => v.toLowerCase().includes(q));
    });
  }, [rows, search, showFinished]);

  if (error) return <p className="staff-card p-5 font-sans text-sm text-text-mid">{error}</p>;
  if (!rows) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-choc" aria-label="Loading" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <StaffPageHeader
        title="All orders"
        subtitle={`Every client order, to view. ${illustrator ? "You can add sketches from each client file." : "Nothing here can be changed."}`}
      />

      <div className="flex flex-wrap items-center gap-2">
        <label className="calm-staff-search w-full sm:w-[300px]">
          <Search className="h-4 w-4 shrink-0 text-text-light" strokeWidth={1.75} aria-hidden />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Order number, client or piece"
            aria-label="Search orders"
          />
        </label>
        <button
          type="button"
          aria-pressed={showFinished}
          onClick={() => setShowFinished((v) => !v)}
          className="calm-staff-chip"
        >
          Show delivered and closed
        </button>
      </div>

      {shown.length === 0 ? (
        <p className="py-10 text-center font-display text-24px text-text-mid">No orders match.</p>
      ) : (
        <section>
          <div
            aria-hidden
            className="hidden grid-cols-[1.3fr_1.5fr_1.1fr_0.9fr_0.9fr_32px] gap-4 px-6 pb-2 font-sans text-13px text-text-light md:grid"
          >
            <span>Client</span>
            <span>Piece</span>
            <span>Stage</span>
            <span>Delivery</span>
            <span>Status</span>
            <span />
          </div>
          <ul className="calm-staff-pills space-y-2.5">
            {shown.map((o) => {
              const t = timing(o);
              return (
                <li
                  key={o.id}
                  className="calm-staff-pill relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-3.5 md:min-h-[68px] md:grid-cols-[1.3fr_1.5fr_1.1fr_0.9fr_0.9fr_32px] md:px-6"
                >
                  <div className="min-w-0">
                    {o.clientProfileId ? (
                      <Link
                        href={`/staff/clients/${o.clientProfileId}`}
                        className="relative z-[1] block truncate font-sans text-15px font-medium text-ink underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#c9a84c]"
                        title="Open client file"
                      >
                        {o.clientName}
                      </Link>
                    ) : (
                      <p className="truncate font-sans text-15px font-medium text-ink">{o.clientName}</p>
                    )}
                    <p className="truncate font-sans text-13px text-text-light">{o.orderRef}</p>
                  </div>
                  <Link
                    href={`/staff/orders/${o.id}`}
                    className="calm-staff-pill-link col-start-1 min-w-0 truncate font-sans text-14px text-text-mid after:absolute after:inset-0 after:content-[''] md:col-start-auto"
                    aria-label={`Order summary: ${o.title}, ${o.clientName}`}
                  >
                    {o.title}
                  </Link>
                  <span className="col-start-1 min-w-0 md:col-start-auto">
                    {o.stageLabel ? (
                      <span className="calm-tag max-w-full truncate">{o.stageLabel}</span>
                    ) : (
                      <span className="font-sans text-14px text-text-light">—</span>
                    )}
                  </span>
                  <p className="col-start-1 font-sans text-14px text-text-mid md:col-start-auto">
                    {o.deliveryDate ? format(new Date(o.deliveryDate), "d MMM yyyy") : "—"}
                  </p>
                  <span
                    className="calm-chip col-start-2 row-start-1 justify-self-end whitespace-nowrap md:col-start-auto md:row-start-auto md:justify-self-start"
                    data-tone={t.tone}
                  >
                    {t.text}
                  </span>
                  <span className="pill-chevron hidden md:inline-flex" aria-hidden>
                    <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
