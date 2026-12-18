"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { ChevronRight, Loader2, Search } from "lucide-react";
import { useStaffViewer } from "@/components/staff/StaffShell";
import { StaffPageHeader } from "@/components/staff/StaffPageHeader";

type TaskRow = {
  id: string;
  orderId: string;
  orderRef: string;
  outfitDescription: string | null;
  role: string;
  assignedAt: string;
  completedAt: string | null;
  deliveryDate: string | null;
  status: string;
};

const FILTERS = [
  { key: "active", label: "In hand" },
  { key: "completed", label: "Done" },
  { key: "all", label: "All" },
] as const;

export default function StaffTasksPage() {
  const { name } = useStaffViewer();
  const [filter, setFilter] = useState<"active" | "completed" | "all">("active");
  const [items, setItems] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    setLoading(true);
    void fetch(`/api/staff/tasks?filter=${filter}`)
      .then((r) => r.json())
      .then((d) => setItems((d as { items: TaskRow[] }).items ?? []))
      .finally(() => setLoading(false));
  }, [filter]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) => [i.orderRef, i.outfitDescription ?? "", i.role].some((v) => v.toLowerCase().includes(q)));
  }, [items, search]);

  return (
    <div className="space-y-5">
      <StaffPageHeader title="My tasks" subtitle={`${name ? `${name} · ` : ""}what is yours to do`} />

      <div className="flex flex-wrap items-center gap-2">
        <label className="calm-staff-search w-full sm:w-[280px]">
          <Search className="h-4 w-4 shrink-0 text-text-light" strokeWidth={1.75} aria-hidden />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Piece, order number or role"
            aria-label="Search tasks"
          />
        </label>
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            aria-pressed={filter === f.key}
            className="calm-staff-chip"
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-choc" aria-label="Loading" />
        </div>
      ) : shown.length === 0 ? (
        <p className="py-10 text-center font-display text-24px text-text-mid">
          {items.length === 0 ? "No tasks in this view." : "Nothing matches that search."}
        </p>
      ) : (
        <section>
          <div
            aria-hidden
            className="hidden grid-cols-[2fr_1.2fr_1fr_0.9fr_32px] gap-4 px-6 pb-2 font-sans text-13px text-text-light md:grid"
          >
            <span>Task</span>
            <span>Your part</span>
            <span>Delivery</span>
            <span>Status</span>
            <span />
          </div>
          <ul className="calm-staff-pills space-y-2.5">
            {shown.map((item) => {
              const done = item.status === "Completed";
              return (
                <li
                  key={item.id}
                  className="calm-staff-pill relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-3.5 md:min-h-[68px] md:grid-cols-[2fr_1.2fr_1fr_0.9fr_32px] md:px-6"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/staff/orders/${item.orderId}`}
                      className="calm-staff-pill-link block truncate font-sans text-15px font-medium text-ink after:absolute after:inset-0 after:content-['']"
                    >
                      {item.outfitDescription ?? "Order"}
                    </Link>
                    <p className="truncate font-sans text-13px text-text-light">
                      {item.orderRef} · assigned {format(new Date(item.assignedAt), "d MMM")}
                    </p>
                  </div>
                  <p className="col-start-1 truncate font-sans text-14px text-text-mid md:col-start-auto">{item.role}</p>
                  <p className="col-start-1 font-sans text-14px text-text-mid md:col-start-auto">
                    {item.deliveryDate ? format(new Date(item.deliveryDate), "d MMM yyyy") : "—"}
                  </p>
                  <span
                    className="calm-chip col-start-2 row-start-1 justify-self-end md:col-start-auto md:row-start-auto md:justify-self-start"
                    data-tone={done ? "done" : "needs"}
                  >
                    {done ? "Done" : "In hand"}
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
