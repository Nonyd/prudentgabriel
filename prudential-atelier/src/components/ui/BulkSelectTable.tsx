"use client";

import { useCallback, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

export type BulkColumn<T> = {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
};

interface BulkSelectTableProps<T extends { id: string }> {
  columns: BulkColumn<T>[];
  data: T[];
  onBulkDelete: (ids: string[]) => Promise<void> | void;
  /**
   * Optional: the caller shows its own confirmation (e.g. a cascade preview).
   * "Delete Selected" then calls this instead of opening the generic confirm;
   * call `clearSelection` once the delete has gone through.
   */
  onBulkDeleteRequest?: (ids: string[], clearSelection: () => void) => void;
  /** The whole pill opens the item (mouse, Enter or Space); the checkbox stays separate. */
  onRowClick?: (row: T) => void;
  /** Accessible name for a clickable row. */
  rowLabel?: (row: T) => string;
  emptyMessage?: string;
}

export function BulkSelectTable<T extends { id: string }>({
  columns,
  data,
  onBulkDelete,
  onBulkDeleteRequest,
  onRowClick,
  rowLabel,
  emptyMessage = "No records found.",
}: BulkSelectTableProps<T>) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const allSelected = data.length > 0 && selected.size === data.length;
  const ids = useMemo(() => Array.from(selected), [selected]);

  const toggleAll = useCallback(() => {
    setSelected(allSelected ? new Set() : new Set(data.map((d) => d.id)));
  }, [allSelected, data]);

  const toggleOne = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const runDelete = async () => {
    setDeleting(true);
    try {
      await onBulkDelete(ids);
      setSelected(new Set());
      setConfirmOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <div className="card-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="pill-rows w-full min-w-[640px] text-left">
            <thead>
              <tr className="border-b border-sand bg-bg/50 font-sans text-10px font-semibold uppercase tracking-[0.12em] text-text-light">
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    aria-label="Select all rows"
                  />
                </th>
                {columns.map((col) => (
                  <th key={col.key} className="px-4 py-3">
                    {col.header}
                  </th>
                ))}
                {onRowClick ? <th className="w-14" aria-hidden /> : null}
              </tr>
            </thead>
            <tbody>
              {data.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + (onRowClick ? 2 : 1)}
                    className="px-4 py-12 text-center font-sans text-sm text-text-mid"
                  >
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                data.map((row) => (
                  <tr
                    key={row.id}
                    data-selected={selected.has(row.id) ? "" : undefined}
                    className={cn(
                      "border-b border-sand/70 font-sans text-xs text-text-dark",
                      onRowClick && "pill-clickable cursor-pointer",
                    )}
                    onClick={() => onRowClick?.(row)}
                    {...(onRowClick
                      ? {
                          tabIndex: 0,
                          role: "link",
                          "aria-label": rowLabel?.(row),
                          onKeyDown: (e: React.KeyboardEvent) => {
                            if (e.target !== e.currentTarget) return;
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onRowClick(row);
                            }
                          },
                        }
                      : {})}
                  >
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selected.has(row.id)}
                        onChange={() => toggleOne(row.id)}
                        aria-label={`Select row ${row.id}`}
                      />
                    </td>
                    {columns.map((col) => (
                      <td key={col.key} className="px-4 py-3">
                        {col.cell(row)}
                      </td>
                    ))}
                    {onRowClick ? (
                      <td className="w-14 py-3 pl-1 pr-4 text-right">
                        <span className="pill-chevron" aria-hidden>
                          <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                        </span>
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selected.size > 0 ? (
        <div
          role="region"
          aria-label="Selected items"
          className="calm-bulkbar fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full bg-[#2a1a0e] py-2 pl-6 pr-2 text-[#f7f2ec] shadow-[0_18px_40px_rgb(42_26_14_/_0.28)]"
        >
          <span className="font-sans text-sm" aria-live="polite">
            {selected.size} selected
          </span>
          <button
            type="button"
            onClick={() =>
              onBulkDeleteRequest
                ? onBulkDeleteRequest(ids, () => setSelected(new Set()))
                : setConfirmOpen(true)
            }
            className="min-h-[40px] rounded-full bg-[#f3e3e5] px-5 font-sans text-sm font-medium text-[#6b1c2a] transition-opacity hover:opacity-90"
          >
            Delete selected
          </button>
          <button
            type="button"
            className="min-h-[40px] rounded-full px-4 font-sans text-sm text-[#e2d1c2] transition-colors hover:bg-white/10 hover:text-[#f7f2ec]"
            onClick={() => setSelected(new Set())}
          >
            Clear
          </button>
        </div>
      ) : null}

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Delete selected items?"
        description={`This will permanently delete ${selected.size} record(s).`}
      >
        <div className="mt-6 flex justify-end gap-3">
          <Button type="button" variant="ghost-light" onClick={() => setConfirmOpen(false)}>
            Cancel
          </Button>
          <Button type="button" variant="danger" loading={deleting} onClick={() => void runDelete()}>
            Delete
          </Button>
        </div>
      </Modal>
    </>
  );
}
