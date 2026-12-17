import { describe, it, expect } from "vitest";
import { inferCategory, inferName, splitHost } from "./categories";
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

  it("resolves a subdomain to its registrable root when the root is mapped", () => {
    expect(inferCategory("docs.google.com")).toBe("work"); // mapped in its own right
    expect(inferCategory("www.notion.so")).toBe("work"); // "www." dropped, then mapped directly
    expect(inferCategory("team-acme.notion.so")).toBe("work"); // through the root, notion.so
    // "news" is not the default, so this can only come from the root lookup.
    expect(inferCategory("xyz.bloomberg.com")).toBe("news");
    // A keyword on the host outranks the root: "stack" is a dev word.
    expect(inferCategory("pt.stackoverflow.com")).toBe("dev");
  });

  it("applies keyword heuristics for unknown domains", () => {
    expect(inferCategory("myplay.example.com")).toBe("entertainment");
    expect(inferCategory("learnanything.org")).toBe("learning");
    expect(inferCategory("dailynews.io")).toBe("news");
    expect(inferCategory("blog.example.org")).toBe("news"); // "blog" keyword — not the default
  });

  it("matches generic keywords only as whole words", () => {
    // Substring matching used to misfile all of these.
    expect(inferCategory("capitalone.com")).toBe("work"); // contains "api"
    expect(inferCategory("grammarly.com")).toBe("work"); // contains "gram"
    expect(inferCategory("deviantart.com")).toBe("work"); // starts with "dev"
    expect(inferCategory("streamlit.io")).toBe("work"); // starts with "stream"
  });

  it("recognises brand and role words wherever they sit in the host", () => {
    expect(inferCategory("github.localhost")).toBe("dev"); // dev mirror of a known site
    expect(inferCategory("developer.android.com")).toBe("dev");
    expect(inferCategory("user.github.io")).toBe("dev");
  });

  it("lets the host's own words beat the parent site", () => {
    // 163.com is a news portal, but its music subdomain is entertainment.
    expect(inferCategory("163.com")).toBe("news");
    expect(inferCategory("music.163.com")).toBe("entertainment");
    expect(inferCategory("mail.qq.com")).toBe("work");
  });

  it("knows the mainstream non-Western sites and web apps", () => {
    const cases: [string, SiteCategory][] = [
      ["zhihu.com", "social"],
      ["weibo.com", "social"],
      ["xiaohongshu.com", "social"],
      ["web.whatsapp.com", "social"],
      ["web.telegram.org", "social"],
      ["douyin.com", "entertainment"],
      ["www.bilibili.com", "entertainment"],
    ];
    for (const [domain, expected] of cases) {
      expect(inferCategory(domain), `category for ${domain}`).toBe(expected);
    }
  });

  it("reads hosts under two-level suffixes", () => {
    expect(inferCategory("www.bbc.co.uk")).toBe("news");
    expect(inferCategory("something.bbc.co.uk")).toBe("news");
  });

  it("falls back to 'work' for completely unknown domains", () => {
    expect(inferCategory("random-site-xyz.io")).toBe("work");
    expect(inferCategory("totally-unknown-123.net")).toBe("work");
    expect(inferCategory("localhost")).toBe("work");
    expect(inferCategory("127.0.0.1")).toBe("work");
  });
});

describe("splitHost", () => {
  it("separates the registrable site from its subdomain", () => {
    expect(splitHost("github.com")).toEqual({ site: "github.com", label: "github", sub: "" });
    expect(splitHost("docs.google.com")).toEqual({ site: "google.com", label: "google", sub: "docs" });
    expect(splitHost("team.acme.example.com")).toEqual({ site: "example.com", label: "example", sub: "acme" });
    expect(splitHost("localhost")).toEqual({ site: "localhost", label: "localhost", sub: "" });
  });

  it("treats a country code plus a second-level label as one suffix", () => {
    expect(splitHost("www.rakuten.co.jp")).toEqual({ site: "rakuten.co.jp", label: "rakuten", sub: "www" });
    expect(splitHost("abc.com.au")).toEqual({ site: "abc.com.au", label: "abc", sub: "" });
    expect(splitHost("something.google.co.uk")).toEqual({ site: "google.co.uk", label: "google", sub: "something" });
  });
});

describe("inferName", () => {
  it("uses the proper brand names of well-known hosts", () => {
    expect(inferName("github.com")).toBe("GitHub");
    expect(inferName("youtube.com")).toBe("YouTube");
    expect(inferName("stackoverflow.com")).toBe("Stack Overflow");
    expect(inferName("chatgpt.com")).toBe("ChatGPT");
    expect(inferName("openai.com")).toBe("OpenAI");
    expect(inferName("news.ycombinator.com")).toBe("Hacker News");
    expect(inferName("mail.google.com")).toBe("Gmail");
    expect(inferName("docs.google.com")).toBe("Google Docs");
  });

  it("turns an unknown domain into a friendly, title-cased label", () => {
    expect(inferName("www.example.com")).toBe("Example");
    expect(inferName("my-cool-site.io")).toBe("My Cool Site");
    expect(inferName("figma.com")).toBe("Figma");
  });

  it("keeps a meaningful subdomain so same-site towers stay distinct", () => {
    expect(inferName("translate.google.com")).toBe("Google (translate)");
    expect(inferName("zh.wikipedia.org")).toBe("Wikipedia (zh)");
  });

  it("drops subdomains that carry no meaning", () => {
    expect(inferName("www.example.com")).toBe("Example");
    expect(inferName("app.slack.com")).toBe("Slack");
    expect(inferName("m.reddit.com")).toBe("Reddit");
  });

  it("reads the registrable label out of two-level suffixes", () => {
    expect(inferName("www.rakuten.co.jp")).toBe("Rakuten");
    expect(inferName("mercadolivre.com.br")).toBe("Mercadolivre");
    expect(inferName("abc.com.au")).toBe("Abc");
    expect(inferName("foo.org.uk")).toBe("Foo");
  });

  it("handles local and single-label hosts without crashing", () => {
    expect(inferName("localhost")).toBe("Localhost");
    expect(inferName("intranet")).toBe("Intranet");
    expect(inferName("192.168.1.10")).toBe("192.168.1.10");
    expect(inferName("[::1]")).toBe("[::1]");
  });
});
