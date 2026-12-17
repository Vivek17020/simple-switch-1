import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";

interface TopicRelatedSidebarProps {
  categoryId: string;
  currentArticleId: string;
  categoryName?: string;
}

export function TopicRelatedSidebar({ categoryId, currentArticleId, categoryName }: TopicRelatedSidebarProps) {
  const { data: articles, isLoading } = useQuery({
    queryKey: ["topic-sidebar", categoryId, currentArticleId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("articles")
        .select("id, title, slug, image_url, published_at")
        .eq("category_id", categoryId)
        .eq("published", true)
        .neq("id", currentArticleId)
        .order("published_at", { ascending: false })
        .limit(8);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!categoryId && !!currentArticleId,
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <aside className="hidden xl:block absolute left-4 top-8 w-64">
        <div className="sticky top-24 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex gap-2">
              <Skeleton className="h-14 w-14 rounded flex-shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      </aside>
    );
  }

  if (!articles || articles.length < 3) return null;

  return (
    <aside className="hidden xl:block absolute left-4 top-8 w-64">
      <div className="sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto pr-2">
        <h3 className="text-sm font-semibold text-foreground/80 uppercase tracking-wide mb-3 border-b border-border pb-2">
          More in {categoryName || "this topic"}
        </h3>
        <ul className="space-y-3">
          {articles.map((a) => (
            <li key={a.id}>
              <Link
                to={`/article/${a.slug}`}
                className="flex gap-2 group items-start hover:bg-muted/50 rounded p-1 transition-colors"
              >
                {a.image_url ? (
                  <img
                    src={a.image_url}
                    alt=""
                    loading="lazy"
                    className="h-14 w-14 rounded object-cover flex-shrink-0"
                  />
                ) : (
                  <div className="h-14 w-14 rounded bg-muted flex-shrink-0" />
                )}
                <span className="text-xs leading-snug text-foreground group-hover:text-primary line-clamp-3">
                  {a.title}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}