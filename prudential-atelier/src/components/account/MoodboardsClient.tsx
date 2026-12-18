"use client";

import { useState } from "react";
import Image from "next/image";
import toast from "react-hot-toast";
import { ImageIcon, Plus } from "lucide-react";
import type { Moodboard } from "@prisma/client";
import { Modal } from "@/components/ui/Modal";
import { formatDate } from "@/lib/utils";
import { UploadProgressBar } from "@/components/ui/UploadProgressBar";
import { xhrPostFormData } from "@/lib/admin-upload-xhr";

type BespokeOption = { id: string; orderRef: string };

export function MoodboardsClient({
  initial,
  bespokeOrders,
}: {
  initial: Moodboard[];
  bespokeOrders: BespokeOption[];
}) {
  const [boards, setBoards] = useState(initial);
  const [selected, setSelected] = useState<Moodboard | null>(null);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [bespokeOrderId, setBespokeOrderId] = useState("");
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<{ value: number; index: number; total: number } | null>(null);

  async function uploadFiles(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    try {
      const urls: string[] = [];
      const batch = Array.from(files).slice(0, 12 - images.length);
      for (const [i, file] of batch.entries()) {
        const fd = new FormData();
        fd.append("file", file);
        setProgress({ value: 0, index: i + 1, total: batch.length });
        const json = (await xhrPostFormData("/api/account/upload", fd, {
          onProgress: (value) => setProgress({ value, index: i + 1, total: batch.length }),
          credentials: true,
        })) as { url: string };
        urls.push(json.url);
      }
      setImages((prev) => [...prev, ...urls].slice(0, 12));
    } catch {
      toast.error("Image upload failed");
    } finally {
      setUploading(false);
      setProgress(null);
    }
  }

  async function createBoard() {
    if (!title.trim()) return;
    try {
      const res = await fetch("/api/account/moodboards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          notes: notes.trim() || undefined,
          images,
          bespokeOrderId: bespokeOrderId || null,
        }),
      });
      if (!res.ok) throw new Error();
      const json = (await res.json()) as { moodboard: Moodboard };
      setBoards((b) => [json.moodboard, ...b]);
      setCreating(false);
      setTitle("");
      setNotes("");
      setImages([]);
      setBespokeOrderId("");
      toast.success("Moodboard created");
    } catch {
      toast.error("Could not create moodboard");
    }
  }

  async function deleteBoard(id: string) {
    if (!confirm("Delete this moodboard?")) return;
    try {
      const res = await fetch(`/api/account/moodboards/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setBoards((b) => b.filter((x) => x.id !== id));
      setSelected(null);
      toast.success("Moodboard deleted");
    } catch {
      toast.error("Delete failed");
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="calm-account-title">Mood boards</h1>
          <p className="calm-account-lede">Pictures that show us what you love</p>
        </div>
        <button type="button" onClick={() => setCreating(true)} className="calm-account-btn">
          <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden />
          New mood board
        </button>
      </div>

      {boards.length === 0 ? (
        <div className="calm-account-card flex flex-col items-center px-6 py-14 text-center">
          <ImageIcon className="h-9 w-9 text-sand" strokeWidth={1.25} aria-hidden />
          <p className="mt-4 font-display text-2xl text-choc dark:text-cream">No mood boards yet</p>
          <p className="mt-1 font-sans text-sm text-text-mid">Upload the pictures that inspire you.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {boards.map((b, i) => (
            <div
              key={b.id}
              className="calm-account-card calm-account-lift calm-account-rise relative flex flex-col overflow-hidden"
              style={{ "--d": `${0.1 + Math.min(i, 8) * 0.04}s` } as React.CSSProperties}
            >
              <div className="grid h-[220px] grid-cols-2 grid-rows-2 gap-0.5 bg-sand/40">
                {[0, 1, 2, 3].map((n) => (
                  <div key={n} className="calm-account-swatch relative" data-tone={(n + i) % 5}>
                    {b.images[n] ? (
                      <Image src={b.images[n]!} alt="" fill className="object-cover" unoptimized />
                    ) : null}
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-0.5 px-3.5 py-3">
                <button
                  type="button"
                  onClick={() => setSelected(b)}
                  className="truncate text-left font-sans text-[15px] font-medium text-choc after:absolute after:inset-0 after:content-[''] focus-visible:outline-none dark:text-cream"
                >
                  {b.title}
                </button>
                <span className="font-sans text-[13px] text-text-mid">
                  {b.images.length} {b.images.length === 1 ? "picture" : "pictures"} · {formatDate(b.createdAt)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={!!selected} onClose={() => setSelected(null)} title={selected?.title ?? ""}>
        {selected ? (
          <div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {selected.images.map((url) => (
                <div key={url} className="relative aspect-square overflow-hidden rounded-[10px]">
                  <Image src={url} alt="" fill className="object-cover" unoptimized />
                </div>
              ))}
            </div>
            {selected.notes ? (
              <p className="mt-4 font-sans text-sm text-text-mid">{selected.notes}</p>
            ) : null}
            <button
              type="button"
              onClick={() => deleteBoard(selected.id)}
              className="mt-6 inline-flex min-h-[40px] items-center rounded-full px-4 font-sans text-sm text-error transition-colors hover:bg-error/10"
            >
              Delete moodboard
            </button>
          </div>
        ) : null}
      </Modal>

      {creating ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-moodboard-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[18px] border border-sand bg-bg-card p-6"
          >
            <h2 id="new-moodboard-title" className="calm-account-h2 text-[26px]">New mood board</h2>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title"
              aria-label="Title"
              className="mt-4 w-full min-h-[44px] rounded-xl border border-sand bg-bg-card px-3.5 py-2.5 font-sans text-sm"
            />
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes"
              aria-label="Notes"
              rows={3}
              className="mt-3 w-full min-h-[44px] rounded-xl border border-sand bg-bg-card px-3.5 py-2.5 font-sans text-sm"
            />
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={uploading}
              onChange={(e) => uploadFiles(e.target.files)}
              className="mt-3 w-full font-sans text-sm"
            />
            <UploadProgressBar
              value={progress?.value ?? null}
              label={progress && progress.total > 1 ? `${progress.index} of ${progress.total}` : undefined}
              tone="storefront"
              className="mt-2"
            />
            {bespokeOrders.length > 0 ? (
              <select
                value={bespokeOrderId}
                onChange={(e) => setBespokeOrderId(e.target.value)}
                className="mt-3 w-full min-h-[44px] rounded-xl border border-sand bg-bg-card px-3.5 py-2.5 font-sans text-sm"
              >
                <option value="">Link to order (optional)</option>
                {bespokeOrders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderRef}
                  </option>
                ))}
              </select>
            ) : null}
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setCreating(false)} className="calm-account-btn-ghost">
                Cancel
              </button>
              <button type="button" onClick={createBoard} className="calm-account-btn">
                Save
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
