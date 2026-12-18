"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { avatarTone, getInitials } from "@/lib/utils";
import { EmailRichTextEditor } from "@/components/admin/content/EmailRichTextEditor";

type Message = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  isRead: boolean;
  isReplied: boolean;
  repliedAt: string | null;
  replyNote: string | null;
  createdAt: string;
};

export function AdminMessagesClient() {
  const [items, setItems] = useState<Message[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Message | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [replyNote, setReplyNote] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadList = useCallback(async () => {
    const params = new URLSearchParams({ filter, search });
    const res = await fetch(`/api/admin/messages?${params}`);
    if (!res.ok) return;
    const j = (await res.json()) as { items: Message[]; unreadCount: number };
    setItems(j.items);
    setUnreadCount(j.unreadCount);
    setLoading(false);
  }, [filter, search]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  async function openMessage(id: string) {
    setSelectedId(id);
    const res = await fetch(`/api/admin/messages/${id}`);
    if (!res.ok) {
      toast.error("Could not load message");
      return;
    }
    const j = (await res.json()) as { item: Message };
    setDetail(j.item);
    setReplyNote(j.item.replyNote ?? "");
    void loadList();
  }

  async function markAllRead() {
    const res = await fetch("/api/admin/messages", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    if (!res.ok) {
      toast.error("Could not mark all read");
      return;
    }
    toast.success("All messages marked read");
    void loadList();
  }

  async function sendReply() {
    if (!detail || !replyBody.trim()) return;
    setSending(true);
    try {
      const res = await fetch(`/api/admin/messages/${detail.id}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ replyBody }),
      });
      if (!res.ok) throw new Error("Send failed");
      toast.success("Reply sent");
      setReplyBody("");
      void openMessage(detail.id);
      void loadList();
    } catch {
      toast.error("Could not send reply");
    } finally {
      setSending(false);
    }
  }

  async function saveNote() {
    if (!detail) return;
    const res = await fetch(`/api/admin/messages/${detail.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isReplied: true, replyNote }),
    });
    if (!res.ok) {
      toast.error("Could not save note");
      return;
    }
    toast.success("Internal note saved");
    void openMessage(detail.id);
  }

  async function deleteMessage() {
    if (!detail || !confirm("Delete this message?")) return;
    const res = await fetch(`/api/admin/messages/${detail.id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error("Delete failed");
      return;
    }
    setDetail(null);
    setSelectedId(null);
    void loadList();
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:items-start">
      <div className="card-surface overflow-hidden rounded-2xl">
        <div className="space-y-3 border-b border-sand/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-sans text-sm text-ink">
            <strong>{unreadCount}</strong> unread message{unreadCount === 1 ? "" : "s"}
          </p>
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="inline-flex min-h-[36px] items-center rounded-full px-3 font-sans text-xs text-choc hover:bg-sand/30"
          >
            Mark all read
          </button>
        </div>

        <div className="calm-tabs flex gap-2 overflow-x-auto">
          {["all", "unread", "read", "replied"].map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={`inline-flex min-h-[36px] shrink-0 items-center rounded-full border px-4 font-sans text-sm capitalize transition-colors ${
                filter === f ? "border-choc bg-choc text-ivory" : "border-sand/70 bg-bg-card text-choc hover:border-lightbr"
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search"
          aria-label="Search messages"
          type="search"
          className="h-11 w-full rounded-full border border-sand/70 bg-bg-card px-4 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
        />
        </div>

        <div className="max-h-[70vh] divide-y divide-sand/50 overflow-y-auto">
          {loading ? (
            <p className="p-4 font-sans text-sm text-text-mid">Loading…</p>
          ) : items.length === 0 ? (
            <p className="p-4 font-sans text-sm text-text-mid">No messages yet.</p>
          ) : (
            items.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => void openMessage(m.id)}
                aria-current={selectedId === m.id ? "true" : undefined}
                className={`flex w-full gap-3 px-4 py-3 text-left font-sans transition-colors duration-200 hover:bg-sand/20 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold ${
                  selectedId === m.id ? "bg-sand/30" : ""
                }`}
              >
                <span className="calm-avatar shrink-0" data-tone={avatarTone(m.name)} aria-hidden>
                  {getInitials(m.name)}
                </span>
                <span className="block min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    {!m.isRead ? <span className="h-2 w-2 shrink-0 rounded-full bg-wine" aria-label="Unread" /> : null}
                    <span className={m.isRead ? "text-sm text-ink" : "text-sm font-semibold text-ink"}>
                      {m.name}
                    </span>
                  </div>
                  <span className="shrink-0 text-xs text-text-mid">
                    {new Date(m.createdAt).toLocaleDateString("en-GB")}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs font-medium text-nut">{m.subject}</p>
                <p className="mt-0.5 line-clamp-1 text-xs text-text-mid">{m.message}</p>
                </span>
              </button>
            ))
          )}
        </div>
      </div>

      <div className="card-surface rounded-2xl p-5 sm:p-6">
        {!detail ? (
          <p className="py-10 text-center font-sans text-sm text-text-mid">Choose a message to read it.</p>
        ) : (
          <>
            <div className="border-b border-sand/50 pb-4 font-sans">
              <h2 className="font-display text-2xl font-semibold leading-tight text-choc">{detail.name}</h2>
              <p className="text-sm text-text-mid">{detail.email}</p>
              {detail.phone ? <p className="text-sm text-text-mid">{detail.phone}</p> : null}
              <p className="mt-2 text-xs text-text-mid">
                {new Date(detail.createdAt).toLocaleString("en-GB", { timeZone: "Africa/Lagos" })}
              </p>
              <p className="mt-4 font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">Subject</p>
              <p className="text-sm text-ink">{detail.subject}</p>
              <p className="mt-4 font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">Message</p>
              <p className="mt-2 max-w-[90%] whitespace-pre-wrap rounded-2xl rounded-bl-md border border-sand/60 bg-bg px-4 py-3 text-sm leading-relaxed text-ink">{detail.message}</p>
            </div>

            <div className="mt-6 space-y-4">
              <p className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">Reply by email</p>
              <EmailRichTextEditor value={replyBody} onChange={setReplyBody} placeholder="Write your reply…" />
              <button
                type="button"
                disabled={sending}
                onClick={() => void sendReply()}
                className="inline-flex min-h-[40px] items-center rounded-full bg-choc px-5 font-sans text-sm font-medium text-ivory transition-colors hover:bg-nut disabled:opacity-50"
              >
                {sending ? "Sending…" : "Send reply"}
              </button>

              <p className="font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">Internal note</p>
              <textarea
                rows={3}
                value={replyNote}
                onChange={(e) => setReplyNote(e.target.value)}
                aria-label="Internal note"
                className="w-full rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
              />
              <button
                type="button"
                onClick={() => void saveNote()}
                className="inline-flex min-h-[40px] items-center rounded-full border border-sand bg-bg-card px-5 font-sans text-sm text-ink transition-colors hover:border-lightbr"
              >
                Save note
              </button>
            </div>

            <div className="mt-6 flex flex-wrap gap-2 border-t border-sand/50 pt-4">
              <button
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  setDetail(null);
                }}
                className="inline-flex min-h-[36px] items-center rounded-full px-3 font-sans text-xs text-choc hover:bg-sand/30"
              >
                Back to messages
              </button>
              <button
                type="button"
                onClick={() =>
                  void fetch(`/api/admin/messages/${detail.id}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ isRead: false }),
                  }).then(() => void openMessage(detail.id))
                }
                className="inline-flex min-h-[36px] items-center rounded-full px-3 font-sans text-xs text-text-mid hover:bg-sand/30"
              >
                Mark as unread
              </button>
              <button type="button" onClick={() => void deleteMessage()} className="inline-flex min-h-[36px] items-center rounded-full px-3 font-sans text-xs text-wine hover:bg-wine/10">
                Delete
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
