import { describe, expect, it } from "vitest";
import middleware from "../../middleware";
import toolsSitemapHandler from "../../api/sitemap-tools.xml.js";

describe("retired social downloader pages", () => {
  it.each([
    "/tools/instagram-video-downloader",
    "/tools/youtube-shorts-downloader",
  ])("returns a permanent 410 for %s without loading the app shell", async (path) => {
    const response = await middleware(new Request(`https://www.thebulletinbriefs.in${path}`));

    expect(response?.status).toBe(410);
    expect(response?.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(await response?.text()).not.toContain("adsbygoogle");
  });

  it("redirects the retired video hub to the tools directory", async () => {
    const response = await middleware(
      new Request("https://www.thebulletinbriefs.in/tools/video-tools/"),
    );

    expect(response?.status).toBe(301);
    expect(response?.headers.get("Location")).toBe("https://www.thebulletinbriefs.in/tools");
  });

  it("omits retired URLs while keeping student tools in the tools sitemap", async () => {
    const res = {
      headers: {} as Record<string, string>,
      statusCode: 0,
      body: "",
      setHeader(name: string, value: string) {
        this.headers[name] = value;
      },
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      send(body: string) {
        this.body = body;
        return this;
      },
      json(body: unknown) {
        this.body = JSON.stringify(body);
        return this;
      },
    };

    await toolsSitemapHandler({ method: "GET" }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).not.toContain("/tools/instagram-video-downloader");
    expect(res.body).not.toContain("/tools/youtube-shorts-downloader");
    expect(res.body).not.toContain("/tools/video-tools");
    expect(res.body).toContain("/tools/image-resizer");
    expect(res.body).toContain("/calculators/exam-age-eligibility-calculator");
  });
});