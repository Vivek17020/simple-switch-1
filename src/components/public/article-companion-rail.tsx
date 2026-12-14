import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowRight, Briefcase, BookOpen } from "lucide-react";
import { ContinuePreparationRail } from "@/components/exambriefs/ContinuePreparationRail";

interface Props {
  articleId: string;
  tags: string[];
  categoryId: string | null;
  categorySlug?: string;
  categoryName?: string;
}

function TopicsAccordion({
  tags,
  categorySlug,
  categoryName,
  articleId,
}: {
  tags: string[];
  categorySlug?: string;
  categoryName?: string;
  articleId: string;
}) {
  const [openTag, setOpenTag] = useState<string>("");

  const { data: tagArticles } = useQuery({
    queryKey: ["companion-tag", openTag],
    enabled: !!openTag,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data } = await supabase
        .from("articles")
        .select("id, title, slug")
        .eq("published", true)
        .contains("tags", [openTag])
        .neq("id", articleId)
        .order("published_at", { ascending: false })
        .limit(4);
      return data || [];
    },
  });

  const topTags = tags.slice(0, 6);
  if (topTags.length === 0 && !categorySlug) return null;

  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-primary" />
          Related Topics
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <Accordion
          type="single"
          collapsible
          value={openTag}
          onValueChange={setOpenTag}
          className="w-full"
        >
          {topTags.map((tag) => (
            <AccordionItem key={tag} value={tag} className="border-t px-3">
              <AccordionTrigger className="text-sm py-3 hover:no-underline capitalize">
                {tag}
              </AccordionTrigger>
              <AccordionContent>
                <ul className="space-y-2 pb-2">
                  {(tagArticles || []).map((a) => (
                    <li key={a.id}>
                      <Link
                        to={`/article/${a.slug}`}
                        className="text-xs text-muted-foreground hover:text-primary line-clamp-2 block"
                      >
                        {a.title}
                      </Link>
                    </li>
                  ))}
                  {tagArticles && tagArticles.length === 0 && (
                    <li className="text-xs text-muted-foreground">No other articles</li>
                  )}
                </ul>
              </AccordionContent>
            </AccordionItem>
          ))}
          {categorySlug && categoryName && (
            <div className="border-t px-3 py-3 bg-primary/5">
              <Link
                to="/exambriefs"
                className="text-sm font-semibold flex items-center justify-between hover:text-primary"
              >
                <span>Explore Exam Briefs</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </Accordion>
      </CardContent>
    </Card>
  );
}

function JobsTabsCard() {
  const { data: fresher } = useQuery({
    queryKey: ["companion-jobs", "fresher", 2],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data } = await supabase
        .from("private_jobs")
        .select("id, slug, title, company, logo, location, experience, posted_at")
        .eq("is_published", true)
        .or("experience.ilike.%fresher%,experience.ilike.%0-1%,experience.ilike.%entry%")
        .order("posted_at", { ascending: false })
        .limit(2);
      return data || [];
    },
  });

  const { data: experienced } = useQuery({
    queryKey: ["companion-jobs", "experienced", 2],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data } = await supabase
        .from("private_jobs")
        .select("id, slug, title, company, logo, location, experience, posted_at")
        .eq("is_published", true)
        .not("experience", "ilike", "%fresher%")
        .not("experience", "ilike", "%0-1%")
        .order("posted_at", { ascending: false })
        .limit(2);
      return data || [];
    },
  });

  const renderList = (list: any[] | undefined) => {
    if (!list || list.length === 0)
      return (
        <p className="text-xs text-muted-foreground px-3 py-4">
          No openings right now.
        </p>
      );
    return (
      <ul className="divide-y">
        {list.map((j) => (
          <li key={j.id} className="px-3 py-2.5">
            <Link to={`/private-jobs/${j.slug}`} className="block group">
              <div className="flex items-start gap-2">
                <div className="h-8 w-8 rounded bg-primary/10 flex items-center justify-center shrink-0 overflow-hidden">
                  {j.logo ? (
                    <img
                      src={j.logo}
                      alt={`${j.company} logo`}
                      className="h-8 w-8 object-cover"
                      loading="lazy"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = "none";
                      }}
                    />
                  ) : j.company ? (
                    <span className="text-xs font-bold text-primary">
                      {j.company.charAt(0).toUpperCase()}
                    </span>
                  ) : (
                    <Briefcase className="h-4 w-4 text-primary" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-primary group-hover:underline line-clamp-1">
                    {j.title}
                  </p>
                  <p className="text-[11px] text-foreground/80 line-clamp-1">
                    {j.company}
                  </p>
                  <p className="text-[10px] text-muted-foreground line-clamp-1">
                    {[j.experience, j.location].filter(Boolean).join(" • ")}
                  </p>
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    );
  };


  return (
    <Card className="shadow-sm">
      <CardContent className="p-0">
        <Tabs defaultValue="fresher" className="w-full">
          <TabsList className="grid grid-cols-2 w-full rounded-none">
            <TabsTrigger value="fresher" className="text-xs">
              Fresher Jobs
            </TabsTrigger>
            <TabsTrigger value="experienced" className="text-xs">
              Experienced Jobs
            </TabsTrigger>
          </TabsList>
          <TabsContent value="fresher" className="m-0">
            {renderList(fresher)}
          </TabsContent>
          <TabsContent value="experienced" className="m-0">
            {renderList(experienced)}
          </TabsContent>
        </Tabs>
        <div className="px-3 py-2 border-t">
          <Link
            to="/private-jobs"
            className="text-xs font-medium text-primary flex items-center justify-end gap-1 hover:underline"
          >
            View All <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

function useRevealOnce<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (revealed) return;
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setRevealed(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setRevealed(true);
          io.disconnect();
        }
      },
      { threshold: 0.15 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [revealed]);

  return { ref, revealed };
}

export function ArticleCompanionRail({
  articleId,
  tags,
  categorySlug,
  categoryName,
}: Props) {
  const hasTopics = (tags?.length ?? 0) > 0 || !!categorySlug;
  const { ref: rightRef, revealed } = useRevealOnce<HTMLDivElement>();

  return (
    <>
      {hasTopics && (
        <aside
          className="hidden xl:block xl:col-start-1 xl:row-start-1 w-full"
          aria-label="Related topics"
        >
          <div className="sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto pr-1">
            <TopicsAccordion
              tags={tags}
              categorySlug={categorySlug}
              categoryName={categoryName}
              articleId={articleId}
            />
          </div>
        </aside>
      )}
      <aside
        className="hidden xl:block xl:col-start-3 xl:row-start-1 w-full"
        aria-label="Courses and jobs"
      >
        <div
          ref={rightRef}
          className={`sticky top-24 space-y-4 pr-1 transition-all duration-500 ease-out motion-reduce:transition-none ${
            revealed ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
          }`}
        >
          <ContinuePreparationRail articleId={articleId} tags={tags} />
          <JobsTabsCard />
        </div>
      </aside>
    </>
  );
}

export default ArticleCompanionRail;