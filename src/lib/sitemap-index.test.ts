import { describe, expect, it } from "vitest";
import sitemapIndexHandler from "../../api/sitemap-index.xml.js";

describe("sitemap index", () => {
  it("omits generated lastmod values from child sitemap entries", async () => {
    const response = {
      statusCode: 0,
      body: "",
      setHeader: () => undefined,
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      send(xml: string) {
        this.body = xml;
        return this;
      },
      json(value: unknown) {
        this.body = JSON.stringify(value);
        return this;
      },
    };

    await sitemapIndexHandler({ method: "GET" }, response);

    expect(response.statusCode).toBe(200);
    expect(response.body).toContain("https://www.thebulletinbriefs.in/sitemap.xml");
    expect(response.body).not.toContain("<lastmod>");
  });
});