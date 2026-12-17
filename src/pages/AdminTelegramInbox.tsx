import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { Loader2, RefreshCw, Send, Trash2 } from "lucide-react";

interface TelegramPost {
  id: string;
  chat_title: string | null;
  chat_username: string | null;
  message_id: number;
  text: string | null;
  media_type: string | null;
  posted_at: string | null;
  status: string;
  article_id: string | null;
  created_at: string;
}

interface CategoryRow {
  id: string;
  name: string;
  slug: string;
}

const UPSC_PARENT_SLUG = "upscbriefs";

export default function AdminTelegramInbox() {
  const { toast } = useToast();
  const [posts, setPosts] = useState<TelegramPost[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"new" | "converted" | "ignored">("new");
  const [selected, setSelected] = useState<string[]>([]);
  const [categoryId, setCategoryId] = useState<string>("");
  const [scheduledAt, setScheduledAt] = useState<string>("");
  const [generating, setGenerating] = useState(false);

  const loadPosts = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("telegram_channel_posts")
      .select("id, chat_title, chat_username, message_id, text, media_type, posted_at, status, article_id, created_at")
      .eq("status", statusFilter)
      .order("posted_at", { ascending: false, nullsFirst: false })
      .limit(100);
    if (error) {
      toast({ title: "Could not load posts", description: error.message, variant: "destructive" });
    } else {
      setPosts((data ?? []) as TelegramPost[]);
    }
    setSelected([]);
    setLoading(false);
  };

  useEffect(() => {
    loadPosts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  useEffect(() => {
    (async () => {
      const { data: parent } = await supabase
        .from("categories")
        .select("id")
        .eq("slug", UPSC_PARENT_SLUG)
        .maybeSingle();
      if (!parent) return;
      const { data } = await supabase
        .from("categories")
        .select("id, name, slug")
        .or(`id.eq.${parent.id},parent_id.eq.${parent.id}`)
        .order("name");
      setCategories((data ?? []) as CategoryRow[]);
      if (data?.length) setCategoryId(parent.id);
    })();
  }, []);

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const selectedPosts = useMemo(
    () => posts.filter((p) => selected.includes(p.id)),
    [posts, selected],
  );

  const handleGenerate = async () => {
    if (!selected.length || !categoryId) return;
    setGenerating(true);
    try {
      const payload = {
        post_ids: selected,
        category_id: categoryId,
        scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : null,
      };

      // The telegram-to-upsc function may be hosted on a second Supabase
      // project (VITE_TELEGRAM_FUNCTIONS_URL, e.g. https://xyz.supabase.co).
      // When set, call it directly with the current session token.
      const externalBase = (import.meta.env.VITE_TELEGRAM_FUNCTIONS_URL as string | undefined)
        ?.replace(/\/+$/, "");

      let data: unknown;
      if (externalBase) {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (!token) throw new Error("You are not signed in.");
        const res = await fetch(`${externalBase}/functions/v1/telegram-to-upsc`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
        data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            (data as { error?: string })?.error ?? `Request failed (${res.status})`,
          );
        }
      } else {
        const { data: invokeData, error } = await supabase.functions.invoke(
          "telegram-to-upsc",
          { body: payload },
        );
        if (error) throw error;
        data = invokeData;
      }

      if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
      const article = (data as { article?: { title: string; status: string } })?.article;
      toast({
        title: article?.status === "scheduled" ? "Draft scheduled" : "Draft created",
        description: article?.title ?? "Open Articles to review it.",
      });
      setScheduledAt("");
      await loadPosts();
    } catch (e) {
      toast({
        title: "Could not create the article",
        description: e instanceof Error ? e.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setGenerating(false);
    }
  };

  const markIgnored = async () => {
    if (!selected.length) return;
    const { error } = await supabase
      .from("telegram_channel_posts")
      .update({ status: "ignored" })
      .in("id", selected);
    if (error) {
      toast({ title: "Could not update", description: error.message, variant: "destructive" });
      return;
    }
    await loadPosts();
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Telegram Inbox</h1>
          <p className="text-sm text-muted-foreground">
            Posts captured from your Telegram channel. Select the ones you want and turn them into a
            UPSC Briefs article draft.
          </p>
        </div>
        <Button variant="outline" onClick={loadPosts} disabled={loading}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>

      <Tabs value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
        <TabsList>
          <TabsTrigger value="new">New</TabsTrigger>
          <TabsTrigger value="converted">Converted</TabsTrigger>
          <TabsTrigger value="ignored">Ignored</TabsTrigger>
        </TabsList>
      </Tabs>

      {statusFilter === "new" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Create UPSC Briefs article</CardTitle>
            <CardDescription>
              {selected.length
                ? `${selected.length} post(s) selected`
                : "Select one or more posts below"}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-end gap-3">
            <div className="min-w-[220px] space-y-1">
              <label className="text-sm font-medium">Category</label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-[220px] space-y-1">
              <label className="text-sm font-medium">Publish time (optional)</label>
              <Input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
              />
            </div>
            <Button onClick={handleGenerate} disabled={generating || !selected.length || !categoryId}>
              {generating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4" />
              )}
              {scheduledAt ? "Generate & schedule" : "Generate draft"}
            </Button>
            <Button variant="outline" onClick={markIgnored} disabled={!selected.length}>
              <Trash2 className="mr-2 h-4 w-4" /> Ignore selected
            </Button>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading posts…
        </div>
      ) : posts.length === 0 ? (
        <Card>
          <CardContent className="space-y-2 py-10 text-center text-muted-foreground">
            <p>No posts here yet.</p>
            {statusFilter === "new" && (
              <p className="text-sm">
                Add <span className="font-medium">@UpscBriefsbot</span> as an admin of your Telegram
                channel. Every new post after that will appear here automatically.
              </p>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <Card key={post.id} className={selected.includes(post.id) ? "border-primary" : ""}>
              <CardContent className="flex gap-3 py-4">
                {statusFilter === "new" && (
                  <Checkbox
                    checked={selected.includes(post.id)}
                    onCheckedChange={() => toggle(post.id)}
                    className="mt-1"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">
                      {post.chat_title ?? "Telegram channel"}
                    </span>
                    <span>
                      {post.posted_at ? new Date(post.posted_at).toLocaleString() : "unknown time"}
                    </span>
                    {post.media_type && <Badge variant="secondary">{post.media_type}</Badge>}
                    <Badge variant="outline">{post.status}</Badge>
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm">
                    {post.text ?? "(no text in this post)"}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {selectedPosts.length > 0 && statusFilter === "new" && (
        <p className="text-xs text-muted-foreground">
          The article is created as a draft (or scheduled) and is never published automatically.
        </p>
      )}
    </div>
  );
}
