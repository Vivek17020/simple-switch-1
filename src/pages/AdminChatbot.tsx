import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Send, Trash2, MessageSquare, Bot, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { SeoProposalCard, type SeoProposal } from "@/components/admin/seo-proposal-card";

type Thread = { id: string; title: string; updated_at: string };
type Message = { id: string; role: string; content: string; created_at: string };

export default function AdminChatbot() {
  const { threadId } = useParams<{ threadId?: string }>();
  const navigate = useNavigate();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [quota, setQuota] = useState<{ used: number; cap: number; remaining: number } | null>(null);

  const loadQuota = async () => {
    try {
      const { data } = await supabase.functions.invoke("ai-article-seo-edit", { body: { action: "status" } });
      if (data?.stats) setQuota(data.stats);
    } catch {}
  };
  useEffect(() => { loadQuota(); }, []);

  // Load threads
  const loadThreads = async () => {
    const { data, error } = await supabase
      .from('admin_chat_threads')
      .select('id, title, updated_at')
      .order('updated_at', { ascending: false });
    if (error) {
      toast.error(error.message);
      return [];
    }
    setThreads((data as Thread[]) || []);
    return (data as Thread[]) || [];
  };

  // Bootstrap: load threads, pick or create active thread
  useEffect(() => {
    (async () => {
      const list = await loadThreads();
      if (threadId) return;
      if (list.length > 0) {
        navigate(`/admin/chatbot/${list[0].id}`, { replace: true });
      } else {
        const { data: userRes } = await supabase.auth.getUser();
        if (!userRes?.user) return;
        const { data, error } = await supabase
          .from('admin_chat_threads')
          .insert({ user_id: userRes.user.id, title: 'New chat' })
          .select('id')
          .single();
        if (error) {
          toast.error(error.message);
          return;
        }
        navigate(`/admin/chatbot/${data.id}`, { replace: true });
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load messages when thread changes
  useEffect(() => {
    if (!threadId) return;
    setLoadingMessages(true);
    supabase
      .from('admin_chat_messages')
      .select('id, role, content, created_at')
      .eq('thread_id', threadId)
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (error) toast.error(error.message);
        setMessages((data as Message[]) || []);
        setLoadingMessages(false);
        setTimeout(() => inputRef.current?.focus(), 50);
      });
  }, [threadId]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, sending]);

  const newThread = async () => {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes?.user) return;
    const { data, error } = await supabase
      .from('admin_chat_threads')
      .insert({ user_id: userRes.user.id, title: 'New chat' })
      .select('id')
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    await loadThreads();
    navigate(`/admin/chatbot/${data.id}`);
  };

  const deleteThread = async (id: string) => {
    const { error } = await supabase.from('admin_chat_threads').delete().eq('id', id);
    if (error) {
      toast.error(error.message);
      return;
    }
    const remaining = await loadThreads();
    if (id === threadId) {
      if (remaining.length > 0) navigate(`/admin/chatbot/${remaining[0].id}`);
      else navigate('/admin/chatbot');
    }
  };

  const send = async () => {
    const text = input.trim();
    if (!text || sending || !threadId) return;
    setInput("");
    setSending(true);
    const optimisticUser: Message = {
      id: `tmp-${Date.now()}`,
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    };
    setMessages((m) => [...m, optimisticUser]);
    try {
      const { data, error } = await supabase.functions.invoke('admin-chatbot', {
        body: { threadId, message: text },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const assistant: Message = {
        id: `tmp-a-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        created_at: new Date().toISOString(),
      };
      setMessages((m) => [...m, assistant]);
      loadThreads();
    } catch (e: any) {
      toast.error(e.message || 'Failed');
      setMessages((m) => m.filter((x) => x.id !== optimisticUser.id));
      setInput(text);
    } finally {
      setSending(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  return (
    <div className="flex h-[calc(100vh-3.5rem)]">
      {/* Threads sidebar */}
      <div className="w-72 border-r flex flex-col bg-card/30">
        <div className="p-3 border-b">
          <Button onClick={newThread} className="w-full gap-2" size="sm">
            <Plus className="h-4 w-4" /> New chat
          </Button>
        </div>
        <ScrollArea className="flex-1">
          <div className="p-2 space-y-1">
            {threads.map((t) => (
              <div
                key={t.id}
                className={`group flex items-center gap-2 rounded-md px-2 py-2 cursor-pointer hover:bg-accent ${t.id === threadId ? 'bg-accent' : ''}`}
                onClick={() => navigate(`/admin/chatbot/${t.id}`)}
              >
                <MessageSquare className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                <span className="text-sm truncate flex-1">{t.title}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm('Delete this conversation?')) deleteThread(t.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive"
                  aria-label="Delete"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {threads.length === 0 && (
              <p className="text-xs text-muted-foreground p-3">No conversations yet</p>
            )}
          </div>
        </ScrollArea>
      </div>

      {/* Chat panel */}
      <div className="flex-1 flex flex-col">
        <div className="border-b px-4 py-3 flex items-center gap-2">
          <Bot className="h-5 w-5 text-primary" />
          <div className="flex-1">
            <h2 className="font-semibold">Admin Assistant</h2>
            <p className="text-xs text-muted-foreground">Read access to articles, jobs &amp; GSC · can propose SEO edits</p>
          </div>
          {quota && (
            <Badge variant={quota.remaining > 0 ? "outline" : "secondary"} className="text-xs">
              AI edits today: {quota.used}/{quota.cap}
            </Badge>
          )}
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
          {loadingMessages ? (
            <div className="flex items-center justify-center text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /></div>
          ) : messages.length === 0 ? (
            <div className="max-w-2xl mx-auto pt-8 text-center text-muted-foreground">
              <Bot className="h-10 w-10 mx-auto mb-3 text-primary" />
              <p className="font-medium text-foreground mb-2">How can I help?</p>
              <p className="text-sm">Try asking:</p>
              <div className="grid gap-2 mt-3 text-sm">
                {[
                  "What should I write about next based on trending searches?",
                  "Which published articles need an update?",
                  "How many articles do we have in each category?",
                  "Show me low-CTR pages and suggest better titles",
                ].map((s) => (
                  <button
                    key={s}
                    onClick={() => setInput(s)}
                    className="text-left p-3 rounded-lg border hover:bg-accent transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 ${m.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
                  {m.role === 'assistant' ? (
                    <AssistantMessage content={m.content} onResolved={loadQuota} />
                  ) : (
                    <p className="whitespace-pre-wrap text-sm">{m.content}</p>
                  )}
                </div>
              </div>
            ))
          )}
          {sending && (
            <div className="flex justify-start">
              <div className="bg-muted rounded-2xl px-4 py-3 flex gap-1.5 items-center text-sm text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" /> Thinking…
              </div>
            </div>
          )}
        </div>

        <div className="border-t p-3">
          <div className="flex gap-2 max-w-4xl mx-auto">
            <Input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder="Ask anything about your site, articles, or SEO…"
              disabled={sending || !threadId}
            />
            <Button onClick={send} disabled={sending || !input.trim() || !threadId} size="icon">
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AssistantMessage({ content, onResolved }: { content: string; onResolved: () => void }) {
  const parts: Array<{ kind: "md"; text: string } | { kind: "proposal"; data: SeoProposal }> = [];
  const re = /```seo-proposal\s*\n([\s\S]*?)\n```/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content)) !== null) {
    if (m.index > last) parts.push({ kind: "md", text: content.slice(last, m.index) });
    try {
      parts.push({ kind: "proposal", data: JSON.parse(m[1]) });
    } catch {
      parts.push({ kind: "md", text: m[0] });
    }
    last = m.index + m[0].length;
  }
  if (last < content.length) parts.push({ kind: "md", text: content.slice(last) });
  if (parts.length === 0) parts.push({ kind: "md", text: content });

  return (
    <>
      {parts.map((p, i) =>
        p.kind === "md" ? (
          p.text.trim() ? (
            <div key={i} className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1.5 prose-headings:mt-3 prose-headings:mb-1">
              <ReactMarkdown>{p.text}</ReactMarkdown>
            </div>
          ) : null
        ) : (
          <SeoProposalCard key={i} proposal={p.data} onResolved={onResolved} />
        )
      )}
    </>
  );
}
