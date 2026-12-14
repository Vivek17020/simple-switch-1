import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AD_CONTENT_DELAY_MS, AdSenseSPAHandler, isAdContentRoute, shouldPauseForEmptySearch, useAdContentReady, useAdPause } from "./adsense-spa-handler";
import NotFound from "@/pages/NotFound";
import { AD_SLOTS, AdSlot } from "@/components/tools/ad-slot";

const script = () => document.getElementById("editorial-adsense-loader");
const advance = (ms = AD_CONTENT_DELAY_MS) => act(() => vi.advanceTimersByTime(ms));
function Content({ ready = true, paused = false }: { ready?: boolean; paused?: boolean }) {
  useAdContentReady(ready);
  useAdPause(paused);
  const navigate = useNavigate();
  return <button onClick={() => navigate("/tools")}>Open tools</button>;
}
function View({ ready = true, paused = false }: { ready?: boolean; paused?: boolean }) {
  return <><AdSenseSPAHandler /><Content ready={ready} paused={paused} /></>;
}
const mount = (path = "/article/example", ready = true, paused = false) => render(
  <MemoryRouter initialEntries={[path]}><View ready={ready} paused={paused} /></MemoryRouter>,
);

afterEach(() => {
  cleanup();
  script()?.remove();
  Reflect.deleteProperty(window, "adsbygoogle");
  vi.useRealTimers();
});

describe("AdSense content guards", () => {
  it("pauses a completed zero-result search", () => {
    expect(shouldPauseForEmptySearch(true, "missing topic", false, 0)).toBe(true);
    expect(shouldPauseForEmptySearch(true, "topic", true, 0)).toBe(false);
    expect(shouldPauseForEmptySearch(true, "topic", false, 1)).toBe(false);
    expect(shouldPauseForEmptySearch(false, "topic", false, 0)).toBe(false);
  });

  it("keeps not-found views paused, including after leaving without eligible content", () => {
    const { unmount } = render(<MemoryRouter><NotFound /></MemoryRouter>);
    expect(window.adsbygoogle.pause_ad_requests).toBe(1);
    unmount();
    expect(window.adsbygoogle.pause_ad_requests).toBe(1);
  });

  it.each(["/article/a", "/category/ai", "/category/ai/page/2", "/technology/ai", "/technology/ai/page/2", "/web3forindia", "/web3forindia/defi", "/web3forindia/defi/a", "/jobs/previous-year-papers/ssc", "/government-exams/ssc"])("allows editorial URL %s", (path) => {
    expect(isAdContentRoute(path)).toBe(true);
  });

  it.each(["/", "/tools", "/tools/merge-pdf", "/calculators/student/gpa-calculator", "/private-jobs/a", "/admin/articles", "/auth", "/web3forindia/dashboard", "/web3forindia/playground", "/web3forindia/verify/code", "/web3forindia/snippet/a", "/web3forindia/about", "/article/a/extra", "/category/ai/page/0"])("never loads on blocked URL %s", (path) => {
    vi.useFakeTimers();
    expect(isAdContentRoute(path)).toBe(false);
    mount(path);
    advance(10000);
    expect(script()).toBeNull();
    expect(window.adsbygoogle.pause_ad_requests).toBe(1);
  });

  it("waits the full delay after content is ready and attaches only once", () => {
    vi.useFakeTimers();
    mount();
    expect(script()).toBeNull();
    advance(AD_CONTENT_DELAY_MS - 1);
    expect(script()).toBeNull();
    advance(1);
    expect(script()?.getAttribute("src")).toContain("adsbygoogle.js?client=ca-pub-8705825692661561");
    expect(window.adsbygoogle.pause_ad_requests).toBe(0);
    advance(10000);
    expect(document.querySelectorAll("#editorial-adsense-loader")).toHaveLength(1);
    expect(window.adsbygoogle).toHaveLength(0);
  });

  it("never loads loading, missing, empty or failed content even on an allowed URL", () => {
    vi.useFakeTimers();
    const { rerender } = mount("/article/missing", false);
    advance(10000);
    expect(script()).toBeNull();
    rerender(<MemoryRouter initialEntries={["/article/missing"]}><View ready /></MemoryRouter>);
    advance(AD_CONTENT_DELAY_MS - 1);
    expect(script()).toBeNull();
    advance(1);
    expect(script()).not.toBeNull();
  });

  it("cancels a pending attachment when content disappears", () => {
    vi.useFakeTimers();
    const { rerender } = mount();
    advance(1000);
    rerender(<MemoryRouter initialEntries={["/article/example"]}><View ready={false} /></MemoryRouter>);
    advance(10000);
    expect(script()).toBeNull();
    expect(window.adsbygoogle.pause_ad_requests).toBe(1);
  });

  it("cancels pending loading when navigating to tools", () => {
    vi.useFakeTimers();
    const view = mount();
    advance(1000);
    fireEvent.click(view.getByRole("button", { name: "Open tools" }));
    advance(10000);
    expect(script()).toBeNull();
    expect(window.adsbygoogle.pause_ad_requests).toBe(1);
  });

  it("pauses an already loaded script when navigating to tools without injecting again", () => {
    vi.useFakeTimers();
    const view = mount();
    advance();
    const loadedScript = script();
    fireEvent.click(view.getByRole("button", { name: "Open tools" }));
    advance(10000);
    expect(window.adsbygoogle.pause_ad_requests).toBe(1);
    expect(script()).toBe(loadedScript);
  });

  it("honors private-view pauses before loading, then waits after the view closes", () => {
    vi.useFakeTimers();
    const { rerender } = mount("/article/example", true, true);
    advance(10000);
    expect(script()).toBeNull();
    rerender(<MemoryRouter initialEntries={["/article/example"]}><View /></MemoryRouter>);
    advance();
    expect(script()).not.toBeNull();
  });

  it("does not treat synthetic interactions as human input", () => {
    vi.useFakeTimers();
    mount();
    fireEvent.pointerDown(window);
    expect(script()).toBeNull();
  });

  it("blocks configured manual units on tools as well", () => {
    AD_SLOTS["calculator-result"] = "123";
    const view = render(<MemoryRouter initialEntries={["/tools/merge-pdf"]}><AdSlot placement="calculator-result" /></MemoryRouter>);
    expect(view.container.querySelector("ins")).toBeNull();
    expect(window.adsbygoogle).toBeUndefined();
    AD_SLOTS["calculator-result"] = "";
  });
});
