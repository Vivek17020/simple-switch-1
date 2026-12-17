import { afterEach, describe, expect, it, vi } from "vitest";
import middleware from "../../middleware";

class TestResponse {
  status: number;
  headers: Record<string, string>;
  body: string | null;

  constructor(body: string | null, init: { status?: number; headers?: Record<string, string> } = {}) {
    this.body = body;
    this.status = init.status ?? 200;
    this.headers = init.headers ?? {};
  }
}

const requestFor = (path: string) =>
  ({ url: `https://www.thebulletinbriefs.in${path}` }) as Request;

const stubPublishedRows = (rows: unknown[]) => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({ ok: true, json: async () => rows }),
  );
  vi.stubGlobal("Response", TestResponse);
};

afterEach(() => vi.unstubAllGlobals());

describe("legacy article and story paths", () => {
  it("returns 410 for an unpublished UPSC article path", async () => {
    stubPublishedRows([]);
    const response = await middleware(requestFor("/upscbriefs/history/missing-guide"));
    expect(response?.status).toBe(410);
  });

  it("preserves a published UPSC article path", async () => {
    stubPublishedRows([
      { categories: { slug: "history", parent: { slug: "upscbriefs" } } },
    ]);
    const response = await middleware(requestFor("/upscbriefs/history/live-guide"));
    expect(response).toBeUndefined();
  });

  it("returns 410 for a missing AMP story path", async () => {
    stubPublishedRows([]);
    const response = await middleware(requestFor("/amp-story/news/retired-story"));
    expect(response?.status).toBe(410);
  });

  it("preserves a published AMP story path", async () => {
    stubPublishedRows([{ slug: "live-story" }]);
    const response = await middleware(requestFor("/amp-story/news/live-story"));
    expect(response).toBeUndefined();
  });
});