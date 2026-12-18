"use client";

import { useCallback, useEffect, useState } from "react";
import { CalmPageHeader } from "@/components/admin/calm-house/CalmHouse";
import { useRouter } from "next/navigation";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import toast from "react-hot-toast";
import type { BlogStatus } from "@prisma/client";
import { Button } from "@/components/ui/Button";

type BlogPost = {
  id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string | null;
  category: string | null;
  status: BlogStatus;
  publishedAt: string | null;
  metaTitle: string | null;
  metaDesc: string | null;
};

export function BlogEditorClient({ postId }: { postId?: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(!!postId);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState<BlogStatus>("DRAFT");
  const [metaTitle, setMetaTitle] = useState("");
  const [metaDesc, setMetaDesc] = useState("");

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder: "Write your article…" }),
    ],
    editorProps: {
      attributes: {
        class:
          "min-h-[280px] px-4 py-3 font-sans text-sm leading-relaxed text-ink focus:outline-none prose prose-sm max-w-none",
      },
    },
    immediatelyRender: false,
  });

  const loadPost = useCallback(async () => {
    if (!postId) return;
    const res = await fetch(`/api/blog/${postId}`);
    if (!res.ok) {
      toast.error("Failed to load post");
      setLoading(false);
      return;
    }
    const data = (await res.json()) as { item: BlogPost };
    const post = data.item;
    setTitle(post.title);
    setExcerpt(post.excerpt ?? "");
    setCategory(post.category ?? "");
    setStatus(post.status);
    setMetaTitle(post.metaTitle ?? "");
    setMetaDesc(post.metaDesc ?? "");
    editor?.commands.setContent(post.content);
    setLoading(false);
  }, [postId, editor]);

  useEffect(() => {
    void loadPost();
  }, [loadPost]);

  async function save(nextStatus?: BlogStatus) {
    const content = editor?.getHTML() ?? "";
    if (!title.trim() || !content.trim()) {
      toast.error("Title and content are required");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title,
        content,
        excerpt: excerpt || undefined,
        category: category || undefined,
        status: nextStatus ?? status,
        metaTitle: metaTitle || undefined,
        metaDesc: metaDesc || undefined,
      };
      const res = postId
        ? await fetch(`/api/blog/${postId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch("/api/blog", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
      const data = (await res.json()) as { error?: string; item?: { id: string } };
      if (!res.ok) {
        toast.error(data.error ?? "Save failed");
        return;
      }
      toast.success(nextStatus === "PUBLISHED" ? "Published" : "Saved");
      if (!postId && data.item?.id) {
        router.push(`/admin/content/blog/${data.item.id}/edit`);
      } else {
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="font-sans text-sm text-text-mid">Loading editor…</p>;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <CalmPageHeader
        back={{ href: "/admin/content/blog", label: "Journal" }}
        title={title.trim() || (postId ? "Edit post" : "New post")}
        status={
          postId ? (
            <span
              className="calm-chip"
              data-tone={status === "PUBLISHED" ? "done" : status === "SCHEDULED" ? "needs" : "neutral"}
            >
              {status === "PUBLISHED" ? "Published" : status === "SCHEDULED" ? "Scheduled" : "Draft"}
            </span>
          ) : null
        }
        actions={
          <>
            <Button variant="ghost" loading={saving} onClick={() => void save("DRAFT")}>
              Save draft
            </Button>
            <Button loading={saving} onClick={() => void save("PUBLISHED")}>
              Publish now
            </Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <section className="card-surface min-w-0 space-y-4 rounded-2xl p-5 sm:p-6">
          <h2 className="font-display text-2xl font-semibold leading-tight text-choc">Story</h2>
          <label className="block">
            <span className="mb-1 block font-sans text-sm text-text-mid">Title</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-display text-2xl text-choc focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
            />
          </label>
          <span className="mb-1 block font-sans text-sm text-text-mid">Text</span>
          <div className="overflow-hidden rounded-xl border border-sand/70">
            <div className="flex flex-wrap gap-1 border-b border-sand/60 bg-bg/50 p-2" role="toolbar" aria-label="Text style">
              {(
                [
                  ["bold", "Bold"],
                  ["italic", "Italic"],
                  ["bulletList", "List"],
                  ["orderedList", "Numbered"],
                  ["blockquote", "Quote"],
                ] as const
              ).map(([cmd, label]) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => {
                    if (cmd === "bold") editor?.chain().focus().toggleBold().run();
                    if (cmd === "italic") editor?.chain().focus().toggleItalic().run();
                    if (cmd === "bulletList") editor?.chain().focus().toggleBulletList().run();
                    if (cmd === "orderedList") editor?.chain().focus().toggleOrderedList().run();
                    if (cmd === "blockquote") editor?.chain().focus().toggleBlockquote().run();
                  }}
                  className="inline-flex min-h-[32px] items-center rounded-full px-3 font-sans text-xs text-text-mid transition-colors hover:bg-sand/30 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
                >
                  {label}
                </button>
              ))}
            </div>
            <EditorContent editor={editor} />
          </div>
        </section>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <div className="card-surface space-y-3 rounded-2xl p-5">
            <h2 className="font-display text-2xl font-semibold leading-tight text-choc">Post settings</h2>
            <label className="block">
              <span className="mb-1 block font-sans text-sm text-text-mid">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as BlogStatus)}
                className="w-full rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-sans text-sm"
              >
                <option value="DRAFT">Draft</option>
                <option value="SCHEDULED">Scheduled</option>
                <option value="PUBLISHED">Published</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block font-sans text-sm text-text-mid">Category</span>
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-sans text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-1 block font-sans text-sm text-text-mid">Excerpt</span>
              <textarea
                rows={3}
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                className="w-full rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-sans text-sm"
              />
            </label>
          </div>
          <div className="card-surface space-y-3 rounded-2xl p-5">
            <h2 className="font-display text-2xl font-semibold leading-tight text-choc">Search</h2>
            <input
              placeholder="Meta title"
              aria-label="Meta title"
              value={metaTitle}
              onChange={(e) => setMetaTitle(e.target.value)}
              className="w-full rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-sans text-sm"
            />
            <textarea
              rows={2}
              placeholder="Meta description"
              aria-label="Meta description"
              value={metaDesc}
              onChange={(e) => setMetaDesc(e.target.value)}
              className="w-full rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-sans text-sm"
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
