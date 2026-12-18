"use client";

import { useCallback, useEffect, useMemo, useState, type ComponentProps } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import toast from "react-hot-toast";
import { X } from "lucide-react";
import Image from "next/image";
import { collectionAdminSchema } from "@/validations/collection";
import type { z } from "zod";
import { slugifyText } from "@/lib/utils";
import { uploadAdminAsset } from "@/lib/admin-upload-xhr";
import { UploadProgressBar } from "@/components/admin/UploadProgressBar";
import type { AdminCollectionRow } from "@/components/admin/CollectionsClient";
import type { ProductListItem } from "@/types/product";
import { AlertDialog as ConfirmDialog } from "@/components/ui/AlertDialog";
import { formatUnpublishImpactMessage, type UnpublishImpact } from "@/lib/collection-unpublish-impact";

type FormValues = z.input<typeof collectionAdminSchema>;

type ManualPreview = { id: string; name: string; thumb: string | null };

function SwitchRow({ title, hint, ...input }: { title: string; hint: string } & ComponentProps<"input">) {
  const id = `collection-${input.name}`;
  return (
    <label className="calm-dialog-switchrow">
      <span>
        <b id={id}>{title}</b>
        <span className="calm-dialog-hint" id={`${id}-hint`}>
          {hint}
        </span>
      </span>
      <input
        {...input}
        type="checkbox"
        role="switch"
        aria-labelledby={id}
        aria-describedby={`${id}-hint`}
        className="calm-dialog-switch"
      />
    </label>
  );
}

