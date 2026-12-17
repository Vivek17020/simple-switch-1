import { describe, expect, it } from "vitest";
import { isCrawler, renderArticleHtml, safeArticleBody } from "./crawler-html";

const canonical = "https://www.thebulletinbriefs.in/article/ssc-mts-cut-off";
const article = {
  slug: "ssc-mts-cut-off",
  title: 'SSC MTS Cut Off 2026 "Expected"',
  meta_title: "SSC MTS Cut Off 2026: State-Wise",
  meta_description: "State-wise SSC MTS cut off marks.",
  excerpt: "Excerpt text",
  content: '<h2>Category-wise cut off</h2><p onclick="x()">UR: 82 marks</p><script>alert(1)</script>',
  image_url: "https://cdn.example.com/mts.jpg",
  author: "Desk",
  published_at: "2026-11-01T05:00:00Z",
  tags: ["ssc mts"],
};

const count = (html: string, re: RegExp) => (html.match(re) || []).length;

describe("isCrawler", () => {
  it("recognises search and share bots but not readers", () => {
    expect(isCrawler("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(true);
    expect(isCrawler("Mozilla/5.0 (compatible; bingbot/2.0)")).toBe(true);
    expect(isCrawler("WhatsApp/2.23")).toBe(true);
    expect(isCrawler("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1")).toBe(false);
    expect(isCrawler(null)).toBe(false);
  });
});

describe("renderArticleHtml", () => {
  const html = renderArticleHtml(article, canonical) as string;

  it("builds a standalone document with the article's title, description and canonical", () => {
    expect(html).toContain("<title>SSC MTS Cut Off 2026: State-Wise | TheBulletinBriefs</title>");
    expect(count(html, /<title>/g)).toBe(1);
    expect(html).toContain('name="description" content="State-wise SSC MTS cut off marks."');
    expect(count(html, /name="description"/g)).toBe(1);
    expect(html).toContain(`<link rel="canonical" href="${canonical}" />`);
    expect(count(html, /rel="canonical"/g)).toBe(1);
  });

  it("matches the share tags to the article and drops the homepage ones", () => {
    expect(html).toContain('property="og:title" content="SSC MTS Cut Off 2026: State-Wise | TheBulletinBriefs"');
    expect(html).toContain(`property="og:url" content="${canonical}"`);
    expect(html).toContain('property="og:image" content="https://cdn.example.com/mts.jpg"');
    expect(html).toContain('property="og:type" content="article"');
    expect(count(html, /property="og:url"/g)).toBe(1);
    expect(html).not.toContain("Student News Portal");
  });

  it("includes the article text and removes anything executable from it", () => {
    expect(html).toContain("<h1>SSC MTS Cut Off 2026 &quot;Expected&quot;</h1>");
    expect(html).toContain("<h2>Category-wise cut off</h2><p>UR: 82 marks</p>");
    expect(html).not.toContain("alert(1)");
    expect(html).not.toContain('type="module"');
    expect(html).toContain('<div id="root"><main><article>');
  });

  it("falls back to title, excerpt and the default image", () => {
    const bare = renderArticleHtml(
      { slug: "a", title: "Plain title", excerpt: "Plain excerpt", content: "<p>Body</p>" },
      canonical,
    ) as string;
    expect(bare).toContain("<title>Plain title | TheBulletinBriefs</title>");
    expect(bare).toContain('name="description" content="Plain excerpt"');
    expect(bare).toContain('property="og:image" content="https://www.thebulletinbriefs.in/og-image.jpg"');
  });

  it("rejects incomplete article records", () => {
    expect(renderArticleHtml({ slug: "", title: "" }, canonical)).toBeNull();
  });
});

describe("article author for crawlers", () => {
  const profile = {
    username: "aarav-m",
    full_name: "Aarav M.",
    job_title: "Policy & Governance Analyst",
    author_bio: "Aarav M. has experience in Indian public policy.",
    linkedin_url: null,
  };
  const jsonLd = (html: string) =>
    JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]);

  it("describes a profiled author as a Person linked to their author page", () => {
    const html = renderArticleHtml(article, canonical, profile) as string;
    expect(jsonLd(html).author).toEqual({
      "@type": "Person",
      "@id": "https://www.thebulletinbriefs.in/author/aarav-m#person",
      name: "Aarav M.",
      url: "https://www.thebulletinbriefs.in/author/aarav-m",
      jobTitle: "Policy & Governance Analyst",
      description: "Aarav M. has experience in Indian public policy.",
      worksFor: { "@type": "Organization", name: "TheBulletinBriefs", url: "https://www.thebulletinbriefs.in" },
    });
    expect(html).toContain(
      'By <a rel="author" href="https://www.thebulletinbriefs.in/author/aarav-m">Aarav M.</a>, Policy &amp; Governance Analyst',
    );
  });

  it("adds no title, bio or profile link for an author without a profile", () => {
    const html = renderArticleHtml(article, canonical) as string;
    expect(jsonLd(html).author).toEqual({ "@type": "Person", name: "Desk" });
    expect(html).toContain("<p>By Desk · ");
    expect(html).not.toContain('rel="author"');
  });

  it("lists LinkedIn only when the profile has an https link", () => {
    const withLink = renderArticleHtml(article, canonical, {
      ...profile,
      linkedin_url: "https://www.linkedin.com/in/example/",
    }) as string;
    expect(jsonLd(withLink).author.sameAs).toEqual(["https://www.linkedin.com/in/example/"]);
  });
});

describe("safeArticleBody", () => {
  it("drops inline binary images and script links", () => {
    const out = safeArticleBody('<img src="data:image/png;base64,AAAA"><a href="javascript:x()">t</a><p>ok</p>');
    expect(out).toBe('<a href="#">t</a><p>ok</p>');
  });
});
