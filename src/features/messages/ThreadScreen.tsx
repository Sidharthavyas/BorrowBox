"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { TitleBar } from "@/components/layout/TopBars";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { apiRequest } from "@/lib/api/client";
import { firstName, timeOfDay } from "@/lib/format";
import { sendMessage } from "@/lib/store/actions";
import { mergeState, useAppState } from "@/lib/store/store";
import { getUser, threadKey } from "@/lib/store/selectors";
import { toast } from "@/lib/toast";
import type { Account, ChatMessage, PublicUser } from "@/lib/types";

const MAX = 500;

export function ThreadScreen({ id }: { id: string }) {
  return (
    <RequireAuth
      header={<TitleBar title="Messages" fallback="/messages" />}
      title="Log in to send messages"
      body="Keep chats inside BorrowHere so we can help if something goes wrong."
    >
      {(account) => <Thread id={id} account={account} />}
    </RequireAuth>
  );
}

function Thread({ id, account }: { id: string; account: Account }) {
  const router = useRouter();
  const state = useAppState();
  const other = getUser(state, id);
  const messages = state.threads[threadKey(account.id, id)] ?? [];
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [loadError, setLoadError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (id === account.id) router.replace("/messages");
  }, [id, account.id, router]);

  useEffect(() => {
    if (id === account.id) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");
    void apiRequest<{ messages: ChatMessage[]; other: PublicUser; nextBefore: string | null }>(`/api/messages/${id}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((data) => {
        const key = threadKey(account.id, id);
        setNextBefore(data.nextBefore);
        mergeState((current) => ({
          ...current,
          accounts: { ...current.accounts, [id]: { ...data.other, email: "", phone: "" } },
          threads: { ...current.threads, [key]: data.messages },
        }));
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setLoadError(error instanceof Error ? error.message : "Conversation could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [account.id, id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  if (!other && !loading) {
    return (
      <div className="screen narrow">
        <TitleBar title="Messages" fallback="/messages" />
        <EmptyState
          headingLevel={1}
          icon="chat"
          title={loadError ? "Conversation unavailable" : "Conversation not found"}
          body={loadError || "This member isn't available any more."}
          action={{ label: "Back to messages", href: "/messages" }}
        />
      </div>
    );
  }

  const loadOlder = async () => {
    if (!nextBefore || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const data = await apiRequest<{ messages: ChatMessage[]; other: PublicUser; nextBefore: string | null }>(
        `/api/messages/${id}?before=${encodeURIComponent(nextBefore)}`,
        { cache: "no-store" },
      );
      const key = threadKey(account.id, id);
      setNextBefore(data.nextBefore);
      mergeState((current) => {
        const existing = current.threads[key] ?? [];
        const existingIds = new Set(existing.map((message) => message.id));
        return {
          ...current,
          accounts: { ...current.accounts, [id]: { ...data.other, email: "", phone: "" } },
          threads: {
            ...current.threads,
            [key]: [...data.messages.filter((message) => !existingIds.has(message.id)), ...existing],
          },
        };
      });
    } catch (error) {
      toast(error instanceof Error ? error.message : "Older messages could not be loaded.");
    } finally {
      setLoadingOlder(false);
    }
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending || !text.trim()) return;
    setSending(true);
    const result = await sendMessage(id, text);
    setSending(false);
    if (!result.ok) return toast(result.error);
    setText("");
  };

  return (
    <div className="screen narrow">
      <TitleBar title={other?.name ?? "Messages"} fallback="/messages" />
      <div
        className="bubbles"
        role="log"
        aria-live="polite"
        aria-label={`Conversation with ${other?.name ?? "member"}`}
      >
        <p className="tiny center" style={{ marginBottom: 4 }}>
          Keep the conversation here so BorrowHere can help if something goes wrong.
        </p>
        {nextBefore ? (
          <div className="center mt8">
            <button type="button" className="text-btn" disabled={loadingOlder} onClick={() => void loadOlder()}>
              {loadingOlder ? "Loading older messages…" : "Load older messages"}
            </button>
          </div>
        ) : null}
        {messages.length === 0 ? (
          <p className="tiny center mt16">
            {loading
              ? "Loading conversation…"
              : `Say hi to ${firstName(other?.name ?? "this member")} and ask about their item.`}
          </p>
        ) : null}
        {messages.map((m) => {
          const mine = m.senderId === account.id;
          return (
            <div key={m.id} className={`bub ${mine ? "me" : "them"}`}>
              <span className="visually-hidden">{mine ? "You: " : `${firstName(other?.name ?? "Member")}: `}</span>
              {m.text}
              <div className="t">{timeOfDay(m.sentAt)}</div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      <form className="composer" onSubmit={(event) => void onSubmit(event)}>
        <label htmlFor="msg-input" className="visually-hidden">
          Message {firstName(other?.name ?? "member")}
        </label>
        <input
          id="msg-input"
          className="input"
          placeholder={`Message ${firstName(other?.name ?? "member")}`}
          enterKeyHint="send"
          autoComplete="off"
          maxLength={MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="send" aria-label="Send" disabled={!text.trim() || sending || loading}>
          <Icon name="arrow" size={20} />
        </button>
      </form>
    </div>
  );
}