export function CollectionFormModal({
  open,
  onOpenChange,
  editing,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  editing: AdminCollectionRow | null;
  onSaved: () => void;
}) {
  const isEdit = Boolean(editing);
  const [manualIds, setManualIds] = useState<string[]>([]);
  const [manualPreview, setManualPreview] = useState<Record<string, ManualPreview>>({});
  const [tagMatchCount, setTagMatchCount] = useState<number | null>(null);
  const [searchQ, setSearchQ] = useState("");
  const [searchHits, setSearchHits] = useState<ProductListItem[]>([]);
  const [seoOpen, setSeoOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [baselineManual, setBaselineManual] = useState<string[]>([]);
  const [editLoading, setEditLoading] = useState(false);
  const [unpublishMessage, setUnpublishMessage] = useState("");
  const [pendingPatch, setPendingPatch] = useState<Record<string, unknown> | null>(null);
  const [unpublishBusy, setUnpublishBusy] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(collectionAdminSchema),
    defaultValues: {
      name: "",
      slug: undefined,
      description: "",
      excerpt: "",
      coverImage: null,
      coverImageAlt: "",
      autoTag: null,
      isFeatured: false,
      isPublished: false,
      displayOrder: 0,
      season: null,
      year: null,
      metaTitle: "",
      metaDescription: "",
    },
  });

  const watchName = form.watch("name");
  const watchAutoTag = form.watch("autoTag");
  const watchCover = form.watch("coverImage");
  const watchPublished = form.watch("isPublished");
  const errors = form.formState.errors;
  const invalid = (name: keyof FormValues) => (errors[name] ? true : undefined);
  const fieldError = (name: keyof FormValues) =>
    errors[name]?.message ? (
      <span className="calm-dialog-error" role="alert">
        {errors[name]?.message}
      </span>
    ) : null;

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setEditLoading(true);
      form.reset({
        name: editing.name,
        slug: editing.slug,
        description: "",
        excerpt: editing.excerpt ?? "",
        coverImage: editing.coverImage,
        coverImageAlt: "",
        autoTag: editing.autoTag,
        isFeatured: editing.isFeatured,
        isPublished: editing.isPublished,
        displayOrder: editing.displayOrder,
        season: editing.season,
        year: editing.year,
        metaTitle: "",
        metaDescription: "",
      });
      void (async () => {
        const res = await fetch(`/api/admin/collections/${editing.id}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          collection: {
            description: string | null;
            coverImageAlt: string | null;
            metaTitle: string | null;
            metaDescription: string | null;
            manualAssignments: { productId: string; product: ProductListItem }[];
          };
        };
        const c = data.collection;
        form.setValue("description", c.description ?? "");
        form.setValue("coverImageAlt", c.coverImageAlt ?? "");
        form.setValue("metaTitle", c.metaTitle ?? "");
        form.setValue("metaDescription", c.metaDescription ?? "");
        const ids = c.manualAssignments.map((m) => m.productId);
        setManualIds(ids);
        setBaselineManual(ids);
        const prev: Record<string, ManualPreview> = {};
        for (const m of c.manualAssignments) {
          prev[m.productId] = {
            id: m.productId,
            name: m.product.name,
            thumb: m.product.images[0]?.url ?? null,
          };
        }
        setManualPreview(prev);
      })().finally(() => setEditLoading(false));
    } else {
      setEditLoading(false);
      form.reset({
        name: "",
        slug: undefined,
        description: "",
        excerpt: "",
        coverImage: null,
        coverImageAlt: "",
        autoTag: null,
        isFeatured: false,
        isPublished: false,
        displayOrder: 0,
        season: null,
        year: null,
        metaTitle: "",
        metaDescription: "",
      });
      setManualIds([]);
      setManualPreview({});
      setBaselineManual([]);
    }
  }, [open, editing, form]);

  useEffect(() => {
    const tag = (watchAutoTag ?? "").trim();
    if (!tag) {
      setTagMatchCount(null);
      return;
    }
    const t = window.setTimeout(() => {
      void (async () => {
        const res = await fetch(`/api/products?tags=${encodeURIComponent(tag)}&limit=1`);
        if (!res.ok) return;
        const data = (await res.json()) as { total: number };
        setTagMatchCount(data.total);
      })();
    }, 350);
    return () => window.clearTimeout(t);
  }, [watchAutoTag]);

  useEffect(() => {
    const q = searchQ.trim();
    if (q.length < 2) {
      setSearchHits([]);
      return;
    }
    const t = window.setTimeout(() => {
      void (async () => {
        const res = await fetch(`/api/products?search=${encodeURIComponent(q)}&limit=8`);
        if (!res.ok) return;
        const data = (await res.json()) as { products: ProductListItem[] };
        setSearchHits(data.products);
      })();
    }, 300);
    return () => window.clearTimeout(t);
  }, [searchQ]);

  const watchSlugField = form.watch("slug");
  const slugPreview = useMemo(() => {
    const s = watchSlugField;
    if (s && String(s).trim()) return slugifyText(String(s));
    return watchName ? slugifyText(watchName) : "your-slug";
  }, [watchSlugField, watchName]);

  const onNameBlur = useCallback(() => {
    if (!isEdit && watchName.trim()) {
      form.setValue("slug", slugifyText(watchName));
    }
  }, [form, isEdit, watchName]);

  const addManual = (p: ProductListItem) => {
    if (manualIds.includes(p.id)) return;
    if (manualIds.length >= 100) {
      toast.error("You can add up to 100 pieces by hand.");
      return;
    }
    setManualIds((prev) => [...prev, p.id]);
    setManualPreview((prev) => ({
      ...prev,
      [p.id]: { id: p.id, name: p.name, thumb: p.images[0]?.url ?? null },
    }));
    setSearchQ("");
    setSearchHits([]);
  };

  const removeManual = (id: string) => {
    setManualIds((prev) => prev.filter((x) => x !== id));
  };

  const onPickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadProgress(0);
    try {
      const url = await uploadAdminAsset(file, "prudential-atelier/collections", (p) => setUploadProgress(p));
      form.setValue("coverImage", url, { shouldValidate: true, shouldDirty: true });
      toast.success("Image uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      setUploadProgress(null);
      e.target.value = "";
    }
  };

  const syncManualProducts = async (collectionId: string, initialIds: string[]) => {
    const toAdd = manualIds.filter((id) => !initialIds.includes(id));
    const toRemove = initialIds.filter((id) => !manualIds.includes(id));
    for (const id of toRemove) {
      const res = await fetch(`/api/admin/collections/${collectionId}/products?productId=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("remove product failed");
    }
    for (const id of toAdd) {
      const res = await fetch(`/api/admin/collections/${collectionId}/products`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: id }),
      });
      if (!res.ok) throw new Error("add product failed");
    }
  };

  const savePatch = async (collectionId: string, body: Record<string, unknown>, confirmed: boolean) => {
    const res = await fetch(`/api/admin/collections/${collectionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, confirmUnpublishProducts: confirmed || undefined }),
    });
    if (res.status === 409) {
      const err = (await res.json().catch(() => ({}))) as { impact?: UnpublishImpact };
      if (err.impact) {
        setPendingPatch(body);
        setUnpublishMessage(formatUnpublishImpactMessage(err.impact));
        return "confirm";
      }
    }
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      toast.error(typeof err.error === "string" ? err.error : "Save failed");
      return "error";
    }
    await syncManualProducts(collectionId, baselineManual);
    toast.success("Collection saved");
    onSaved();
    return "ok";
  };

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const body = {
        ...values,
        slug: values.slug?.trim() ? slugifyText(values.slug) : undefined,
        coverImage:
          values.coverImage === "" || values.coverImage === undefined ? null : values.coverImage,
      };
      if (isEdit && editing) {
        await savePatch(editing.id, body, false);
        return;
      }

      const res = await fetch("/api/admin/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(typeof err.error === "string" ? err.error : "Create failed");
        return;
      }
      const created = (await res.json()) as { id: string };
      for (const id of manualIds) {
        const pr = await fetch(`/api/admin/collections/${created.id}/products`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId: id }),
        });
        if (!pr.ok) throw new Error("assign product failed");
      }
      toast.success("Collection saved");
      onSaved();
    } catch {
      toast.error("Save failed");
    }
  });

  return (
    <>
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        {/* One step below the unpublish warning, so the warning dims this dialog. */}
        <Dialog.Overlay className="calm-dialog-veil z-[96]" />
        <Dialog.Content className="calm-dialog-panel z-[97]" data-size="two" data-lenis-prevent>
          <div className="calm-dialog-head">
            <div className="min-w-0 flex-1">
              <Dialog.Title className="calm-dialog-title">{isEdit ? "Edit collection" : "New collection"}</Dialog.Title>
              <Dialog.Description className="calm-dialog-sub">
                {isEdit ? editing?.name : "A group of pieces with its own page"}
              </Dialog.Description>
            </div>
            <Dialog.Close className="calm-dialog-x" aria-label="Close">
              <X size={18} aria-hidden />
            </Dialog.Close>
          </div>

          <form noValidate onSubmit={onSubmit} className="calm-dialog-form">
            <div className="calm-dialog-body">
              <div className="calm-dialog-cols">
                <div className="calm-dialog-col">
                  <div>
                    <div className="calm-dialog-grid">
                      <label className="calm-dialog-field">
                        Collection name
                        <input
                          {...form.register("name", { onBlur: onNameBlur })}
                          aria-required
                          aria-invalid={invalid("name")}
                          className="calm-dialog-input"
                        />
                        {fieldError("name")}
                      </label>
                      <label className="calm-dialog-field">
                        Web address
                        <input
                          {...form.register("slug")}
                          autoComplete="off"
                          spellCheck={false}
                          aria-invalid={invalid("slug")}
                          className="calm-dialog-input"
                        />
                        {fieldError("slug")}
                      </label>
                    </div>
                    <p className="calm-dialog-hint mt-1.5">prudentgabriel.com/collections/{slugPreview}</p>
                  </div>

                  <label className="calm-dialog-field">
                    One line about it
                    <input {...form.register("excerpt")} maxLength={200} className="calm-dialog-input" />
                    {fieldError("excerpt")}
                  </label>

                  <label className="calm-dialog-field">
                    Description
                    <textarea {...form.register("description")} rows={3} maxLength={2000} className="calm-dialog-input" />
                    {fieldError("description")}
                  </label>

                  <div className="calm-dialog-grid">
                    <label className="calm-dialog-field">
                      Season
                      <input {...form.register("season")} maxLength={40} className="calm-dialog-input" />
                      {fieldError("season")}
                    </label>
                    <label className="calm-dialog-field">
                      Year
                      <input
                        type="number"
                        inputMode="numeric"
                        {...form.register("year", {
                          setValueAs: (v) => {
                            if (v === "" || v === null || v === undefined) return null;
                            const n = Number(v);
                            return Number.isFinite(n) ? n : null;
                          },
                        })}
                        aria-invalid={invalid("year")}
                        className="calm-dialog-input"
                      />
                      {fieldError("year")}
                    </label>
                  </div>

                  <div className="calm-dialog-rule">
                    <h3 className="calm-dialog-h3">Pieces in it</h3>
                    <div>
                      <label className="calm-dialog-field">
                        Bring in everything tagged
                        <input
                          {...form.register("autoTag")}
                          aria-invalid={invalid("autoTag")}
                          className="calm-dialog-input"
                          placeholder="e.g. rich-regal"
                        />
                        {fieldError("autoTag")}
                      </label>
                      <p
                        className="calm-dialog-hint mt-1.5"
                        data-tone={tagMatchCount ? "ok" : undefined}
                        aria-live="polite"
                      >
                        {tagMatchCount === null
                          ? "Every product with this tag joins by itself."
                          : tagMatchCount === 1
                            ? "1 published piece matches this tag"
                            : `${tagMatchCount} published pieces match this tag`}
                      </p>
                    </div>

                    <div className="flex flex-col gap-2">
                      <label className="calm-dialog-field">
                        Add more by hand
                        <input
                          type="search"
                          value={searchQ}
                          onChange={(e) => setSearchQ(e.target.value)}
                          onKeyDown={(e) => {
                            // Enter here searches; it must not save the collection.
                            if (e.key === "Enter") e.preventDefault();
                          }}
                          className="calm-dialog-input"
                          placeholder="Search products"
                        />
                      </label>
                      {searchHits.length > 0 ? (
                        <ul className="calm-dialog-hits" aria-label="Products found">
                          {searchHits.map((p) => {
                            const added = manualIds.includes(p.id);
                            return (
                              <li key={p.id}>
                                <button
                                  type="button"
                                  disabled={added}
                                  onClick={() => addManual(p)}
                                  className="calm-dialog-hit"
                                >
                                  <span className="calm-dialog-thumb">
                                    {p.images[0]?.url ? (
                                      <Image src={p.images[0].url} alt="" fill className="object-cover" sizes="34px" />
                                    ) : null}
                                  </span>
                                  <span className="min-w-0 flex-1">{p.name}</span>
                                  {added ? <span className="calm-dialog-hint">Added</span> : null}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}
                      {manualIds.length ? (
                        <ul className="calm-dialog-picks" aria-label="Pieces added by hand">
                          {manualIds.map((id) => {
                            const pr = manualPreview[id];
                            return (
                              <li key={id} className="calm-dialog-chip">
                                <span className="calm-dialog-thumb">
                                  {pr?.thumb ? (
                                    <Image src={pr.thumb} alt="" fill className="object-cover" sizes="34px" />
                                  ) : null}
                                </span>
                                <span className="calm-dialog-chip-name">{pr?.name ?? id}</span>
                                <button
                                  type="button"
                                  className="calm-dialog-chip-x"
                                  onClick={() => removeManual(id)}
                                  aria-label={`Remove ${pr?.name ?? "this piece"}`}
                                >
                                  <span aria-hidden>
                                    <X size={13} />
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}
                      <p className="calm-dialog-hint">
                        Pieces added by hand show first. {manualIds.length} of 100 added.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="calm-dialog-col">
                  <div className="calm-dialog-cover">
                    <div className="calm-dialog-cover-pic">
                      {watchCover ? (
                        <Image src={watchCover} alt="" fill className="object-cover" sizes="132px" />
                      ) : (
                        <span className="calm-dialog-hint">No picture yet</span>
                      )}
                    </div>
                    <div className="calm-dialog-cover-side">
                      <p className="font-medium">Cover picture</p>
                      <p className="calm-dialog-hint">An upright picture works best (3 by 4).</p>
                      <label className="calm-dialog-btn">
                        {uploading ? "Uploading…" : watchCover ? "Change picture" : "Add picture"}
                        <input
                          type="file"
                          accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                          className="sr-only"
                          disabled={uploading}
                          onChange={onPickFile}
                        />
                      </label>
                    </div>
                  </div>
                  <UploadProgressBar value={uploadProgress} />
                  <label className="calm-dialog-field">
                    Or paste a picture link
                    <input
                      type="text"
                      inputMode="url"
                      autoComplete="off"
                      {...form.register("coverImage")}
                      aria-invalid={invalid("coverImage")}
                      className="calm-dialog-input"
                      placeholder="https://"
                    />
                    {fieldError("coverImage")}
                  </label>
                  <label className="calm-dialog-field">
                    Describe the picture
                    <input
                      {...form.register("coverImageAlt")}
                      aria-invalid={invalid("coverImageAlt")}
                      className="calm-dialog-input"
                    />
                    {fieldError("coverImageAlt")}
                  </label>

                  <div className="calm-dialog-rule">
                    <SwitchRow
                      title="On the website"
                      hint={
                        watchPublished
                          ? editing?.isPublished
                            ? "Clients can see it now."
                            : "Clients can see it once you save."
                          : editing?.isPublished
                            ? "Saving asks you to confirm before pieces are hidden, including pieces that also sit in other collections."
                            : "Leave this off until launch."
                      }
                      {...form.register("isPublished")}
                    />
                    <SwitchRow
                      title="Featured on the homepage"
                      hint="Shows with your other featured collections."
                      {...form.register("isFeatured")}
                    />
                    <label className="calm-dialog-field">
                      Place in the list
                      <input
                        type="number"
                        inputMode="numeric"
                        {...form.register("displayOrder", {
                          setValueAs: (v) => {
                            if (v === "" || v === null || v === undefined) return 0;
                            const n = Number(v);
                            return Number.isFinite(n) ? n : 0;
                          },
                        })}
                        aria-invalid={invalid("displayOrder")}
                        className="calm-dialog-input"
                      />
                      {fieldError("displayOrder")}
                    </label>
                  </div>

                  <div className="calm-dialog-rule">
                    <button
                      type="button"
                      onClick={() => setSeoOpen((v) => !v)}
                      aria-expanded={seoOpen}
                      className="calm-dialog-fold"
                    >
                      How it looks on Google
                      <span aria-hidden>{seoOpen ? "Hide" : "Show"}</span>
                    </button>
                    {seoOpen ? (
                      <div className="calm-dialog-folded">
                        <label className="calm-dialog-field">
                          Title
                          <input {...form.register("metaTitle")} maxLength={60} className="calm-dialog-input" />
                        </label>
                        <label className="calm-dialog-field">
                          Short description
                          <textarea
                            {...form.register("metaDescription")}
                            maxLength={160}
                            rows={3}
                            className="calm-dialog-input"
                          />
                        </label>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>

            <div className="calm-dialog-foot">
              <Dialog.Close asChild>
                <button type="button" className="calm-dialog-btn">
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="submit"
                data-main
                disabled={form.formState.isSubmitting || (isEdit && editLoading)}
                className="calm-dialog-btn"
              >
                {form.formState.isSubmitting ? "Saving…" : "Save collection"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    <ConfirmDialog
      open={pendingPatch !== null && Boolean(editing)}
      onOpenChange={(o) => {
        if (!o) {
          setPendingPatch(null);
          setUnpublishMessage("");
        }
      }}
      title="Unpublish this collection?"
      description={unpublishMessage}
      variant="warning"
      confirmLabel="Unpublish pieces"
      loading={unpublishBusy}
      onConfirm={async () => {
        if (!editing || !pendingPatch) return;
        setUnpublishBusy(true);
        try {
          const result = await savePatch(editing.id, pendingPatch, true);
          if (result === "ok") {
            setPendingPatch(null);
            setUnpublishMessage("");
          }
        } finally {
          setUnpublishBusy(false);
        }
      }}
    />
    </>
  );
}
