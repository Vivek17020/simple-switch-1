import { useAdContentReady } from "@/components/ads/adsense-spa-handler";
import React, { useEffect, useRef, useMemo, useState, lazy, Suspense } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useArticle } from "@/hooks/use-articles";
import { supabase } from "@/integrations/supabase/client";
import { useTrackReading } from "@/hooks/use-reading-history";
import { useAdjacentArticles } from "@/hooks/use-adjacent-articles";
import { useIsMobile } from "@/hooks/use-mobile";
import { Navbar } from "@/components/public/navbar";
import { Web3Navbar } from "@/components/web3/Web3Navbar";
import { Footer } from "@/components/public/footer";
import { Web3Footer } from "@/components/web3/Web3Footer";
import { ShareButtons } from "@/components/public/share-buttons";
import { LikeButton } from "@/components/public/like-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SEOHead, generateArticleStructuredData, generateSEOKeywords } from "@/utils/seo";
import { articleCanonicalUrl } from "@/lib/site-url";
import { BreadcrumbSchema, useBreadcrumbs } from "@/components/seo/breadcrumb-schema";
import { Calendar, Clock, Eye, User, ChevronLeft, ChevronRight } from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";
import { getFirstName } from "@/lib/utils";
import { useAutoTranslate } from "@/hooks/use-auto-translate";
import { useTranslation } from "@/contexts/TranslationContext";
import { FloatingTranslationButton } from "@/components/public/floating-translation-button";
import LazySection from "@/components/upsc/LazySection";
import { PdfClusterLinks } from "@/components/public/pdf-cluster-links";
import { TechMetaBar, TechToc, useTechEnhancements, type TechMeta } from "@/components/tech/tech-article";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

// Lazy load below-fold components
const RecommendedForYou = lazy(() => import("@/components/public/recommended-for-you").then(m => ({ default: m.RecommendedForYou })));
const CommentsSection = lazy(() => import("@/components/public/comments-section").then(m => ({ default: m.CommentsSection })));
const RelatedWebStories = lazy(() => import("@/components/public/related-web-stories").then(m => ({ default: m.RelatedWebStories })));
const RelatedVideos = lazy(() => import("@/components/public/related-videos").then(m => ({ default: m.RelatedVideos })));
const AuthorBio = lazy(() => import("@/components/public/author-bio").then(m => ({ default: m.AuthorBio })));
const ArticleTechEventsPanel = lazy(() => import("@/components/events/ArticleTechEventsPanel").then(m => ({ default: m.ArticleTechEventsPanel })));
const ContinueYourPreparation = lazy(() => import("@/components/exambriefs/ContinueYourPreparation").then(m => ({ default: m.ContinueYourPreparation })));
const ArticleChatWidget = lazy(() => import("@/components/article/ArticleChatWidget"));
import { AffiliateRecommendations } from "@/components/monetization/affiliate-recommendations";
const ArticleCompanionRail = lazy(() => import("@/components/public/article-companion-rail").then(m => ({ default: m.ArticleCompanionRail })));

// adsbygoogle type declared in adsense-spa-handler.tsx

