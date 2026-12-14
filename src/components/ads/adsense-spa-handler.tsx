import { useEffect, useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";

declare global {
  interface Window {
    adsbygoogle: unknown[] & { pause_ad_requests?: number };
  }
}

const AD_SCRIPT_ID = "editorial-adsense-loader";
const AD_SCRIPT_URL = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8705825692661561";
export const AD_CONTENT_DELAY_MS = 3000;

/** URL eligibility alone is insufficient: a page must also register ready content. */
export const isAdContentRoute = (pathname: string) => {
  const path = pathname.replace(/\/+$/, "") || "/";
  const parts = path.split("/").filter(Boolean);
  const slug = /^[a-z0-9][a-z0-9-]*$/;
  if (!parts.every((part) => slug.test(part))) return false;
  if (["tools", "calculators", "private-jobs", "admin", "auth"].includes(parts[0])) return false;
  if (parts[0] === "article") return parts.length === 2;
  if (parts[0] === "category") {
    return parts.length === 2 || (parts.length === 4 && parts[2] === "page" && /^[1-9]\d*$/.test(parts[3]));
  }
  if (parts[0] === "jobs") return parts.length === 3 && parts[1] === "previous-year-papers";
  if (parts[0] === "government-exams") return parts.length === 2;
  if (parts[0] === "web3forindia") {
    if (["dashboard", "playground", "snippet", "learning-path", "verify", "about"].includes(parts[1])) return false;
    return parts.length >= 1 && parts.length <= 3;
  }
  // CategoryPage also serves /:parentSlug/:childSlug; only its populated list
  // may register readiness, so arbitrary two-segment URLs remain paused.
  return parts.length === 2 || (parts.length === 4 && parts[2] === "page" && /^[1-9]\d*$/.test(parts[3]));
};

export const shouldPauseForEmptySearch = (
  isOpen: boolean,
  query: string,
  isLoading: boolean,
  resultCount: number | undefined,
) => isOpen && Boolean(query.trim()) && !isLoading && resultCount === 0;

let manualPauses = 0;
let activeVisit = "";
let routeAllowed = false;
let gateOpen = false;
const readyContent = new Map<symbol, string>();
let updateLoader: (() => void) | undefined;
const hasContent = () => [...readyContent.values()].includes(activeVisit);

const sync = () => {
  const queue = (window.adsbygoogle = window.adsbygoogle || []) as Window["adsbygoogle"];
  queue.pause_ad_requests = manualPauses > 0 || !routeAllowed || !hasContent() || !gateOpen ? 1 : 0;
};

/** Register only a successfully rendered, nonempty primary editorial view. */
export const useAdContentReady = (ready: boolean) => {
  const location = useLocation();
  const visit = `${location.key}:${location.pathname}`;
  useLayoutEffect(() => {
    if (!ready) return;
    const token = Symbol("editorial-content");
    readyContent.set(token, visit);
    sync();
    updateLoader?.();
    return () => {
      readyContent.delete(token);
      sync();
      updateLoader?.();
    };
  }, [ready, visit]);
};

/** Private/AI views and zero-result search continue to override eligibility. */
export const useAdPause = (paused: boolean) => {
  useLayoutEffect(() => {
    if (!paused) return;
    manualPauses += 1;
    sync();
    updateLoader?.();
    return () => {
      manualPauses = Math.max(0, manualPauses - 1);
      sync();
      updateLoader?.();
    };
  }, [paused]);
};

/**
 * Load once, only after primary content and interaction OR a content-ready delay.
 * Never push empty manual units. A loaded third-party script cannot be unloaded;
 * navigation to ineligible/unready views pauses its future ad requests instead.
 */
export const AdSenseSPAHandler = () => {
  const location = useLocation();
  useLayoutEffect(() => {
    activeVisit = `${location.key}:${location.pathname}`;
    routeAllowed = isAdContentRoute(location.pathname);
    gateOpen = false;
    sync();
    return () => {
      routeAllowed = false;
      gateOpen = false;
      sync();
    };
  }, [location.key, location.pathname]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const events = ["pointerdown", "keydown", "touchstart", "wheel", "scroll"] as const;
    const eligible = () => routeAllowed && hasContent() && manualPauses === 0;
    const cancel = () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      events.forEach((event) => window.removeEventListener(event, onInteraction));
    };
    const activate = () => {
      if (!eligible()) return;
      cancel();
      gateOpen = true;
      sync();
      if (!document.getElementById(AD_SCRIPT_ID)) {
        const script = document.createElement("script");
        script.id = AD_SCRIPT_ID;
        script.async = true;
        script.crossOrigin = "anonymous";
        script.src = AD_SCRIPT_URL;
        script.addEventListener("load", sync, { once: true });
        document.head.appendChild(script);
      }
    };
    function onInteraction(event: Event) {
      if (event.isTrusted) activate();
    }
    const evaluate = () => {
      sync();
      if (!eligible()) {
        cancel();
        gateOpen = false;
        sync();
      } else if (!gateOpen && timer === undefined) {
        events.forEach((event) => window.addEventListener(event, onInteraction, { passive: true }));
        timer = setTimeout(activate, AD_CONTENT_DELAY_MS);
      }
    };
    updateLoader = evaluate;
    evaluate();
    return () => {
      updateLoader = undefined;
      cancel();
    };
  }, [location.key, location.pathname]);
  return null;
};
