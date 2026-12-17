import { useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle, X } from "lucide-react";
import { useExams } from "@/hooks/use-exams";
import { useArticleExamLinks } from "@/hooks/use-exam-article-links";
import {
  CONTENT_TYPE_ORDER,
  ExamLinkSelection,
  MAX_RECOMMENDED_EXAMS,
  loadDraftSelections,
  saveDraftSelections,
} from "@/lib/exam-links";
import { CONTENT_TYPE_LABELS } from "@/pages/exambriefs/exam-categories";

interface Props {
  articleId?: string;
  value: ExamLinkSelection[];
  onChange: (next: ExamLinkSelection[]) => void;
}

/**
 * Optional ExamBriefs tagging for an article. Links are only written to the
 * database when the article is published — see syncExamArticleLinks.
 */
export function ExamLinksField({ articleId, value, onChange }: Props) {
  const { data: exams = [] } = useExams();
  const { data: existing } = useArticleExamLinks(articleId);

  // Hydrate once from saved links (existing article) or a remembered draft selection.
  useEffect(() => {
    if (value.length > 0) return;
    if (existing && existing.length > 0) {
      onChange(existing);
      return;
    }
    const draft = loadDraftSelections(articleId);
    if (draft && draft.length > 0) onChange(draft);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing, articleId]);

  useEffect(() => {
    saveDraftSelections(articleId, value);
  }, [articleId, value]);

  const availableExams = useMemo(
    () => exams.filter((e) => !value.some((v) => v.exam_id === e.id)),
    [exams, value],
  );

  const nameFor = (id: string) => exams.find((e) => e.id === id)?.exam_name || "Unknown exam";

  const addExam = (examId: string) => onChange([...value, { exam_id: examId, content_type: "notification" }]);
  const setType = (examId: string, type: string) =>
    onChange(value.map((v) => (v.exam_id === examId ? { ...v, content_type: type } : v)));
  const remove = (examId: string) => onChange(value.filter((v) => v.exam_id !== examId));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">ExamBriefs (optional)</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Tag an exam only when the article materially concerns it. The article keeps its own URL — ExamBriefs just
          links to it.
        </p>

        {value.length === 0 ? (
          <p className="text-sm text-muted-foreground">Not linked to any exam.</p>
        ) : (
          <ul className="space-y-2">
            {value.map((sel) => (
              <li key={sel.exam_id} className="flex items-center gap-2 rounded-md border p-2">
                <span className="flex-1 text-sm font-medium">{nameFor(sel.exam_id)}</span>
                <Select value={sel.content_type} onValueChange={(v) => setType(sel.exam_id, v)}>
                  <SelectTrigger className="w-[170px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CONTENT_TYPE_ORDER.map((t) => (
                      <SelectItem key={t} value={t}>
                        {CONTENT_TYPE_LABELS[t] || t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${nameFor(sel.exam_id)} from ExamBriefs`}
                  onClick={() => remove(sel.exam_id)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}

        {value.length > MAX_RECOMMENDED_EXAMS && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-xs">
              {value.length} exams tagged. Broad roundups linked to many exams create artificial internal-link
              networks — keep this to the exams the article is really about.
            </AlertDescription>
          </Alert>
        )}

        <div className="flex items-center gap-2">
          <Select value="" onValueChange={addExam}>
            <SelectTrigger className="flex-1">
              <SelectValue placeholder="Add exam…" />
            </SelectTrigger>
            <SelectContent>
              {availableExams.length === 0 ? (
                <SelectItem value="__none" disabled>
                  No more active exams
                </SelectItem>
              ) : (
                availableExams.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.exam_name}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
          {value.length > 0 && (
            <Button type="button" variant="outline" size="sm" onClick={() => onChange([])}>
              Remove from ExamBriefs
            </Button>
          )}
        </div>

        <p className="text-xs text-muted-foreground">
          Links are created when the article is published, and removed automatically if it goes back to draft.
        </p>
      </CardContent>
    </Card>
  );
}

export default ExamLinksField;
