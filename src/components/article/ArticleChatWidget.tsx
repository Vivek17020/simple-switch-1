import { useState, useRef, useEffect } from "react";
import { Sparkles, X, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
// AdSense-safe floating chat widget for article pages.

interface Msg {
  role: "user" | "assistant";
  text: string;
}

interface Props {
  articleTitle: string;
  articleContent: string;
}

function stripHtml(html: string): string {
  if (typeof window === "undefined") return html;
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  return (tmp.textContent || tmp.innerText || "").replace(/\s+/g, " ").trim();
}

export default function ArticleChatWidget({ articleTitle, articleContent }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const send = async () => {
    const q = input.trim();
    if (!q || loading) return;
    const next = [...messages, { role: "user" as const, text: q }].slice(-8);
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      const plain = stripHtml(articleContent).slice(0, 3000);
      const { data, error } = await supabase.functions.invoke("ai-proxy", {
        body: {
          task: "article-chat",
          content: plain,
          title: articleTitle,
          question: q,
          history: next.slice(0, -1).slice(-6),
        },
      });
      if (error) throw error;
      const answer = (data?.answer || data?.summary || "Sorry, I couldn't generate a response.").toString();
      setMessages((m) => [...m, { role: "assistant" as const, text: answer }].slice(-8));
    } catch (e) {
      setMessages((m) => [
        ...m,
        { role: "assistant" as const, text: "Sorry, something went wrong. Please try again." },
      ].slice(-8));
    } finally {
      setLoading(false);
    }
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div
      className="ai-chat-widget"
      style={{ position: "fixed", zIndex: 9999, right: "1.5rem", bottom: "6rem" }}
    >
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          aria-label="Ask AI about this article"
          className="group relative inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-primary to-accent px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-lg hover:shadow-xl transition-shadow"
        >
          <span className="absolute inset-0 rounded-full bg-primary/40 animate-ping opacity-40 -z-10" />
          <Sparkles className="h-4 w-4" />
          Ask AI
        </button>
      )}

      {isOpen && (
        <div
          className="bg-background border rounded-2xl shadow-2xl flex flex-col overflow-hidden fixed md:static inset-x-2 bottom-2 md:inset-auto md:w-[380px]"
          style={{ maxHeight: "60vh" }}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-2 px-4 py-3 border-b bg-muted/40">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-medium text-primary">
                <Sparkles className="h-3.5 w-3.5" /> Ask about this article
              </div>
              <p className="text-xs text-muted-foreground truncate mt-0.5">{articleTitle}</p>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              aria-label="Close chat"
              className="text-muted-foreground hover:text-foreground p-1 rounded"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2 min-h-[160px]">
            {messages.length === 0 && !loading && (
              <p className="text-xs text-muted-foreground text-center py-6">
                Ask anything about this article — I'll answer based on its content.
              </p>
            )}
            {messages.map((m, i) => (
              <div
                key={i}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap break-words ${
                    m.role === "user"
                      ? "bg-primary text-primary-foreground rounded-br-sm"
                      : "bg-muted text-foreground rounded-bl-sm"
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-muted rounded-2xl rounded-bl-sm px-3 py-2.5 flex gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-foreground/50 animate-bounce" style={{ animationDelay: "0ms" }} />
                  <span className="h-1.5 w-1.5 rounded-full bg-foreground/50 animate-bounce" style={{ animationDelay: "150ms" }} />
                  <span className="h-1.5 w-1.5 rounded-full bg-foreground/50 animate-bounce" style={{ animationDelay: "300ms" }} />
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <div className="p-2 border-t bg-background">
            <div className="flex gap-2">
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKey}
                placeholder="Ask a question..."
                disabled={loading}
                className="h-9 text-sm"
              />
              <Button
                size="sm"
                onClick={send}
                disabled={loading || !input.trim()}
                aria-label="Send"
                className="h-9 px-3"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground text-center mt-1.5">
              Powered by AI · Responses may be inaccurate
            </p>
          </div>
        </div>
      )}
    </div>
  );
}