import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCallback } from "react";

// Optimized article list fields - only what's needed for cards
const ARTICLE_LIST_FIELDS = `
  id,
  title,
  slug,
  excerpt,
  created_at,
  reading_time,
  image_url,
  category_id,
  views_count,
  likes_count
`;

interface UPSCArticle {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content?: string;
  created_at: string;
  updated_at?: string;
  reading_time: number | null;
  meta_title?: string | null;
  meta_description?: string | null;
  seo_keywords?: string[] | null;
  category_id: string;
  published?: boolean;
  image_url?: string | null;
  views_count?: number | null;
  likes_count?: number | null;
}

interface FormattedArticle extends UPSCArticle {
  category_slug: string;
  category_name: string;
  category_color: string;
}

interface CategoryWithCount {
  id: string;
  slug: string;
  name: string;
  color: string;
  description: string | null;
  article_count: number;
}

// Optimized: Fetch categories with counts in a single pass
export const useUPSCCategories = () => {
  return useQuery({
    queryKey: ["upsc-categories"],
    queryFn: async (): Promise<CategoryWithCount[]> => {
      // Get the UPSC parent category
      const { data: parentCategory, error: parentError } = await supabase
        .from("categories")
        .select("id")
        .eq("slug", "upscbriefs")
        .maybeSingle();

      if (parentError) throw parentError;
      if (!parentCategory) return [];

      // Get all subcategories
      const { data: categories, error } = await supabase
        .from("categories")
        .select("id, slug, name, color, description")
        .eq("parent_id", parentCategory.id);

      if (error) throw error;
      if (!categories) return [];

      // Get article counts for all categories in one query
      const categoryIds = categories.map(c => c.id);
      const { data: articles } = await supabase
        .from("articles")
        .select("category_id")
        .in("category_id", categoryIds)
        .eq("published", true);

      const articleCounts = new Map<string, number>();
      articles?.forEach(article => {
        const count = articleCounts.get(article.category_id) || 0;
        articleCounts.set(article.category_id, count + 1);
      });

      return categories.map(cat => ({
        id: cat.id,
        slug: cat.slug,
        name: cat.name,
        color: cat.color || "#2563EB",
        description: cat.description,
        article_count: articleCounts.get(cat.id) || 0,
      }));
    },
    staleTime: 1000 * 60 * 15, // 15 minutes - categories rarely change
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
  });
};

// Optimized: Select only needed fields for list view
export const useUPSCArticles = (categorySlug?: string, limit?: number) => {
  return useQuery({
    queryKey: ["upsc-articles", categorySlug, limit],
    queryFn: async (): Promise<FormattedArticle[]> => {
      // Get the UPSC parent category
      const { data: parentCategory, error: parentError } = await supabase
        .from("categories")
        .select("id")
        .eq("slug", "upscbriefs")
        .maybeSingle();

      if (parentError) throw parentError;
      if (!parentCategory) return [];

      // Get all UPSC subcategories
      const { data: categories, error: catError } = await supabase
        .from("categories")
        .select("id, slug, name, color")
        .eq("parent_id", parentCategory.id);

      if (catError) throw catError;

      const categoryIds = categories?.map((c) => c.id) || [];
      
      // If filtering by category, get that specific category ID
      let filterCategoryIds = categoryIds;
      if (categorySlug) {
        const targetCategory = categories?.find((c) => c.slug === categorySlug);
        if (targetCategory) {
          filterCategoryIds = [targetCategory.id];
        }
      }

      // Get articles with minimal fields for list view
      let query = supabase
        .from("articles")
        .select(ARTICLE_LIST_FIELDS)
        .in("category_id", filterCategoryIds)
        .eq("published", true)
        .order("created_at", { ascending: false });

      if (limit) {
        query = query.limit(limit);
      }

      const { data: articles, error } = await query;
      if (error) throw error;

      // Map articles with category info
      const formattedArticles: FormattedArticle[] = (articles || []).map((article) => {
        const category = categories?.find((c) => c.id === article.category_id);
        return {
          ...article,
          category_slug: category?.slug || "",
          category_name: category?.name || "",
          category_color: category?.color || "#1E3A8A",
        };
      });

      return formattedArticles;
    },
    staleTime: 1000 * 60 * 5, // 5 minutes
    gcTime: 1000 * 60 * 15,
    refetchOnWindowFocus: false,
  });
};

export const useUPSCArticle = (categorySlug: string, articleSlug: string) => {
  return useQuery({
    queryKey: ["upsc-article", categorySlug, articleSlug],
    queryFn: async (): Promise<FormattedArticle | null> => {
      // Get category
      const { data: category, error: catError } = await supabase
        .from("categories")
        .select("id, slug, name, color")
        .eq("slug", categorySlug)
        .maybeSingle();

      if (catError || !category) return null;

      // Get full article for detail page
      const { data: article, error } = await supabase
        .from("articles")
        .select("*")
        .eq("slug", articleSlug)
        .eq("category_id", category.id)
        .eq("published", true)
        .maybeSingle();

      if (error || !article) return null;

      return {
        ...article,
        category_slug: category.slug,
        category_name: category.name,
        category_color: category.color || "#1E3A8A",
      };
    },
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
  });
};

// Optimized: Uses the already fetched categories data
export const useUPSCCategoryArticleCount = () => {
  const { data: categories, isLoading } = useUPSCCategories();
  
  // Transform to the expected format
  const counts: Record<string, number> = {};
  categories?.forEach(cat => {
    counts[cat.slug] = cat.article_count;
  });

  return { data: counts, isLoading };
};

// Prefetch helper for category articles on hover
export const usePrefetchCategoryArticles = () => {
  const queryClient = useQueryClient();

  const prefetchCategory = useCallback(async (categorySlug: string) => {
    await queryClient.prefetchQuery({
      queryKey: ["upsc-articles", categorySlug, 20],
      queryFn: async () => {
        // Get the specific category
        const { data: category, error: catError } = await supabase
          .from("categories")
          .select("id, name, slug, color")
          .eq("slug", categorySlug)
          .maybeSingle();

        if (catError || !category) return [];

        const { data: articles, error } = await supabase
          .from("articles")
          .select(ARTICLE_LIST_FIELDS)
          .eq("category_id", category.id)
          .eq("published", true)
          .order("created_at", { ascending: false })
          .limit(20);

        if (error) throw error;

        return (articles || []).map(article => ({
          ...article,
          category_slug: category.slug,
          category_name: category.name,
          category_color: category.color || "#1E3A8A"
        }));
      },
      staleTime: 1000 * 60 * 5,
    });
  }, [queryClient]);

  return prefetchCategory;
};
