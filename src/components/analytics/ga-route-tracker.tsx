import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

/** Sends a GA4 page_view on every in-app navigation (initial load is tracked by gtag config). */
export function GARouteTracker() {
  const location = useLocation();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const gtag = (window as any).gtag;
    if (typeof gtag !== "function") return;
    // Wait a tick so Helmet can update document.title for the new page.
    const t = setTimeout(() => {
      gtag("event", "page_view", {
        page_path: location.pathname + location.search,
        page_location: window.location.href,
        page_title: document.title,
      });
    }, 300);
    return () => clearTimeout(t);
  }, [location.pathname, location.search]);

  return null;
}
