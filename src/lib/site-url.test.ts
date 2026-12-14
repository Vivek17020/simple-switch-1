import { describe, expect, it } from "vitest";
import { articleCanonicalUrl, canonicalForPath } from "./site-url";

const SELF = "https://www.thebulletinbriefs.in/article/ssc-gd-syllabus";

describe("articleCanonicalUrl", () => {
  it("falls back to /article/<slug> when nothing is stored", () => {
    expect(articleCanonicalUrl("ssc-gd-syllabus", null)).toBe(SELF);
    expect(articleCanonicalUrl("ssc-gd-syllabus", "  ")).toBe(SELF);
  });

  it("uses a stored canonical that points at this article", () => {
    expect(articleCanonicalUrl("ssc-gd-syllabus", `${SELF}/?utm=x`)).toBe(SELF);
  });

  it("never declares the homepage as canonical", () => {
    expect(articleCanonicalUrl("ssc-gd-syllabus", "https://www.thebulletinbriefs.in/")).toBe(SELF);
    expect(articleCanonicalUrl("ssc-gd-syllabus", "https://www.thebulletinbriefs.in")).toBe(SELF);
  });

  it("rejects another host, non-www, http, another article and junk", () => {
    for (const bad of [
      "https://example.com/article/ssc-gd-syllabus",
      "https://thebulletinbriefs.in/article/ssc-gd-syllabus",
      "http://www.thebulletinbriefs.in/article/ssc-gd-syllabus",
      "https://www.thebulletinbriefs.in/article/other-article",
      "not a url",
    ]) {
      expect(articleCanonicalUrl("ssc-gd-syllabus", bad)).toBe(SELF);
    }
  });
});

describe("canonicalForPath", () => {
  it("builds a www self-reference without query or trailing slash", () => {
    expect(canonicalForPath("/upscbriefs/about/")).toBe("https://www.thebulletinbriefs.in/upscbriefs/about");
    expect(canonicalForPath("/category/jobs?page=2")).toBe("https://www.thebulletinbriefs.in/category/jobs");
    expect(canonicalForPath("/")).toBe("https://www.thebulletinbriefs.in/");
  });
});
