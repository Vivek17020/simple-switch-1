import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Bot, Send, Loader2, User as UserIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import MathMarkdown from "./MathMarkdown";

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: string[];
}

interface Props {
  examName: string;
  chapterId?: string;
  chapterTitle?: string;
  seedPrompt?: string;
  onQuotaExceeded: () => void;
}

const PROMPT_PILLS = [
  "Explain in simple terms",
  "Show step-by-step proof",
  "Give a practice problem",
];

export function TutorTab({ examName, chapterId, chapterTitle, seedPrompt, onQuotaExceeded }: Props) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (seedPrompt) setInput(seedPrompt);
  }, [seedPrompt]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    if (!user) {
      toast({ title: "Sign in to use the AI Tutor", description: "Create a free account to get 5 AI solves a day." });
      return;
    }

    setMessages((m) => [...m, { role: "user", content: question }]);
    setInput("");
    setBusy(true);

    try {
      const remoteUrl = import.meta.env.VITE_AI_TUTOR_FN_URL as string | undefined;
      const payload = { question, chapterId, examName, chapterTitle };
      let data: { answer?: string; sources?: string[]; error?: string; code?: string } | null = null;

      if (remoteUrl) {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        const res = await fetch(remoteUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(payload),
        });
        data = await res.json().catch(() => null);
        if (!res.ok && !data?.error) throw new Error(`AI Tutor request failed (${res.status})`);
      } else {
        const { data: invoked, error } = await supabase.functions.invoke("ai-tutor-chat", {
          body: payload,
        });
        if (error) throw error;
        data = invoked;
      }

      if (data?.error) {
        if (data.code === "quota_exceeded") {
          setMessages((m) => m.slice(0, -1));
          onQuotaExceeded();
          return;
        }
        throw new Error(data.error);
      }

      setMessages((m) => [...m, { role: "assistant", content: data.answer, sources: data.sources ?? [] }]);
      qc.invalidateQueries({ queryKey: ["aihub", "quota"] });
    } catch (e) {
      toast({
        title: "AI Tutor unavailable",
        description: e instanceof Error ? e.message : "Please try again in a moment.",
        variant: "destructive",
      });
      setMessages((m) => m.slice(0, -1));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex h-[calc(100vh-13rem)] min-h-[520px] flex-col overflow-hidden rounded-2xl border border-aihub-line bg-aihub-surface shadow-sm">
      <div className="flex items-center gap-3 border-b border-aihub-line bg-gradient-aihub px-5 py-3.5 text-white">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15 backdrop-blur">
          <Bot className="h-5 w-5 text-aihub-accent" />
        </span>
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            AI Tutor — {examName}
            {chapterTitle && (
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs font-medium">{chapterTitle}</span>
            )}
          </h1>
          <p className="text-xs text-white/70">Answers grounded in your exam notes and uploaded PDFs.</p>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto bg-aihub-bg p-5">
        {messages.length === 0 && (
          <div className="grid h-full place-items-center text-center">
            <div className="max-w-md">
              <span className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-aihub-brand-soft">
                <Bot className="h-7 w-7 text-aihub-brand-strong" />
              </span>
              <p className="font-semibold text-aihub-ink">Ask any doubt from {chapterTitle ?? examName}</p>
              <p className="mt-1 text-sm text-aihub-muted">You get 5 free AI solves every day.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {PROMPT_PILLS.map((p) => (
                  <button
                    key={p}
                    onClick={() => send(`${p}${chapterTitle ? ` — ${chapterTitle}` : ""}`)}
                    className="rounded-full border border-aihub-line bg-aihub-surface px-3.5 py-2 text-xs font-medium text-aihub-ink transition-colors hover:border-aihub-brand hover:bg-aihub-brand-soft hover:text-aihub-brand-strong"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex gap-3"}>
            {m.role === "assistant" && (
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-aihub-brand-soft text-aihub-brand-strong">
                <Bot className="h-4 w-4" />
              </span>
            )}
            <div
              className={
                m.role === "user"
                  ? "max-w-[80%] rounded-2xl rounded-tr-sm bg-aihub-brand px-4 py-2.5 text-white shadow-sm"
                  : "max-w-[85%] rounded-2xl rounded-tl-sm border border-aihub-line bg-aihub-surface px-4 py-3 text-aihub-ink shadow-sm"
              }
            >
              {m.role === "user" ? (
                <p className="flex items-start gap-2 text-sm">
                  <UserIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-70" />
                  {m.content}
                </p>
              ) : (
                <>
                  <MathMarkdown className="prose-sm">{m.content}</MathMarkdown>
                  {m.sources && m.sources.length > 0 && (
                    <p className="mt-3 border-t border-aihub-line pt-2 text-xs text-aihub-muted">
                      Sourced from {m.sources.join(", ")}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        ))}

        {busy && (
          <div className="flex items-center gap-2 text-sm text-aihub-muted">
            <Loader2 className="h-4 w-4 animate-spin text-aihub-brand" /> Thinking through the steps…
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="sticky bottom-0 border-t border-aihub-line bg-aihub-surface p-4">
        {messages.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {PROMPT_PILLS.map((p) => (
              <button
                key={p}
                onClick={() => send(`${p}${chapterTitle ? ` — ${chapterTitle}` : ""}${input ? `: ${input}` : ""}`)}
                className="rounded-full border border-aihub-line px-3 py-1 text-xs text-aihub-muted transition-colors hover:border-aihub-brand hover:text-aihub-brand-strong"
              >
                {p}
              </button>
            ))}
          </div>
        )}
        <p className="mb-2 text-xs text-aihub-muted">
          Free AI solves reset every day — no card needed.
        </p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type your doubt, e.g. Why does a hollow sphere roll slower?"
            aria-label="Ask the AI tutor"
            className="border-aihub-line bg-aihub-bg text-aihub-ink"
          />
          <Button
            type="submit"
            disabled={busy || !input.trim()}
            size="icon"
            aria-label="Send"
            className="bg-aihub-brand text-white hover:bg-aihub-brand-strong"
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </section>
  );
}

export default TutorTab;