export default function ArticlePage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { data: article, isLoading, error } = useArticle(slug!);
  useAdContentReady(!isLoading && !error && !!article?.content?.trim());
  const trackReading = useTrackReading();
  const contentRef = useRef<HTMLDivElement>(null);
  const articleBodyRef = useRef<HTMLElement>(null);
  const isMobile = useIsMobile();
  const [isNavigating, setIsNavigating] = useState(false);
  
  // Check if this is a Web3 article by fetching parent category
  const [isWeb3Article, setIsWeb3Article] = React.useState(false);
  
  React.useEffect(() => {
    const checkWeb3Category = async () => {
      if (!article) return;
      
      if (article.categories?.slug === 'web3forindia') {
        setIsWeb3Article(true);
        // Redirect to new Web3 article URL structure if accessed via old URL
        const currentPath = window.location.pathname;
        const expectedPath = `/web3forindia/${article.categories?.slug}/${slug}`;
        if (currentPath !== expectedPath && !currentPath.includes('/web3forindia/' + article.categories?.slug + '/')) {
          navigate(expectedPath, { replace: true });
        }
        return;
      }
      
      if (article.categories?.parent_id) {
        const { data: parentCategory } = await supabase
          .from('categories')
          .select('slug')
          .eq('id', article.categories.parent_id)
          .single();
        
        if (parentCategory?.slug === 'web3forindia') {
          setIsWeb3Article(true);
          // Redirect to new Web3 article URL structure if accessed via old URL
          const currentPath = window.location.pathname;
          const expectedPath = `/web3forindia/${article.categories.slug}/${slug}`;
          if (currentPath !== expectedPath && !currentPath.includes('/web3forindia/' + article.categories.slug + '/')) {
            navigate(expectedPath, { replace: true });
          }
        }
      }
    };
    
    checkWeb3Category();
  }, [article, slug, navigate]);
  
  // Fetch adjacent articles for swipe navigation
  const { data: adjacentArticles } = useAdjacentArticles(
    article?.id || "",
    article?.category_id || ""
  );
  
  // Handle article navigation with loading state
  const handleNavigateToArticle = (articleSlug: string) => {
    if (isNavigating) return;
    
    setIsNavigating(true);
    const baseUrl = isWeb3Article ? '/web3forindia/article' : '/article';
    
    // Scroll to top immediately
    window.scrollTo({ top: 0, behavior: "instant" });
    
    // Navigate after brief delay for smooth transition
    setTimeout(() => {
      navigate(`${baseUrl}/${articleSlug}`);
      setIsNavigating(false);
    }, 100);
  };
  
  // Render content using the same normalization approach used at publish time
  // so bold text + links don’t break paragraphs on the public page.
  const displayContent = useMemo(() => {
    if (!article || !article.content) return '';

    const raw = typeof article.content === 'string' ? article.content : String(article.content);

    // Normalize any leftover AI internal-link placeholders to real internal URLs
    // (doesn't change already-correct links).
    const withInternalLinks = raw
      .replace(
        /href=(['"])\[INTERNAL:([^\]\n\r'"]+)\]\1/gi,
        (_match, quote: string, target: string) => {
          const t = String(target).trim();
          const href = t.startsWith('/') ? t : `/article/${t}`;
          return `href=${quote}${href}${quote}`;
        }
      )
      .replace(
        /href=\[INTERNAL:([^\]\s>]+)\]/gi,
        (_match, target: string) => {
          const t = String(target).trim();
          const href = t.startsWith('/') ? t : `/article/${t}`;
          return `href="${href}"`;
        }
      );

    // Browser-parse+serialize to avoid malformed markup rendering differently than the editor
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(`<div id="__wrap">${withInternalLinks}</div>`, 'text/html');
      const wrap = doc.getElementById('__wrap');
      if (!wrap) return withInternalLinks;
      // Internal links must pass link equity: strip nofollow / new-tab on same-site anchors.
      wrap.querySelectorAll('a[href]').forEach((a) => {
        const href = a.getAttribute('href') || '';
        const internal = href.startsWith('#') || href.startsWith('/') || /^https?:\/\/(www\.)?thebulletinbriefs\.in/i.test(href);
        if (!internal) return;
        a.removeAttribute('target');
        const rel = (a.getAttribute('rel') || '').split(/\s+/).filter((r) => r && !['nofollow', 'noopener', 'noreferrer'].includes(r));
        if (rel.length) a.setAttribute('rel', rel.join(' ')); else a.removeAttribute('rel');
      });
      return wrap.innerHTML;
    } catch {
      return withInternalLinks;
    }
  }, [article?.content]);
  
  useAutoTranslate(contentRef);
  // Technical (GeeksforGeeks-style) articles: no hero image, anchors, diagrams, copy buttons.
  const techMeta = ((article as any)?.tech_meta ?? null) as TechMeta | null;
  const isTechArticle = !!techMeta;
  // Heading anchors + TOC run for every article (display-only; stored content and links are never changed).
  const techToc = useTechEnhancements(articleBodyRef, !!displayContent, displayContent);

  // Track reading when article loads
  useEffect(() => {
    if (article?.id) {
      // Track initial view
      trackReading.mutate({ 
        articleId: article.id,
        duration: 0,
        percentage: 0
      });

      // Track reading time and scroll percentage
      const startTime = Date.now();
      let maxScroll = 0;

      const handleScroll = () => {
        const scrolled = (window.scrollY / (document.body.scrollHeight - window.innerHeight)) * 100;
        maxScroll = Math.max(maxScroll, scrolled);
      };

      const handleBeforeUnload = () => {
        const duration = Math.floor((Date.now() - startTime) / 1000);
        trackReading.mutate({ 
          articleId: article.id,
          duration,
          percentage: Math.floor(maxScroll)
        });
      };

      window.addEventListener('scroll', handleScroll);
      window.addEventListener('beforeunload', handleBeforeUnload);

      return () => {
        window.removeEventListener('scroll', handleScroll);
        window.removeEventListener('beforeunload', handleBeforeUnload);
        
        // Track final reading stats
        const duration = Math.floor((Date.now() - startTime) / 1000);
        trackReading.mutate({ 
          articleId: article.id,
          duration,
          percentage: Math.floor(maxScroll)
        });
      };
    }
  }, [article?.id]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar /> {/* Use default navbar during loading */}
        <main className="container mx-auto px-4 py-8">
          <div className="max-w-4xl mx-auto">
            <Skeleton className="h-8 w-32 mb-6" />
            <Skeleton className="h-12 w-full mb-4" />
            <Skeleton className="h-6 w-3/4 mb-8" />
            <Skeleton className="aspect-[16/9] w-full mb-8" />
            <div className="space-y-4">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (error || !article) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="container mx-auto px-4 py-8">
          <div className="text-center py-12">
            <h1 className="text-2xl font-bold mb-4">Article Not Found</h1>
            <p className="text-muted-foreground mb-8">
              The article you're looking for doesn't exist or has been removed.
            </p>
            <Button asChild>
              <Link to={isWeb3Article ? "/web3forindia" : "/"}>
                Return to {isWeb3Article ? "Web3 Home" : "Homepage"}
              </Link>
            </Button>
          </div>
        </main>
      </div>
    );
  }

  const publishedDate = article.published_at ? new Date(article.published_at) : new Date(article.created_at);
  // Canonical: if this article belongs to a Web3 or UPSC subcategory, point canonical
  // at the section URL so Google doesn't see /article/<slug> and /web3forindia/... (or /upscbriefs/...)
  // as competing duplicates.
  const sectionParent = (article as any).categories?.parent?.slug as string | undefined;
  const directSection = article.categories?.slug as string | undefined;
  let sectionCanonical: string | null = null;
  if (sectionParent === 'web3forindia' && directSection) {
    sectionCanonical = `https://www.thebulletinbriefs.in/web3forindia/${directSection}/${article.slug}`;
  } else if (sectionParent === 'upscbriefs' && directSection) {
    sectionCanonical = `https://www.thebulletinbriefs.in/upscbriefs/${directSection}/${article.slug}`;
  }
  const canonicalUrl = sectionCanonical || articleCanonicalUrl(article.slug, (article as any).canonical_url);
  
  // Auto-generate SEO keywords from article content
  const seoKeywords = generateSEOKeywords(article.title, article.content, article.tags);
  
  // Generate breadcrumbs
  const breadcrumbs = useBreadcrumbs(
    article.title, 
    article.categories?.name, 
    article.categories?.slug
  );
  const authorUsername = article.public_profiles?.username || article.profiles?.username;
  const authorProfile = article.public_profiles;
  const authorName = authorProfile?.full_name || article.profiles?.full_name || article.author;

  const NavbarComponent = isWeb3Article ? Web3Navbar : Navbar;
  const FooterComponent = isWeb3Article ? Web3Footer : Footer;

  return (
    <>
      <SEOHead
        title={article.meta_title || article.title}
        description={article.meta_description || article.excerpt || ""}
        image={article.image_url || undefined}
        url={canonicalUrl}
        type="article"
        publishedTime={article.published_at || article.created_at}
        modifiedTime={article.updated_at}
        author={authorName}
        tags={seoKeywords}
        content={article.content}
        structuredData={generateArticleStructuredData({
          title: article.title,
          description: article.excerpt || "",
          author: authorName,
          authorUsername,
          authorBio: authorProfile?.author_bio,
          authorJobTitle: authorProfile?.job_title,
          authorLinkedinUrl: authorProfile?.linkedin_url,
          publishedTime: article.published_at || article.created_at,
          modifiedTime: article.updated_at,
          image: article.image_url || undefined,
          url: canonicalUrl,
          keywords: seoKeywords,
          isTechArticle,
          faqSchema: (article as any).faq_schema,
        })}
      />
      
      {/* Breadcrumb Schema */}
      <BreadcrumbSchema items={breadcrumbs} />

      <div className="min-h-screen bg-background overflow-x-clip" style={{ touchAction: 'pan-y' }}>
        <NavbarComponent />
        
        {/* Navigation Loading Overlay */}
        {isNavigating && (
          <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        )}
        
        {/* Mobile Navigation Arrows */}
        {isMobile && !isNavigating && (
          <div className="fixed bottom-24 left-0 right-0 flex justify-between px-4 z-30 pointer-events-none">
            {adjacentArticles?.previousArticle ? (
              <Button
                size="icon"
                variant="secondary"
                className="pointer-events-auto rounded-full shadow-lg h-12 w-12"
                onClick={() => handleNavigateToArticle(adjacentArticles.previousArticle!.slug)}
              >
                <ChevronLeft className="h-6 w-6" />
              </Button>
            ) : <div />}
            {adjacentArticles?.nextArticle ? (
              <Button
                size="icon"
                variant="secondary"
                className="pointer-events-auto rounded-full shadow-lg h-12 w-12"
                onClick={() => handleNavigateToArticle(adjacentArticles.nextArticle!.slug)}
              >
                <ChevronRight className="h-6 w-6" />
              </Button>
            ) : <div />}
          </div>
        )}
        
        <main 
          className="container mx-auto px-4 py-8 xl:container-none xl:max-w-none xl:mx-0 xl:w-full xl:px-6 xl:grid xl:grid-cols-[18rem_minmax(0,1fr)_20rem] xl:gap-8 xl:items-start" 
          ref={contentRef}
        >
          {!isWeb3Article && (
            <Suspense fallback={null}>
              <ArticleCompanionRail
                articleId={article.id}
                tags={article.tags || []}
                categoryId={article.category_id}
                categorySlug={article.categories?.slug}
                categoryName={article.categories?.name}
              />
            </Suspense>
          )}
          <div 
            className="max-w-4xl mx-auto xl:mx-0 xl:max-w-none xl:col-start-2 xl:row-start-1 min-w-0"
          >
            {/* Visual Breadcrumbs */}
            <Breadcrumb className="mb-6">
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <Link to={isWeb3Article ? "/web3forindia" : "/"}>
                      {isWeb3Article ? "Web3 Home" : "Home"}
                    </Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <Link to={isWeb3Article ? `/web3forindia/${article.categories?.slug}` : `/category/${article.categories?.slug}`}>
                      {article.categories?.name}
                    </Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage className="max-w-[200px] md:max-w-md truncate">
                    {article.title}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>

            {/* Article Header */}
            <header className="mb-8">
              <div className="flex items-center gap-2 mb-4">
                <Badge variant="secondary">
                  {article.categories?.name}
                </Badge>
                <span className="text-sm text-muted-foreground">
                  {format(publishedDate, "MMMM d, yyyy")}
                </span>
              </div>
              
              <h1 className="text-4xl md:text-5xl font-bold mb-4 leading-tight">
                {article.title}
              </h1>
              
              {article.excerpt && (
                <p className="text-xl text-muted-foreground mb-6 leading-relaxed">
                  {article.excerpt}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
              <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground" data-no-translate>
                  {authorUsername && (
                    <div className="flex items-center gap-1.5">
                      <User className="h-4 w-4" />
                      <span>By <Link to={`/author/${authorUsername}`}>{authorName}</Link></span>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-4 w-4" />
                    <time dateTime={publishedDate.toISOString()}>
                      {formatDistanceToNow(publishedDate, { addSuffix: true })}
                    </time>
                  </div>
                  {article.updated_at && article.published_at && 
                   new Date(article.updated_at) > new Date(article.published_at) && (
                    <div className="flex items-center gap-1.5 text-primary">
                      <Clock className="h-4 w-4" />
                      <time dateTime={new Date(article.updated_at).toISOString()}>
                        Updated {format(new Date(article.updated_at), "MMM d, yyyy")}
                      </time>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-4 w-4" />
                    <span>{article.reading_time} min read</span>
                  </div>
                </div>
                
                <ShareButtons 
                  url={canonicalUrl}
                  title={article.title}
                  description={article.excerpt || ""}
                  articleId={article.id}
                />
              </div>
            </header>

            {isTechArticle && techMeta && <TechMetaBar meta={techMeta} updatedAt={article.updated_at} />}
            {techToc.length >= 3 && <div className="mb-8"><TechToc items={techToc} /></div>}

            {/* Featured Image — never shown on technical articles */}
            {!isTechArticle && article.image_url && (
              <div className="mb-8 overflow-hidden rounded-lg">
                <img
                  src={article.image_url}
                  alt={article.title}
                  className="w-full aspect-[16/9] object-cover"
                  width="1200"
                  height="675"
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 80vw, 1200px"
                  style={{ objectFit: 'cover', width: '100%', height: 'auto', aspectRatio: '16/9' }}
                />
              </div>
            )}
            {/* Article Content - Clean format like Web3 articles */}
            <article 
              ref={articleBodyRef}
              className="tech-body prose prose-lg max-w-none mb-12 prose-headings:text-gray-900 prose-p:text-gray-700 prose-p:my-4 prose-p:leading-relaxed prose-a:text-primary hover:prose-a:text-primary/80 prose-strong:text-gray-900 prose-strong:font-semibold prose-code:text-primary prose-code:bg-muted prose-code:px-2 prose-code:py-1 prose-code:rounded prose-h2:mt-8 prose-h2:mb-4 prose-h3:mt-6 prose-h3:mb-3 prose-ul:my-6 prose-ol:my-6 prose-li:my-2 prose-img:rounded-xl prose-img:my-6 prose-table:my-6 prose-table:border prose-th:border prose-th:p-2 prose-td:border prose-td:p-2"
              dangerouslySetInnerHTML={{ __html: displayContent || '' }}
            />

            {isTechArticle && (
              <Suspense fallback={null}>
                <ArticleTechEventsPanel />
              </Suspense>
            )}

            {/* PDF / answer-key download cluster — only renders on exam articles */}
            <PdfClusterLinks slug={article.slug} title={article.title} tags={article.tags} />


            {/* Tags */}
            {article.tags && article.tags.length > 0 && (
              <div className="mb-12">
                <h3 className="text-lg font-semibold mb-4">Tags</h3>
                <div className="flex flex-wrap gap-2">
                  {article.tags.map((tag) => (
                    <Badge key={tag} variant="outline">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {/* Engagement Section */}
            <div className="border-t border-border pt-8 mb-12">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <LikeButton articleId={article.id} />
                  <h3 className="text-lg font-semibold">Share this article</h3>
                </div>
                <ShareButtons 
                  url={canonicalUrl}
                  title={article.title}
                  description={article.excerpt || ""}
                  articleId={article.id}
                />
              </div>
            </div>

            {/* Author Bio - Lazy loaded */}
            <LazySection fallback={<Skeleton className="h-32 w-full" />}>
              <Suspense fallback={<Skeleton className="h-32 w-full" />}>
                <AuthorBio 
                  authorId={article.author_id || undefined} 
                  authorName={authorName}
                  authorUsername={authorUsername}
                />
              </Suspense>
            </LazySection>

            {/* ExamBriefs linking block - renders only for exam-linked articles */}
            <ContinueYourPreparation articleId={article.id} />

            {/* Disclosed partner offers for this category (AdSense-safe, outside article body) */}
            <AffiliateRecommendations
              categoryId={article.category_id}
              enabled={(article as any).affiliate_products_enabled}
            />

            {/* Comments Section - Lazy loaded */}
            <LazySection fallback={<Skeleton className="h-48 w-full" />}>
              <Suspense fallback={<Skeleton className="h-48 w-full" />}>
                <CommentsSection articleId={article.id} />
              </Suspense>
            </LazySection>

            {/* Related Web Stories - Lazy loaded */}
            {!isWeb3Article && (
              <LazySection fallback={<Skeleton className="h-48 w-full" />}>
                <Suspense fallback={<Skeleton className="h-48 w-full" />}>
                  <RelatedWebStories 
                    categorySlug={article.categories?.slug}
                    tags={article.tags || []}
                  />
                </Suspense>
              </LazySection>
            )}

            {/* Related Videos - Lazy loaded */}
            {!isWeb3Article && (
              <LazySection fallback={<Skeleton className="h-48 w-full" />}>
                <Suspense fallback={<Skeleton className="h-48 w-full" />}>
                  <RelatedVideos category={article.categories?.name} />
                </Suspense>
              </LazySection>
            )}

            {/* Web3 CTA for Technology Articles */}
            {!isWeb3Article && article.categories?.slug === 'tech' && (
              <div className="my-8 p-6 rounded-xl bg-gradient-to-r from-primary/10 to-accent/10 border border-primary/20">
                <h3 className="text-xl font-bold mb-2">🚀 Learn Web3 & Blockchain</h3>
                <p className="text-muted-foreground mb-4">
                  Interested in blockchain technology? Explore our free Web3 tutorials designed for Indian learners.
                </p>
                <a 
                  href="/web3forindia" 
                  className="inline-flex items-center gap-2 text-primary hover:underline font-medium"
                >
                  Start Learning Web3 for Free →
                </a>
              </div>
            )}

            {/* Recommended For You - Lazy loaded */}
            <LazySection fallback={<Skeleton className="h-64 w-full" />}>
              <Suspense fallback={<Skeleton className="h-64 w-full" />}>
                <RecommendedForYou 
                  categoryId={article.category_id}
                  currentArticleId={article.id}
                />
              </Suspense>
            </LazySection>
          </div>
        </main>
        <FooterComponent />
        <FloatingTranslationButton />
      </div>
      {article && (
        <Suspense fallback={null}>
          <ArticleChatWidget
            articleTitle={article.title}
            articleContent={article.content || ""}
          />
        </Suspense>
      )}
    </>
  );
}
