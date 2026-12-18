"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CHAT_MESSAGE_MAX, type ChatMessageView } from "@/lib/chat-shared";
import { ClientDialog } from "./ClientDialog";

const STARTERS = [
  { label: "Change my fitting", text: "I would like to change my fitting. " },
  { label: "A question about the design", text: "I have a question about the design: " },
  { label: "My balance", text: "I have a question about my balance: " },
];

function when(iso: string): string {
  const at = new Date(iso);
  const day = (d: Date) => d.toLocaleDateString("en-GB", { timeZone: "Africa/Lagos" });
  const time = at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
  if (day(at) === day(new Date())) return `today, ${time}`;
  return `${at.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" })}, ${time}`;
}

/**
 * "Message the studio" on a commission. It is the same conversation as the chat bubble, not a
 * second inbox: the studio sees it in Live chat, marked with this commission.
 */
export function MessageStudio({ pieceName, path }: { pieceName: string; path: string }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessageView[] | null>(null);
  const [hasThread, setHasThread] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const thread = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/chat", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { messages: ChatMessageView[] };
        setMessages(data.messages);
        setHasThread(true);
      } else if (res.status === 404) {
        setMessages([]);
        setHasThread(false);
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setMessages((m) => m ?? []);
        setError(data.error ?? "We could not load your messages. Please try again.");
      }
    } catch {
      setMessages((m) => m ?? []);
      setError("We could not load your messages. Please check your connection.");
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void load();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 15_000);
    return () => clearInterval(t);
  }, [open, load]);

  const count = messages?.length ?? 0;
  useEffect(() => {
    thread.current?.scrollTo({ top: thread.current.scrollHeight });
  }, [count, open]);

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError("");
    const post = (url: string, payload: object) =>
      fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    try {
      let res = hasThread ? await post("/api/chat/messages", { body, path }) : null;
      // No conversation yet, or out of hours: this route takes the message either way.
      if (!res || res.status === 404 || res.status === 409) res = await post("/api/chat", { message: body, path });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Your message was not sent. Please try again.");
        return;
      }
      setText("");
      await load();
      input.current?.focus();
    } catch {
      setError("Your message was not sent. Please check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <button type="button" className="calm-account-btn-ghost" onClick={() => setOpen(true)}>
        Message the studio
      </button>
      <ClientDialog
        open={open}
        onOpenChange={setOpen}
        title="Message the studio"
        sub={`About ${pieceName}`}
        footer={
          <>
            <p className="mr-auto text-[13px] text-text-mid">Replies appear here.</p>
            <button type="button" className="calm-cd-btn-ghost" onClick={() => setOpen(false)}>
              Close
            </button>
            <button type="button" className="calm-cd-btn" disabled={sending || !text.trim()} onClick={() => void send()}>
              {sending ? "Sending" : "Send"}
            </button>
          </>
        }
      >
        <div className="calm-cd-thread" ref={thread} role="log" aria-label="Your messages" tabIndex={0}>
          {messages === null ? (
            <p className="m-auto text-[14px] text-text-mid">Loading your messages</p>
          ) : messages.length === 0 ? (
            <p className="m-auto max-w-[280px] text-center text-[14px] text-text-mid">
              No messages yet. Ask us anything about your piece.
            </p>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className="calm-cd-bubble"
                data-from={m.author === "VISITOR" ? "her" : m.author === "SYSTEM" ? "system" : "studio"}
              >
                {m.body}
                {m.attachments.map((a) => (
                  <a
                    key={a.id}
                    href={`/api/chat/attachments/${a.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 block underline underline-offset-2"
                  >
                    {a.name}
                  </a>
                ))}
                {m.author !== "SYSTEM" ? (
                  <small>
                    {m.author === "VISITOR" ? "You" : (m.staffName ?? "Studio")} · {when(m.createdAt)}
                  </small>
                ) : null}
              </div>
            ))
          )}
        </div>
        <div className="mt-3.5 flex flex-wrap gap-2">
          {STARTERS.map((s) => (
            <button
              key={s.label}
              type="button"
              className="calm-cd-chip"
              onClick={() => {
                setText((t) => (t.trim() ? t : s.text));
                input.current?.focus();
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
        <label className="calm-cd-field mt-3.5">
          <span>Your message</span>
          <textarea
            ref={input}
            className="calm-cd-input"
            rows={3}
            maxLength={CHAT_MESSAGE_MAX}
            placeholder="Write to the studio"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <p className="calm-cd-error empty:hidden" role="alert">
          {error}
        </p>
      </ClientDialog>
    </>
  );
}
