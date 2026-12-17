import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ExternalLink, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useExams } from "@/hooks/use-exams";
import { CONTENT_TYPE_ORDER } from "@/lib/exam-links";
import { CONTENT_TYPE_LABELS } from "@/pages/exambriefs/exam-categories";

interface ArticleRow {
  id: string;
  title: string;
  slug: string;
  published_at: string | null;
}

interface LinkRow {
  id: string;
  exam_id: string;
  article_id: string;
  content_type: string;
}

/** Maps existing published articles to exam hubs. Suggestions only — never auto-links. */
export function ArticleLinksTab() {
  const queryClient = useQueryClient();
  const { data: exams = [] } = useExams();
  const [examId, setExamId] = useState<string>("");
  const [search, setSearch] = useState("");
  const [pendingType, setPendingType] = useState<Record<string, string>>({});

  const exam = exams.find((e) => e.id === examId);

  const { data: links = [], isLoading: linksLoading } = useQuery({
    queryKey: ["exam-article-links-admin", examId],
    enabled: !!examId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_article_links")
        .select("id, exam_id, article_id, content_type")
        .eq("exam_id", examId);
      if (error) throw error;
      return (data || []) as LinkRow[];
    },
  });

  const linkedIds = useMemo(() => new Set(links.map((l) => l.article_id)), [links]);

  const { data: linkedArticles = [] } = useQuery({
    queryKey: ["exam-article-links-admin-articles", Array.from(linkedIds).sort().join(",")],
    enabled: linkedIds.size > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("articles")
        .select("id, title, slug, published_at")
        .in("id", Array.from(linkedIds));
      if (error) throw error;
      return (data || []) as ArticleRow[];
    },
  });

  // Suggestions: published articles whose title contains the exam name or a token of it.
  const suggestQuery = search.trim() || exam?.exam_name || "";
  const { data: candidates = [], isFetching } = useQuery({
    queryKey: ["exam-link-candidates", suggestQuery],
    enabled: suggestQuery.length >= 2,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("articles")
        .select("id, title, slug, published_at")
        .eq("published", true)
        .ilike("title", `%${suggestQuery}%`)
        .order("published_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return (data || []) as ArticleRow[];
    },
  });

  const unlinkedCandidates = candidates.filter((a) => !linkedIds.has(a.id));

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["exam-article-links-admin"] });
    queryClient.invalidateQueries({ queryKey: ["exam-articles", examId] });
    queryClient.invalidateQueries({ queryKey: ["article-exams"] });
  };

  const link = async (articleId: string) => {
    const content_type = pendingType[articleId] || "notification";
    const { error } = await supabase
      .from("exam_article_links")
      .insert({ exam_id: examId, article_id: articleId, content_type });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Linked to ExamBriefs");
    invalidate();
  };

  const changeType = async (id: string, content_type: string) => {
    const { error } = await supabase.from("exam_article_links").update({ content_type }).eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    invalidate();
  };

  const unlink = async (id: string) => {
    const { error } = await supabase.from("exam_article_links").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Unlinked");
    invalidate();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[240px]">
          <label className="mb-1 block text-sm font-medium">Exam hub</label>
          <Select value={examId} onValueChange={setExamId}>
            <SelectTrigger>
              <SelectValue placeholder="Select an exam" />
            </SelectTrigger>
            <SelectContent>
              {exams.map((e) => (
                <SelectItem key={e.id} value={e.id}>
                  {e.exam_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-[260px] flex-1">
          <label className="mb-1 block text-sm font-medium">Search articles by title</label>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={exam ? `Defaults to "${exam.exam_name}"` : "Type at least 2 characters"}
          />
        </div>
      </div>

      {!examId ? (
        <p className="text-sm text-muted-foreground">Select an exam to see its linked articles and suggestions.</p>
      ) : (
        <>
          <section>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="h-4 w-4" /> Suggested matches
              <span className="font-normal text-muted-foreground">— confirm each one, nothing is linked automatically</span>
            </h3>
            <div className="rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Article</TableHead>
                    <TableHead className="w-[190px]">Content type</TableHead>
                    <TableHead className="w-[110px] text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isFetching ? (
                    <TableRow><TableCell colSpan={3}>Searching…</TableCell></TableRow>
                  ) : unlinkedCandidates.length === 0 ? (
                    <TableRow><TableCell colSpan={3}>No unlinked published articles match this search.</TableCell></TableRow>
                  ) : (
                    unlinkedCandidates.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell>
                          <a
                            href={`/article/${a.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 hover:underline"
                          >
                            {a.title} <ExternalLink className="h-3 w-3" />
                          </a>
                          {a.published_at && (
                            <div className="text-xs text-muted-foreground">
                              {new Date(a.published_at).toLocaleDateString()}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Select
                            value={pendingType[a.id] || "notification"}
                            onValueChange={(v) => setPendingType((p) => ({ ...p, [a.id]: v }))}
                          >
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {CONTENT_TYPE_ORDER.map((t) => (
                                <SelectItem key={t} value={t}>{CONTENT_TYPE_LABELS[t] || t}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" onClick={() => link(a.id)}>Link</Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold">Linked articles ({links.length})</h3>
            <div className="rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Article</TableHead>
                    <TableHead className="w-[190px]">Content type</TableHead>
                    <TableHead className="w-[110px] text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {linksLoading ? (
                    <TableRow><TableCell colSpan={3}>Loading…</TableCell></TableRow>
                  ) : links.length === 0 ? (
                    <TableRow><TableCell colSpan={3}>No articles linked to this hub yet.</TableCell></TableRow>
                  ) : (
                    links.map((l) => {
                      const a = linkedArticles.find((x) => x.id === l.article_id);
                      return (
                        <TableRow key={l.id}>
                          <TableCell>
                            {a ? (
                              <a
                                href={`/article/${a.slug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 hover:underline"
                              >
                                {a.title} <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : (
                              <Badge variant="outline">Unpublished or deleted article</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <Select value={l.content_type} onValueChange={(v) => changeType(l.id, v)}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {CONTENT_TYPE_ORDER.map((t) => (
                                  <SelectItem key={t} value={t}>{CONTENT_TYPE_LABELS[t] || t}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button size="sm" variant="ghost" onClick={() => unlink(l.id)} aria-label="Unlink">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default ArticleLinksTab;
