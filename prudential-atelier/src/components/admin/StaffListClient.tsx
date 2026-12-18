"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DEPARTMENT_GROUPS, departmentLabel } from "@/lib/staff-departments";
import toast from "react-hot-toast";
import { BulkSelectTable, type BulkColumn } from "@/components/ui/BulkSelectTable";
import { avatarTone, getInitials } from "@/lib/utils";
import {
  CalmChip,
  CalmEmpty,
  CalmFilters,
  CalmPageHeader,
  CalmSearch,
  calmBtnPrimary,
} from "@/components/admin/calm/CalmKit";

type StaffRow = {
  id: string;
  department: string;
  employmentType: string;
  isActive: boolean;
  user: { name: string | null; email: string; phone: string | null };
  assignments: { id: string }[];
};

export function StaffListClient() {
  const router = useRouter();
  const [items, setItems] = useState<StaffRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("all");
  const [active, setActive] = useState("all");

  const refresh = useCallback(async () => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (department !== "all") params.set("department", department);
    if (active !== "all") params.set("active", active);
    const res = await fetch(`/api/staff?${params}`);
    if (!res.ok) {
      toast.error("Failed to load staff");
      return;
    }
    const data = (await res.json()) as { items: StaffRow[] };
    setItems(data.items);
    setLoading(false);
  }, [search, department, active]);

  useEffect(() => {
    const t = setTimeout(() => void refresh(), 300);
    return () => clearTimeout(t);
  }, [refresh]);

  const handleBulkDelete = async (ids: string[]) => {
    const results = await Promise.all(
      ids.map((id) => fetch(`/api/staff/${id}`, { method: "DELETE" })),
    );
    if (results.some((r) => !r.ok)) {
      toast.error("Some deletions failed");
    } else {
      toast.success(`Deleted ${ids.length} staff member(s)`);
    }
    await refresh();
  };

  const columns: BulkColumn<StaffRow>[] = useMemo(
    () => [
      {
        key: "name",
        header: "Name",
        cell: (row) => {
          const name = row.user.name ?? row.user.email;
          return (
            <div className="flex items-center gap-3">
              <span className="calm-avatar" data-tone={avatarTone(name)} aria-hidden>
                {getInitials(name)}
              </span>
              <div className="min-w-0">
                <Link
                  href={`/admin/staff/${row.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="font-sans text-sm text-ink hover:underline"
                >
                  {name}
                </Link>
                <p className="truncate font-sans text-xs text-text-light">{row.user.email}</p>
              </div>
            </div>
          );
        },
      },
      {
        key: "department",
        header: "Role",
        cell: (row) => (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-sans text-sm text-ink">{departmentLabel(row.department)}</span>
            {row.employmentType === "FREELANCER" ? <span className="calm-tag">Freelancer</span> : null}
          </div>
        ),
      },
      {
        key: "type",
        header: "Type",
        cell: (row) => (
          <span className="font-sans text-xs text-text-mid">
            {row.employmentType.replace(/_/g, " ").toLowerCase()}
          </span>
        ),
      },
      {
        key: "assignments",
        header: "Pieces now",
        cell: (row) => (
          <span className="font-sans text-sm tabular-nums text-ink">{row.assignments.length}</span>
        ),
      },
      {
        key: "status",
        header: "Status",
        cell: (row) => (
          <CalmChip tone={row.isActive ? "done" : "wine"}>{row.isActive ? "Active" : "Inactive"}</CalmChip>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Staff"
        sub="The team, their roles and what they are working on"
        actions={
          <Link href="/admin/staff/new" className={calmBtnPrimary}>
            Add staff member
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <CalmSearch value={search} onChange={setSearch} placeholder="Name or email" />
        <label className="sr-only" htmlFor="staff-department">
          Department
        </label>
        <select
          id="staff-department"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          className="min-h-[42px] rounded-full border border-sand bg-bg-card px-4 font-sans text-sm text-ink"
        >
          <option value="all">All departments</option>
          <option value="creative_team">Whole Creative Team</option>
          {DEPARTMENT_GROUPS.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.items.map((d) => (
                <option key={d} value={d}>
                  {departmentLabel(d)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <CalmFilters
          label="Show staff"
          options={[
            { id: "all", label: "All" },
            { id: "true", label: "Active" },
            { id: "false", label: "Inactive" },
          ]}
          value={active}
          onChange={setActive}
        />
      </div>

      {loading ? (
        <p className="font-sans text-sm text-text-mid">Loading staff…</p>
      ) : items.length === 0 ? (
        <CalmEmpty
          action={
            <Link href="/admin/staff/new" className={calmBtnPrimary}>
              Add staff member
            </Link>
          }
        >
          No staff members here yet.
        </CalmEmpty>
      ) : (
        <BulkSelectTable
          columns={columns}
          data={items}
          onBulkDelete={handleBulkDelete}
          onRowClick={(row) => router.push(`/admin/staff/${row.id}`)}
          rowLabel={(row) => `Open ${row.user.name ?? row.user.email}`}
          emptyMessage="No staff match your filters."
        />
      )}
    </div>
  );
}
