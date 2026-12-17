import { memo, ReactNode } from "react";
import { useInView } from "react-intersection-observer";

interface LazySectionProps {
  children: ReactNode;
  fallback?: ReactNode;
  rootMargin?: string;
  threshold?: number;
  className?: string;
  triggerOnce?: boolean;
}

/**
 * Lazy loading wrapper component using Intersection Observer
 * Only renders children when the section comes into viewport
 */
const LazySection = memo(({
  children,
  fallback = null,
  rootMargin = "100px", // Start loading 100px before visible
  threshold = 0,
  className = "",
  triggerOnce = true,
}: LazySectionProps) => {
  const { ref, inView } = useInView({
    rootMargin,
    threshold,
    triggerOnce,
  });

  return (
    <div ref={ref} className={className}>
      {inView ? (
        <div className="animate-fade-in">
          {children}
        </div>
      ) : (
        fallback
      )}
    </div>
  );
});

LazySection.displayName = "LazySection";

export default LazySection;
