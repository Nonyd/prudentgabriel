"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { AlertDialog } from "@/components/ui/AlertDialog";
import { CalmEmpty, CalmSearch } from "@/components/admin/calm/CalmKit";
import { UploadProgressBar } from "@/components/admin/UploadProgressBar";
import { xhrPostFormData } from "@/lib/admin-upload-xhr";

type MediaItem = { id: string; url: string; filename: string; sizeBytes: number | null; createdAt: string };
type MediaPage = { items: MediaItem[]; totalPages: number; total: number };

/** Same limit as POST /api/admin/media. */
const MAX_BYTES = 5 * 1024 * 1024;

function fileSize(bytes: number | null) {
  if (!bytes) return null;
  const mb = bytes / (1024 * 1024);
  return mb >= 0.1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const pictures = (n: number) => `${n.toLocaleString("en-NG")} ${n === 1 ? "picture" : "pictures"}`;

export function MediaLibraryTab() {
  const [page, setPage] = useState(1);
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<MediaPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [progressLabel, setProgressLabel] = useState<string | undefined>(undefined);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const q = new URLSearchParams({ page: String(page) });
      if (search) q.set("search", search);
      try {
        const res = await fetch(`/api/admin/media?${q}`, { signal });
        if (!res.ok) throw new Error("load failed");
        const j = (await res.json()) as MediaPage;
        // Deleting the last tiles of the last page leaves that page empty: step back.
        if (page > j.totalPages) {
          setPage(j.totalPages);
          return;
        }
        setData(j);
        setFailed(false);
        setSelected(new Set());
      } catch {
        if (!signal?.aborted) setFailed(true);
      }
    },
    [page, search],
  );

  useEffect(() => {
    const ctl = new AbortController();
    void load(ctl.signal);
    return () => ctl.abort();
  }, [load]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      const next = typed.trim();
      if (next === search) return;
      setSearch(next);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [typed, search]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const bulkDelete = async () => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/admin/media/bulk", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((j as { error?: string }).error ?? "Delete failed");
      }
      toast.success(`${pictures((j as { deleted?: number }).deleted ?? ids.length)} deleted`);
      setAsking(false);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  const upload = async (files: File[]) => {
    if (!files.length) return;
    const tooBig = files.find((f) => f.size > MAX_BYTES);
    if (tooBig) {
      toast.error(`${tooBig.name} is over 5 MB. Make it smaller first.`);
      return;
    }
    let done = 0;
    try {
      for (const file of files) {
        setProgressLabel(files.length > 1 ? `${done + 1} of ${files.length}` : undefined);
        setProgress(0);
        const fd = new FormData();
        fd.append("file", file);
        await xhrPostFormData("/api/admin/media", fd, { onProgress: setProgress });
        done += 1;
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setProgress(null);
      setProgressLabel(undefined);
    }
    if (!done) return;
    toast.success(`${pictures(done)} added`);
    // Newest first, so page 1 without a search is where they land.
    if (page === 1 && !search) void load();
    else {
      setTyped("");
      setSearch("");
      setPage(1);
    }
  };

  const n = selected.size;
  const uploading = progress !== null;

  return (
    <div className="calm-media-root" data-picking={n > 0 ? "" : undefined}>
      <div className="flex flex-wrap items-center gap-3">
        <CalmSearch value={typed} onChange={setTyped} placeholder="File name" label="Search by file name" />
        {data ? (
          <p className="font-sans text-sm text-text-mid" aria-live="polite">
            {pictures(data.total)}
            {search ? " found" : ""}
          </p>
        ) : null}
        <label className="calm-dialog-btn ml-auto" data-main>
          {uploading ? "Uploading…" : "Upload"}
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            disabled={uploading}
            onChange={(e) => {
              // Copied first: clearing the input empties its live file list.
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              void upload(files);
            }}
          />
        </label>
      </div>
      <UploadProgressBar value={progress} label={progressLabel} />

      {failed ? (
        <CalmEmpty
          action={
            <button type="button" className="calm-dialog-btn" onClick={() => void load()}>
              Try again
            </button>
          }
        >
          The pictures did not load.
        </CalmEmpty>
      ) : !data ? (
        <p className="font-sans text-sm text-text-mid">Loading…</p>
      ) : data.items.length === 0 ? (
        <CalmEmpty>{search ? "No file with that name." : "No pictures here yet."}</CalmEmpty>
      ) : (
        <div className="calm-media-grid">
          {data.items.map((m) => (
            <label key={m.id} className="calm-media-tile">
              <span className="calm-media-pic">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={m.url} alt="" loading="lazy" />
                <input
                  type="checkbox"
                  className="calm-media-tick"
                  aria-label={`Select ${m.filename}`}
                  checked={selected.has(m.id)}
                  onChange={() => toggle(m.id)}
                />
              </span>
              <span className="calm-media-words">
                <b title={m.filename}>{m.filename}</b>
                {fileSize(m.sizeBytes) ? <span>{fileSize(m.sizeBytes)}</span> : null}
              </span>
            </label>
          ))}
        </div>
      )}

      {data && !failed && data.totalPages > 1 ? (
        <nav aria-label="Pages" className="flex items-center justify-center gap-3">
          <button type="button" className="calm-dialog-btn" disabled={page < 2} onClick={() => setPage((p) => p - 1)}>
            Back
          </button>
          <span className="font-sans text-sm text-text-mid">
            Page {page} of {data.totalPages}
          </span>
          <button
            type="button"
            className="calm-dialog-btn"
            disabled={page >= data.totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </nav>
      ) : null}

      {n > 0 ? (
        <div role="region" aria-label="Selected pictures" className="calm-media-bar">
          <span aria-live="polite">{n} selected</span>
          <button type="button" data-danger disabled={deleting} onClick={() => setAsking(true)}>
            {deleting ? "Deleting…" : "Delete selected"}
          </button>
          <button type="button" disabled={deleting} onClick={() => setSelected(new Set())}>
            Clear
          </button>
        </div>
      ) : null}

      <AlertDialog
        open={asking}
        onOpenChange={setAsking}
        title={`Delete ${pictures(n)}?`}
        description="This cannot be undone. Any page that still uses one of them will lose the picture."
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={bulkDelete}
      />
    </div>
  );
}
