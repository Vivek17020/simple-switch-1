import { useLocation } from "react-router-dom";
import { isAdContentRoute } from "@/components/ads/adsense-spa-handler";
import { useEffect, useRef } from "react";

const AD_CLIENT = "ca-pub-8705825692661561";

/**
 * Named ad placements used across the calculator pages.
 * Fill in a real AdSense slot ID to serve a manual unit in that position.
 * While a slot ID is empty the component renders nothing and Google Auto Ads
 * keeps handling the placement — no empty/unfilled containers are shipped.
 */
export const AD_SLOTS: Record<string, string> = {
  "calculator-result": "",
  "calculator-mid": "",
  "calculator-end": "",
};

interface AdSlotProps {
  placement: keyof typeof AD_SLOTS | string;
  className?: string;
  format?: string;
}

export function AdSlot({ placement, className, format = "auto" }: AdSlotProps) {
  const { pathname } = useLocation();
  const allowed = isAdContentRoute(pathname);
  const slotId = AD_SLOTS[placement] ?? "";
  const pushed = useRef(false);

  useEffect(() => {
    if (!allowed || !slotId || pushed.current || window.adsbygoogle?.pause_ad_requests !== 0) return;
    pushed.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // ad blocker / script not loaded
    }
  }, [allowed, slotId]);

  if (!allowed || !slotId) return null;

  return (
    <div className={className}>
      <span className="block text-[10px] uppercase tracking-widest text-muted-foreground/70 mb-1">
        Advertisement
      </span>
      <ins
        className="adsbygoogle block"
        style={{ display: "block" }}
        data-ad-client={AD_CLIENT}
        data-ad-slot={slotId}
        data-ad-format={format}
        data-full-width-responsive="true"
      />
    </div>
  );
}
