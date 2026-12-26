"use client";

import { usePractice } from "../layout/practice";

import { useSearchParams } from "next/navigation";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bot, Search, Send, Check, X, Sparkles, ArrowLeft, LoaderCircle } from "lucide-react";
import { apiFetch } from "@/app/lib/api-client";
import { useApiData } from "@/app/hooks/use-api-data";
import { useTerms } from "@/app/hooks/use-terms";
import { refreshBadges } from "@/app/hooks/use-sidebar-badges";
import { Skeleton, SkeletonRows, ErrorState } from "@/app/components/ui/async-state";
import type { ChatListItem, Message } from "@/app/types/messaging";
import type { CreateMessageInput } from "@/app/types/api";

type ChatTab = "Tutte" | "Non lette" | "AI Attiva";

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Operazione non riuscita. Riprova.";
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function MessagingPage() {
  const practice = usePractice();
  const params = useSearchParams();
  const chatsHook = useApiData<ChatListItem[]>("/api/conversations");
  const chats = chatsHook.data ?? [];
  const { mutate: mutateChats } = chatsHook;
  const terms = useTerms();

  const [tab, setTab] = useState<ChatTab>(params.get("filtro") === "non-letti" ? "Non lette" : "Tutte");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(params.get("id"));
  const [mobileChatOpen, setMobileChatOpen] = useState(params.has("id"));
  const [draftOpen, setDraftOpen] = useState(false);
  const [draftText, setDraftText] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const messagesHook = useApiData<Message[]>(
    selectedId ? `/api/conversations/${encodeURIComponent(selectedId)}/messages` : null
  );
  const messages = messagesHook.data ?? [];
  const { mutate: mutateMessages } = messagesHook;

  const selectedChat = chats.find(c => c.id === selectedId) ?? null;
  const pendingDraft = messages.find(m => m.from === "ai-draft") ?? null;

  const query = search.trim().toLowerCase();
  const filteredChats = chats.filter(c => {
    const byTab = tab === "Non lette" ? c.unread > 0 : tab === "AI Attiva" ? c.ai : true;
    const bySearch = !query || c.name.toLowerCase().includes(query);
    return byTab && bySearch;
  });

  const firstUnread = filteredChats.find(c => c.unread > 0);

  function selectChat(chat: ChatListItem) {
    if (chat.id !== selectedId) {
      setReplyText("");
      setDraftOpen(false);
      setDraftText(null);
    }
    setSelectedId(chat.id);
    setActionError(null);
    setMobileChatOpen(true);
  }

  // Stessa lettura sia dalla lista che da un link diretto della dashboard.
  const reading = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedChat?.unread || reading.current === selectedChat.id) return;
    const id = selectedChat.id;
    reading.current = id;
    apiFetch<null>(`/api/conversations/${encodeURIComponent(id)}/read`, { method: "POST" })
      .then(() => mutateChats(list => (list ?? []).map(c => c.id === id ? { ...c, unread: 0 } : c)))
      .catch(() => { reading.current = null; })
      .finally(refreshBadges);
  }, [selectedChat, mutateChats]);

  async function sendMessage(text: string, draftId?: string) {
    if (!selectedId) return;
    const body: CreateMessageInput = { from: "user", text };
    setSending(true);
    setActionError(null);
    try {
      const created = await apiFetch<Message>(`/api/conversations/${encodeURIComponent(selectedId)}/messages`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      mutateMessages(list => [...(list ?? []).filter(m => m.id !== draftId), created]);
      mutateChats(list =>
        (list ?? []).map(c => (c.id === selectedId ? { ...c, snippet: created.text, time: created.time } : c))
      );
      refreshBadges();
      setDraftText(null);
      if (!draftId) setReplyText("");
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  function approveDraft() {
    if (!pendingDraft) return;
    const text = (draftText ?? pendingDraft.text).trim();
    if (!text) return;
    void sendMessage(text, pendingDraft.id);
  }

  // Nessun endpoint per scartare la bozza: rimossa solo dalla vista corrente
  function discardDraft() {
    if (!pendingDraft) return;
    mutateMessages(list => (list ?? []).filter(m => m.id !== pendingDraft.id));
    setDraftText(null);
  }

  function handleReplySubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const text = replyText.trim();
    if (!text || sending) return;
    void sendMessage(text);
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)] gap-4 h-[calc(100dvh-216px)] lg:h-[calc(100dvh-165px)] min-h-[420px]">
      {/* Chat list */}
      <div className={`bg-surface rounded-2xl overflow-hidden flex flex-col border border-line ${
        mobileChatOpen ? "hidden md:flex" : "flex"
      }`}>
        <div className="px-4 py-4 border-b border-line">
          <h2 className="text-sm font-semibold text-ink">Conversazioni</h2>

          <div className="mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-sm bg-surface-muted border border-line focus-within:border-accent transition-colors">
            <Search size={13} className="text-ink-muted flex-shrink-0" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="Cerca conversazioni"
              className="min-w-0 bg-transparent outline-none flex-1 text-xs text-ink placeholder-ink-muted"
              placeholder={`Cerca ${terms.clientSingular.toLowerCase()}…`}
            />
          </div>
        </div>

        <div className="flex gap-1.5 px-4 pt-3 pb-2">
          {(["Tutte", "Non lette", "AI Attiva"] as const).map(t => (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() => {setTab(t); if (t === "Non lette") practice(1); if (t === "Tutte") practice(2);}}
              className={`flex-1 px-1 min-h-10 rounded-xl text-xs font-semibold transition-colors
                ${tab === t
                  ? "bg-accent text-accent-ink"
                  : "bg-surface-muted text-ink-muted border border-line hover:bg-line"
                }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-line">
          {chatsHook.loading ? (
            <div className="p-4">
              <SkeletonRows rows={5} className="h-14" />
            </div>
          ) : chatsHook.error ? (
            <div className="p-4">
              <ErrorState message="Impossibile caricare le chat." onRetry={chatsHook.reload} />
            </div>
          ) : filteredChats.length === 0 ? (
            <p className="px-4 py-6 text-xs text-center text-ink-muted">{tab === "Non lette" && !query ? "Nessun messaggio da leggere." : "Nessuna conversazione trovata."}
              {(tab !== "Tutte" || query) && <button className="block mx-auto mt-3 underline font-semibold py-2" onClick={() => {setTab("Tutte");setSearch("");practice(2);}}>Mostra tutte</button>}</p>
          ) : (
            filteredChats.map(chat => {
              const active = chat.id === selectedId;
              return (
                <button
                  key={chat.id}
                  onClick={() => selectChat(chat)}
                  className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors
                    ${active ? "bg-surface-muted border-l-4 border-l-pink" : "hover:bg-surface-muted"}`}
                >
                  <div
                    className="w-9 h-9 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-bold text-white [background-color:var(--avatar-color)]"
                    style={{ ["--avatar-color" as string]: chat.color }}
                  >
                    {chat.initials}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="text-sm font-semibold text-ink truncate">{chat.name}</span>
                      {chat.ai && (
                        <span className="flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-pink text-white flex-shrink-0">
                          <Bot size={8} /> AI
                        </span>
                      )}
                    </div>
                    <p className="text-xs truncate text-ink-muted">{chat.snippet}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                    <span className="text-[11px] text-ink-muted">{chat.time}</span>
                    {chat.unread > 0 && (
                      <span className="w-5 h-5 rounded-full text-accent-ink text-[10px] font-bold flex items-center justify-center bg-accent">
                        {chat.unread}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Conversation */}
      <div className={`bg-surface rounded-2xl overflow-hidden flex flex-col border border-line ${
        !mobileChatOpen ? "hidden md:flex" : "flex"
      }`}>
        {selectedChat ? (
          <>
            <div className="flex items-center gap-2.5 sm:gap-3 px-3 sm:px-5 py-3 sm:py-4 border-b border-line">
              {/* Back button on mobile */}
              <button
                onClick={() => setMobileChatOpen(false)}
                className="md:hidden p-1.5 rounded-lg text-ink-muted hover:bg-surface-muted mr-1"
                aria-label="Torna alle chat"
              >
                <ArrowLeft size={16} />
              </button>

              <div
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-bold text-white [background-color:var(--avatar-color)]"
                style={{ ["--avatar-color" as string]: selectedChat.color }}
              >
                {selectedChat.initials}
              </div>
              <div className="flex-1 min-w-0">
                <p data-finder="record" className="text-sm font-semibold text-ink truncate">{selectedChat.name}</p>
                <p className="text-xs text-ink-muted">WhatsApp</p>
              </div>
              {selectedChat.ai && (
                <span className="flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold px-2 sm:px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="hidden sm:inline">Assistente</span> AI Attivo
                </span>
              )}
            </div>

            <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-3">
              {messagesHook.loading ? (
                <div className="space-y-3">
                  <Skeleton className="h-12 w-2/3" />
                  <Skeleton className="h-12 w-1/2 ml-auto" />
                  <Skeleton className="h-12 w-3/5" />
                </div>
              ) : messagesHook.error ? (
                <ErrorState message="Impossibile caricare i messaggi." onRetry={messagesHook.reload} />
              ) : (
                messages.filter(m => m.from !== "ai-draft").map(m => (
                  <div key={m.id} className={`flex ${m.from === "user" ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[90%] md:max-w-[75%] [overflow-wrap:anywhere] rounded-2xl px-3.5 py-2 text-sm
                        ${m.from === "user" ? "bg-accent text-accent-ink" : "bg-surface-muted text-ink"}`}
                    >
                      <p data-finder={"msg-" + m.id}>{m.text}</p>
                      <p className={`text-[10px] mt-1 ${m.from === "user" ? "text-accent-ink/75" : "text-ink-muted"}`}>
                        {m.time}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {actionError && (
              <div className="mx-5 mb-2">
                <ErrorState message={actionError} />
              </div>
            )}

            {/* AI draft preview — waits for user approval before sending */}
            {pendingDraft && (
              <div className="mx-2 sm:mx-5 mb-2 rounded-2xl border border-line bg-surface-muted p-2 sm:p-3 flex-shrink-0">
                <button aria-expanded={draftOpen} className="flex w-full items-center gap-2 min-h-10 px-2 font-semibold text-xs md:hidden" onClick={() => setDraftOpen(!draftOpen)}>
                  <Sparkles size={16} className="text-pink"/> Bozza AI
                  <span className="ml-auto underline underline-offset-2">{draftOpen ? "Riduci" : "Rivedi"}</span>
                </button>
                <div className={draftOpen ? "block" : "hidden md:block"}>
                <p className="mb-2 text-xs font-semibold text-ink-muted"><span className="max-md:hidden">Bozza AI · </span>Controlla il testo prima di inviare</p>
                <textarea
                  aria-label="Bozza AI modificabile"
                  value={draftText ?? pendingDraft.text}
                  onChange={e => setDraftText(e.target.value)}
                  rows={3}
                  className="w-full rounded-xl border border-line-strong bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent resize-none"
                />
                <div className="flex flex-wrap items-center justify-end gap-2 mt-2">
                  <button
                    onClick={discardDraft}
                    disabled={sending}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-ink-muted bg-surface border border-line hover:bg-surface-muted transition-colors disabled:opacity-60"
                  >
                    <X size={13} /> Scarta
                  </button>
                  <button
                    onClick={approveDraft}
                    disabled={sending || !(draftText ?? pendingDraft.text).trim()}
                    className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-accent-ink bg-accent hover:bg-accent-hover transition-colors disabled:opacity-60"
                  >
                    {sending ? <LoaderCircle size={13} className="animate-spin" /> : <Check size={13} />} Approva e invia
                  </button>
                </div>
                </div>
              </div>
            )}

            {/* Manual reply */}
            <form onSubmit={handleReplySubmit} className={`${pendingDraft && draftOpen ? "hidden md:flex" : "flex"} items-center gap-2 px-2 sm:px-5 py-3 border-t border-line flex-shrink-0`}>
              <input
                type="text"
                value={replyText}
                onChange={e => setReplyText(e.target.value)}
                placeholder="Scrivi un messaggio…"
                aria-label="Scrivi un messaggio"
                className="flex-1 min-w-0 rounded-xl px-3.5 py-2 text-sm text-ink bg-surface-muted border border-line outline-none focus:border-accent transition-colors"
              />
              <button
                type="submit"
                disabled={sending || !replyText.trim()}
                aria-label="Invia"
                className="p-2.5 rounded-xl text-accent-ink bg-accent hover:bg-accent-hover transition-colors flex-shrink-0 disabled:opacity-50"
              >
                {sending ? <LoaderCircle size={15} className="animate-spin" /> : <Send size={15} />}
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col gap-3 items-center justify-center text-sm text-ink-muted text-center p-5">
            <h2 className="text-lg font-bold text-ink">{firstUnread ? "Da leggere" : "Conversazioni"}</h2>
            {firstUnread ? <button className="rounded-xl bg-accent px-4 py-3 text-white" onClick={() => selectChat(firstUnread)}>
              Apri la chat con {firstUnread.name}
            </button> : <p>Seleziona una conversazione per vedere i messaggi.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
