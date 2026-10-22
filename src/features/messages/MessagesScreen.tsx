"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { PlainBar } from "@/components/layout/TopBars";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { apiRequest } from "@/lib/api/client";
import { getUser, threadKey, threadsFor } from "@/lib/store/selectors";
import { mergeState, useAppState } from "@/lib/store/store";
import type { Account, ChatMessage, PublicUser } from "@/lib/types";

interface ConversationPage {
  conversations: { id: string; otherId: string; lastMessage: ChatMessage | null }[];
  users: Record<string, PublicUser>;
  nextCursor: string | null;
}

function mergeConversationPage(accountId: string, data: ConversationPage) {
  mergeState((current) => {
    const threads = { ...current.threads };
    for (const conversation of data.conversations) {
      if (!conversation.lastMessage) continue;
      const key = threadKey(accountId, conversation.otherId);
      const existing = threads[key] ?? [];
      const last = existing[existing.length - 1];
      if (!last || conversation.lastMessage.sentAt > last.sentAt) {
        threads[key] = [...existing, conversation.lastMessage];
      }
    }
    return {
      ...current,
      accounts: {
        ...current.accounts,
        ...Object.fromEntries(
          Object.entries(data.users).map(([id, user]) => [id, { ...user, email: "", phone: "" } as Account]),
        ),
      },
      threads,
    };
  });
}

export function MessagesScreen() {
  return (
    <RequireAuth
      header={<PlainBar title="Messages" />}
      title="Log in to see your messages"
      body="Chat with owners and borrowers before and after a handover."
    >
      {(account) => <Inbox account={account} />}
    </RequireAuth>
  );
}

function Inbox({ account }: { account: Account }) {
  const state = useAppState();
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");
  const threads = threadsFor(state, account.id);

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<ConversationPage>("/api/messages?limit=30", { cache: "no-store", signal: controller.signal })
      .then((data) => {
        mergeConversationPage(account.id, data);
        setNextCursor(data.nextCursor);
        setLoadError("");
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : "Messages could not be loaded.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [account.id]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadError("");
    try {
      const data = await apiRequest<ConversationPage>(
        `/api/messages?limit=30&cursor=${encodeURIComponent(nextCursor)}`,
        { cache: "no-store" },
      );
      mergeConversationPage(account.id, data);
      setNextCursor(data.nextCursor);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Older conversations could not be loaded.");
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="screen narrow fade">
      <PlainBar title="Messages" />
      {loading && !threads.length ? (
        <p className="tiny pad">Loading messages…</p>
      ) : threads.length ? (
        <>
          <ul className="stack" style={{ listStyle: "none", margin: 0 }}>
            {threads.map((thread) => {
              const user = getUser(state, thread.otherId);
              const name = user?.name ?? "BorrowHere member";
              return (
                <li key={thread.otherId}>
                  <Link href={`/messages/${thread.otherId}`} className="row-card">
                    <Avatar id={thread.otherId} name={name} size="m" />
                    <div className="meta" style={{ marginLeft: 2 }}>
                      <div className="title">{name}</div>
                      <div className="tiny preview">
                        {thread.lastFromMe ? "You: " : ""}
                        {thread.lastText}
                      </div>
                    </div>
                    <Icon name="chev" size={16} color="var(--olive)" />
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="pad mt16">
            {nextCursor ? (
              <button type="button" className="btn btn-ghost" disabled={loadingMore} onClick={() => void loadMore()}>
                {loadingMore ? "Loading older conversations…" : "Load older conversations"}
              </button>
            ) : null}
            {loadError ? <p className="tiny center mt8">{loadError}</p> : null}
          </div>
        </>
      ) : (
        <>
          <EmptyState
            icon="chat"
            title="No messages yet"
            body="Message someone before you request their item."
            action={{ label: "Find something nearby", href: "/search" }}
          />
          {loadError ? <p className="tiny center pad">{loadError}</p> : null}
        </>
      )}
    </div>
  );
}
