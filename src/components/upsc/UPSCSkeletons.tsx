import { memo } from "react";
import { Skeleton } from "@/components/ui/skeleton";

// Hero Section Skeleton
export const UPSCHeroSkeleton = memo(() => (
  <div className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-blue-900 to-indigo-900 py-8 md:py-12">
    <div className="container mx-auto px-4">
      <div className="flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="text-center md:text-left">
          <Skeleton className="h-8 w-48 mb-4 bg-white/10" />
          <Skeleton className="h-12 w-72 mb-2 bg-white/10" />
          <Skeleton className="h-6 w-64 bg-white/10" />
        </div>
        <div className="flex gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="text-center">
              <Skeleton className="h-12 w-12 mb-2 bg-white/10" />
              <Skeleton className="h-4 w-16 bg-white/10" />
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
));
UPSCHeroSkeleton.displayName = "UPSCHeroSkeleton";

// Quick Actions Skeleton
export const UPSCQuickActionsSkeleton = memo(() => (
  <div className="py-6">
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map((i) => (
        <Skeleton key={i} className="h-24 rounded-xl bg-slate-100" />
      ))}
    </div>
  </div>
));
UPSCQuickActionsSkeleton.displayName = "UPSCQuickActionsSkeleton";

// Daily Briefing Skeleton
export const UPSCDailyBriefingSkeleton = memo(() => (
  <section className="py-8">
    <div className="flex items-center justify-between mb-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-6 w-24" />
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Featured article skeleton */}
      <div className="lg:col-span-2">
        <Skeleton className="h-[400px] rounded-2xl" />
      </div>
      {/* Side list skeleton */}
      <div className="space-y-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex gap-3 p-3 bg-slate-50 rounded-xl">
            <Skeleton className="w-6 h-6 rounded-full flex-shrink-0" />
            <div className="flex-1">
              <Skeleton className="h-4 w-full mb-2" />
              <Skeleton className="h-3 w-20" />
            </div>
          </div>
        ))}
      </div>
    </div>
  </section>
));
UPSCDailyBriefingSkeleton.displayName = "UPSCDailyBriefingSkeleton";

// Hexagon Grid Skeleton
export const UPSCHexagonGridSkeleton = memo(() => (
  <section className="py-8">
    <div className="flex items-center justify-between mb-6">
      <div>
        <Skeleton className="h-7 w-40 mb-2" />
        <Skeleton className="h-4 w-32" />
      </div>
      <div className="flex gap-2">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-6 w-10 rounded" />
        ))}
      </div>
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
        <Skeleton key={i} className="h-36 rounded-2xl" />
      ))}
    </div>
  </section>
));
UPSCHexagonGridSkeleton.displayName = "UPSCHexagonGridSkeleton";

// Latest Briefs Skeleton
export const UPSCLatestBriefsSkeleton = memo(() => (
  <section className="py-8">
    <div className="flex items-center justify-between mb-6">
      <Skeleton className="h-7 w-32" />
      <Skeleton className="h-5 w-20" />
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div key={i} className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-4 w-16" />
          </div>
          <Skeleton className="h-5 w-full mb-2" />
          <Skeleton className="h-4 w-3/4 mb-4" />
          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-20" />
          </div>
        </div>
      ))}
    </div>
  </section>
));
UPSCLatestBriefsSkeleton.displayName = "UPSCLatestBriefsSkeleton";

// Article Card Skeleton
export const UPSCArticleCardSkeleton = memo(() => (
  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
    <Skeleton className="h-48 w-full" />
    <div className="p-4">
      <Skeleton className="h-5 w-20 rounded-full mb-3" />
      <Skeleton className="h-6 w-full mb-2" />
      <Skeleton className="h-4 w-3/4 mb-4" />
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-4 w-16" />
      </div>
    </div>
  </div>
));
UPSCArticleCardSkeleton.displayName = "UPSCArticleCardSkeleton";

// Full page loading skeleton
export const UPSCPageSkeleton = memo(() => (
  <div className="min-h-screen bg-slate-50">
    <UPSCHeroSkeleton />
    <div className="container mx-auto px-4">
      <UPSCQuickActionsSkeleton />
      <UPSCDailyBriefingSkeleton />
      <UPSCHexagonGridSkeleton />
      <UPSCLatestBriefsSkeleton />
    </div>
  </div>
));
UPSCPageSkeleton.displayName = "UPSCPageSkeleton";
