import { describe, it, expect } from "vitest";
import { inferCategory, inferName } from "./categories";
import type { SiteCategory } from "./mockData";

describe("inferCategory", () => {
  it("maps well-known domains to their category", () => {
    const cases: [string, SiteCategory][] = [
      ["github.com", "dev"],
      ["stackoverflow.com", "dev"],
      ["chatgpt.com", "dev"],
      ["figma.com", "work"],
      ["gmail.com", "work"],
      ["youtube.com", "entertainment"],
      ["spotify.com", "entertainment"],
      ["twitter.com", "social"],
      ["reddit.com", "social"],
      ["medium.com", "learning"],
      ["udemy.com", "learning"],
      ["news.ycombinator.com", "news"],
      ["bloomberg.com", "news"],
    ];
    for (const [domain, expected] of cases) {
      expect(inferCategory(domain), `category for ${domain}`).toBe(expected);
    }
  });

  it("strips the www. prefix and is case-insensitive", () => {
    expect(inferCategory("www.github.com")).toBe("dev");
    expect(inferCategory("WWW.GITHUB.COM")).toBe("dev");
    expect(inferCategory("WwW.YouTube.Com")).toBe("entertainment");
  });

  it("resolves a subdomain to its registrable root when mapped", () => {
    // docs.google.com is mapped directly, but www.notion.so relies on the
    // subdomain → root fallback to hit "notion.so".
    expect(inferCategory("docs.google.com")).toBe("work");
    expect(inferCategory("www.notion.so")).toBe("work");
  });

  it("applies keyword heuristics for unknown domains", () => {
    expect(inferCategory("myplay.example.com")).toBe("entertainment");
    expect(inferCategory("learnanything.org")).toBe("learning");
    expect(inferCategory("dailynews.io")).toBe("news");
    expect(inferCategory("mail.google.com")).toBe("work"); // "mail" keyword
  });

  it("falls back to 'work' for completely unknown domains", () => {
    expect(inferCategory("random-site-xyz.io")).toBe("work");
    expect(inferCategory("totally-unknown-123.net")).toBe("work");
  });
});

describe("inferName", () => {
  it("turns a domain into a friendly, title-cased label", () => {
    expect(inferName("github.com")).toBe("Github");
    expect(inferName("www.example.com")).toBe("Example");
    expect(inferName("mail.google.com")).toBe("Google");
    expect(inferName("news.ycombinator.com")).toBe("Ycombinator");
    expect(inferName("stackoverflow.com")).toBe("Stackoverflow");
  });

  it("handles single-label hosts without crashing", () => {
    expect(inferName("localhost")).toBe("Localhost");
  });
});
