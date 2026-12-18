"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import type { BlogStatus } from "@prisma/client";
import { BulkSelectTable, type BulkColumn } from "@/components/ui/BulkSelectTable";
import { Badge } from "@/components/ui/Badge";
import { formatDate } from "@/lib/utils";
import { LayoutGrid, List, Newspaper, Plus } from "lucide-react";
import {
  CalmChip,
  CalmChipRow,
  CalmEmpty,
  CalmPageHeader,
  CalmSearch,
  calmPill,
} from "@/components/admin/calm-house/CalmHouse";

type BlogRow = {
  id: string;
  title: string;
  slug: string;
  category: string | null;
  status: BlogStatus;
  publishedAt: string | null;
  authorName: string | null;
  updatedAt: string;
  featuredImage?: string | null;
  scheduledAt?: string | null;
};

const STATUS_LABEL: Record<BlogStatus, string> = { DRAFT: "Draft", SCHEDULED: "Scheduled", PUBLISHED: "Published" };
const STATUS_TONE: Record<BlogStatus, "done" | "needs" | "neutral"> = {
  DRAFT: "neutral",
  SCHEDULED: "needs",
  PUBLISHED: "done",
};
const FILTERS = ["all", "PUBLISHED", "DRAFT", "SCHEDULED"] as const;

function statusBadge(status: BlogStatus) {
  const map: Record<BlogStatus, "grey" | "gold" | "success"> = {
    DRAFT: "grey",
    SCHEDULED: "gold",
    PUBLISHED: "success",
  };
  return <Badge variant={map[status]}>{STATUS_LABEL[status]}</Badge>;
}

export function BlogListClient() {
  const [items, setItems] = useState<BlogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<(typeof FILTERS)[number]>("all");
  const [view, setView] = useState<"cards" | "list">("cards");

  const refresh = useCallback(async () => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (statusFilter !== "all") params.set("status", statusFilter);
    const res = await fetch(`/api/blog?${params}`);
    if (!res.ok) {
      toast.error("Failed to load posts");
      return;
    }
    const data = (await res.json()) as { items: BlogRow[] };
    setItems(data.items);
    setLoading(false);
  }, [search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => void refresh(), 300);
    return () => clearTimeout(t);
  }, [refresh]);

  const handleBulkDelete = async (ids: string[]) => {
    const results = await Promise.all(
      ids.map((id) => fetch(`/api/blog/${id}`, { method: "DELETE" })),
    );
    if (results.some((r) => !r.ok)) toast.error("Some deletions failed");
    else toast.success(`Deleted ${ids.length} post(s)`);
    await refresh();
  };

  const columns: BulkColumn<BlogRow>[] = useMemo(
    () => [
      {
        key: "title",
        header: "Title",
        cell: (row) => (
          <Link
            href={`/admin/content/blog/${row.id}/edit`}
            className="font-sans text-sm font-medium text-nut hover:underline"
          >
            {row.title}
          </Link>
        ),
      },
      {
        key: "category",
        header: "Category",
        cell: (row) => (
          <span className="font-sans text-xs text-text-mid">{row.category ?? "—"}</span>
        ),
      },
      {
        key: "status",
        header: "Status",
        cell: (row) => statusBadge(row.status),
      },
      {
        key: "published",
        header: "Publish date",
        cell: (row) => (
          <span className="font-sans text-xs text-text-mid">
            {row.publishedAt ? formatDate(row.publishedAt) : "—"}
          </span>
        ),
      },
      {
        key: "author",
        header: "Author",
        cell: (row) => (
          <span className="font-sans text-xs text-text-mid">{row.authorName ?? "—"}</span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Journal"
        subtitle="Stories on the website"
        actions={
          <Link href="/admin/content/blog/new" className={calmPill("primary")}>
            <Plus className="h-4 w-4" aria-hidden />
            New post
          </Link>
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <CalmSearch
          value={search}
          onChange={setSearch}
          placeholder="Title or slug"
          label="Search posts"
          className="lg:w-72"
        />
        <CalmChipRow label="Filter posts">
          {FILTERS.map((f) => (
            <CalmChip key={f} active={statusFilter === f} onClick={() => setStatusFilter(f)}>
              {f === "all" ? "All" : STATUS_LABEL[f]}
            </CalmChip>
          ))}
        </CalmChipRow>
        <div className="flex gap-1 lg:ml-auto" role="group" aria-label="Show posts as">
          <button
            type="button"
            aria-pressed={view === "cards"}
            onClick={() => setView("cards")}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold ${
              view === "cards" ? "bg-choc text-ivory" : "text-text-mid hover:bg-sand/30"
            }`}
          >
            <LayoutGrid className="h-4 w-4" aria-hidden />
            <span className="sr-only">Cards</span>
          </button>
          <button
            type="button"
            aria-pressed={view === "list"}
            onClick={() => setView("list")}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold ${
              view === "list" ? "bg-choc text-ivory" : "text-text-mid hover:bg-sand/30"
            }`}
          >
            <List className="h-4 w-4" aria-hidden />
            <span className="sr-only">List, to select and delete</span>
          </button>
        </div>
      </div>

      {loading ? (
        <p className="font-sans text-sm text-text-mid">Loading posts…</p>
      ) : view === "list" ? (
        <BulkSelectTable
          columns={columns}
          data={items}
          onBulkDelete={handleBulkDelete}
          emptyMessage="No blog posts yet."
        />
      ) : items.length === 0 ? (
        <CalmEmpty>{search || statusFilter !== "all" ? "Nothing here with this filter." : "No blog posts yet."}</CalmEmpty>
      ) : (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4" role="list">
          {items.map((row) => {
            const when =
              row.status === "SCHEDULED" && row.scheduledAt
                ? `Scheduled · ${formatDate(row.scheduledAt)}`
                : row.publishedAt
                  ? formatDate(row.publishedAt)
                  : `Edited ${formatDate(row.updatedAt)}`;
            return (
              <li key={row.id} className="calm-card card-surface relative overflow-hidden rounded-2xl">
                <div className="relative aspect-[4/5] bg-sand/30">
                  {row.featuredImage ? (
                    // Post covers can live on any host, so a plain img avoids next/image host limits.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={row.featuredImage} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-lightbr" aria-hidden>
                      <Newspaper className="h-8 w-8" strokeWidth={1.25} />
                    </span>
                  )}
                  <span className="calm-chip absolute left-3 top-3" data-tone={STATUS_TONE[row.status]}>
                    {STATUS_LABEL[row.status]}
                  </span>
                </div>
                <div className="p-4">
                  <Link
                    href={`/admin/content/blog/${row.id}/edit`}
                    className="line-clamp-2 font-display text-xl font-semibold leading-tight text-choc after:absolute after:inset-0 focus-visible:outline-none"
                  >
                    {row.title}
                  </Link>
                  <p className="mt-1 truncate font-sans text-xs text-text-mid">
                    {[row.category, when].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
