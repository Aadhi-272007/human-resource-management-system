import { db } from "@/lib/db";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import ReactMarkdown from "react-markdown";
import { Loader2, MessageSquarePlus, Send, Sparkles, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import PageHeader from "@/components/aasu/PageHeader";
import EmptyState from "@/components/aasu/EmptyState";
import { asList } from "@/lib/format";
import { askAasu } from "@/lib/server-fns";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/ai-assistant")({
  ssr: false,
  head: () => ({ meta: [{ title: "AASU AI Assistant · AASU" }] }),
  component: AiAssistantPage,
});

const SUGGESTIONS = [
  "How many active employees are in each department?",
  "Show pending leave requests",
  "Summarize attendance for this month",
  "Which position has the most candidates?",
  "Create an onboarding checklist for a new engineer",
  "Explain employee retention",
];

function AiAssistantPage() {
  const ask = askAasu;
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const bottomRef = useRef(null);

  const loadConversations = useCallback(async () => {
    const result = await db.entities.AIConversation.list("-last_message_at", 100);
    setConversations(asList(result));
  }, []);

  const loadMessages = useCallback(async (conversationId) => {
    if (!conversationId) {
      setMessages([]);
      return;
    }
    const result = await db.entities.AIMessage.filter({ conversation: conversationId }, { sort: "created_date", limit: 200 });
    setMessages(asList(result));
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    loadMessages(activeId);
  }, [activeId, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const send = async (text) => {
    const content = (text ?? input).trim();
    if (!content || sending) return;
    setNotice("");
    setInput("");
    setSending(true);
    setMessages((prev) => [...prev, { id: `local-${Date.now()}`, role: "user", content }]);
    try {
      const result = await ask({ data: { conversation_id: activeId, message: content } });
      if (result?.unavailable) {
        setNotice("The AI provider is unavailable right now. Your question was saved — please try again shortly.");
      }
      if (result?.conversation_id && result.conversation_id !== activeId) {
        setActiveId(result.conversation_id);
      }
      await Promise.all([loadMessages(result?.conversation_id || activeId), loadConversations()]);
    } catch (error) {
      setNotice(`Could not reach the assistant: ${error?.message || "unknown error"}.`);
    } finally {
      setSending(false);
    }
  };

  const removeConversation = async (conversation) => {
    await db.entities.AIConversation.delete(conversation.id);
    if (activeId === conversation.id) setActiveId(null);
    await loadConversations();
  };

  const activeConversation = useMemo(() => conversations.find((row) => row.id === activeId), [conversations, activeId]);

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="More"
        title="AASU AI Assistant"
        description="Ask anything: general HR and business knowledge, or questions about your own workforce records."
        meta={<span>{conversations.length} conversations</span>}
        actions={
          <Button size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={() => { setActiveId(null); setMessages([]); setNotice(""); }}>
            <MessageSquarePlus className="h-3.5 w-3.5" /> New conversation
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <div className="rounded-xl border border-border bg-card">
          <p className="border-b border-border px-3 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            History
          </p>
          <div className="max-h-[520px] overflow-y-auto p-1.5">
            {conversations.length ? (
              <ul className="space-y-1">
                {conversations.map((conversation) => (
                  <li key={conversation.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setActiveId(conversation.id)}
                      className={cn(
                        "min-w-0 flex-1 rounded-md px-2 py-1.5 text-left text-[11.5px] transition-colors",
                        activeId === conversation.id ? "bg-primary text-primary-foreground" : "hover:bg-secondary",
                      )}
                    >
                      <span className="block truncate">{conversation.title || "Conversation"}</span>
                      <span className={cn("block text-[9.5px]", activeId === conversation.id ? "text-primary-foreground/70" : "text-muted-foreground")}>
                        {conversation.message_count || 0} messages
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeConversation(conversation)}
                      aria-label="Delete conversation"
                      className="rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-2 py-3 text-[11px] text-muted-foreground">No conversations yet.</p>
            )}
          </div>
        </div>

        <div className="flex min-h-[560px] flex-col rounded-xl border border-border bg-card">
          <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <div>
              <p className="text-[12px] font-semibold">{activeConversation?.title || "New conversation"}</p>
              <p className="text-[10px] text-muted-foreground">Answers use your records for company questions, and general knowledge otherwise.</p>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.length ? (
              messages.map((message) => (
                <div key={message.id} className={cn("flex", message.role === "user" ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[85%] rounded-xl px-3 py-2 text-[12.5px] leading-relaxed",
                      message.role === "user"
                        ? "bg-primary text-primary-foreground"
                        : "border border-border bg-background text-foreground",
                    )}
                  >
                    {message.role === "assistant" ? (
                      <div className="prose prose-sm max-w-none [&_li]:my-0.5 [&_ol]:my-1 [&_p]:my-1 [&_ul]:my-1">
                        <ReactMarkdown>{message.content}</ReactMarkdown>
                      </div>
                    ) : (
                      message.content
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="py-6">
                <EmptyState
                  icon={Sparkles}
                  title="Ask AASU AI anything"
                  description="Free-text questions are welcome — general knowledge, HR practice, or your own workforce data. Company answers come only from records in this workspace."
                />
                <div className="mx-auto mt-4 flex max-w-lg flex-wrap justify-center gap-1.5">
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => send(suggestion)}
                      className="rounded-full border border-border bg-card px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {sending && (
              <div className="flex items-center gap-2 text-[11.5px] text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> AASU AI is thinking…
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {notice && (
            <p className="mx-4 mb-2 rounded-lg bg-warning/10 px-3 py-2 text-[11.5px] font-medium text-warning" role="alert">
              {notice}
            </p>
          )}

          <form
            className="flex items-end gap-2 border-t border-border p-3"
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
          >
            <Textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  send();
                }
              }}
              rows={2}
              placeholder="Ask about retention, payroll, attendance, recruitment, or anything else…"
              className="min-h-[46px] resize-none text-[12.5px]"
            />
            <Button type="submit" size="icon" className="h-10 w-10 shrink-0" disabled={sending || !input.trim()} aria-label="Send message">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}