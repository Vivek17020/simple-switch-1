import { describe, expect, it } from "vitest";
import { generateArticleStructuredData } from "./seo";

const articleInput = {
  title: "A verified article",
  description: "A factual description.",
  author: "Editorial Desk",
  publishedTime: "2026-12-01T10:00:00Z",
  modifiedTime: "2026-12-02T10:00:00Z",
  url: "https://www.thebulletinbriefs.in/article/verified-article",
};

describe("article structured data graph", () => {
  it("links the article and FAQ entities inside one graph", () => {
    const faqSchema = {
      "@type": "FAQPage",
      mainEntity: [{
        "@type": "Question",
        name: "What is verified?",
        acceptedAnswer: { "@type": "Answer", text: "A supported fact." },
      }],
    };

    const schema = generateArticleStructuredData({ ...articleInput, faqSchema });
    const graph = schema["@graph"];

    expect(graph).toHaveLength(2);
    expect(graph[0]).toMatchObject({
      "@type": "NewsArticle",
      "@id": `${articleInput.url}#article`,
      hasPart: { "@id": `${articleInput.url}#faq` },
    });
    expect(graph[1]).toMatchObject({
      "@type": "FAQPage",
      "@id": `${articleInput.url}#faq`,
      isPartOf: { "@id": `${articleInput.url}#article` },
      mainEntity: faqSchema.mainEntity,
    });
  });

  it("keeps technology articles typed as TechArticle and omits an empty FAQ node", () => {
    const schema = generateArticleStructuredData({
      ...articleInput,
      isTechArticle: true,
      faqSchema: { "@type": "FAQPage", mainEntity: [] },
    });

    expect(schema["@graph"]).toHaveLength(1);
    expect(schema["@graph"][0]).toMatchObject({ "@type": "TechArticle" });
    expect(schema["@graph"][0]).not.toHaveProperty("hasPart");
  });
});