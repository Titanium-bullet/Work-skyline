import type { SiteCategory } from "./mockData";

/**
 * Mapping of known domains to their category. Covers the sites used by the
 * mock data plus a handful of other popular ones; unknown domains fall back
 * to the heuristic below.
 */
const DOMAIN_CATEGORY: Record<string, SiteCategory> = {
  // dev
  "github.com": "dev",
  "gitlab.com": "dev",
  "stackoverflow.com": "dev",
  "stackexchange.com": "dev",
  "chatgpt.com": "dev",
  "openai.com": "dev",
  "claude.ai": "dev",
  "vercel.com": "dev",
  "netlify.com": "dev",
  "npmjs.com": "dev",
  "developer.mozilla.org": "dev",
  "dev.to": "dev",
  "hashnode.com": "dev",
  "codepen.io": "dev",
  "codesandbox.io": "dev",
  "replit.com": "dev",

  // work
  "figma.com": "work",
  "notion.so": "work",
  "linear.app": "work",
  "gmail.com": "work",
  "docs.google.com": "work",
  "drive.google.com": "work",
  "slack.com": "work",
  "teams.microsoft.com": "work",
  "zoom.us": "work",
  "trello.com": "work",
  "asana.com": "work",
  "jira": "work",
  "confluence": "work",
  "calendar.google.com": "work",
  "outlook.live.com": "work",
  "outlook.office.com": "work",

  // social
  "twitter.com": "social",
  "x.com": "social",
  "reddit.com": "social",
  "linkedin.com": "social",
  "instagram.com": "social",
  "facebook.com": "social",
  "threads.net": "social",
  "mastodon": "social",
  "discord.com": "social",
  "tiktok.com": "social",

  // entertainment
  "youtube.com": "entertainment",
  "spotify.com": "entertainment",
  "netflix.com": "entertainment",
  "twitch.tv": "entertainment",
  "bilibili.com": "entertainment",
  "vimeo.com": "entertainment",
  "soundcloud.com": "entertainment",
  "disneyplus.com": "entertainment",
  "hulu.com": "entertainment",
  "primevideo.com": "entertainment",

  // learning
  "medium.com": "learning",
  "udemy.com": "learning",
  "coursera.org": "learning",
  "edx.org": "learning",
  "khanacademy.org": "learning",
  "duolingo.com": "learning",
  "wikipedia.org": "learning",
  "freecodecamp.org": "learning",
  "pluralsight.com": "learning",

  // news
  "news.ycombinator.com": "news",
  "bloomberg.com": "news",
  "nytimes.com": "news",
  "theguardian.com": "news",
  "bbc.com": "news",
  "bbc.co.uk": "news",
  "reuters.com": "news",
  "techcrunch.com": "news",
  "theverge.com": "news",
  "arstechnica.com": "news",
  "wired.com": "news",
  "economist.com": "news",
  "ft.com": "news",
  "wsj.com": "news",
};

/**
 * Heuristic keyword → category rules, applied to the domain (and its primary
 * label) when no explicit mapping matches. First matching rule wins.
 */
const KEYWORD_RULES: { keywords: string[]; cat: SiteCategory }[] = [
  { keywords: ["git", "code", "dev", "api", "docs.dev", "stack", "lint"], cat: "dev" },
  { keywords: ["mail", "inbox", "docs", "sheet", "doc", "wiki", "office", "task", "kanban"], cat: "work" },
  { keywords: ["chat", "messenger", "social", "tweet", "gram"], cat: "social" },
  { keywords: ["play", "tube", "video", "stream", "tv", "movie", "music", "cast", "watch"], cat: "entertainment" },
  { keywords: ["learn", "course", "academy", "school", "edu", "teach", "tutorial", "lecture"], cat: "learning" },
  { keywords: ["news", "blog", "press", "times", "post", "herald", "daily", "magazine", "wire"], cat: "news" },
];

export function inferCategory(domain: string): SiteCategory {
  const d = domain.toLowerCase();
  if (DOMAIN_CATEGORY[d]) return DOMAIN_CATEGORY[d];

  // strip subdomain and try again (e.g. mail.google.com → google.com)
  const parts = d.split(".");
  if (parts.length > 2) {
    const root = parts.slice(-2).join(".");
    if (DOMAIN_CATEGORY[root]) return DOMAIN_CATEGORY[root];
    // also try the last 3 parts for country TLDs like co.uk
    if (parts.length > 3) {
      const root3 = parts.slice(-3).join(".");
      if (DOMAIN_CATEGORY[root3]) return DOMAIN_CATEGORY[root3];
    }
  }

  for (const rule of KEYWORD_RULES) {
    if (rule.keywords.some((k) => d.includes(k))) return rule.cat;
  }

  return "work"; // sensible default — most time-on-page is work-ish
}

/**
 * Turn a raw domain into a friendly display name, e.g.
 *   "github.com"            → "GitHub"
 *   "mail.google.com"       → "Google"
 *   "news.ycombinator.com"  → "Ycombinator"
 */
export function inferName(domain: string): string {
  const parts = domain.toLowerCase().split(".");
  // pick the registrable label: drop common prefixes/suffixes
  const drop = new Set(["www", "com", "net", "org", "io", "co", "app", "dev", "ai", "so", "uk", "us"]);
  const candidates = parts.filter((p) => !drop.has(p));
  const label = candidates[candidates.length - 1] ?? parts[0];

  // title-case, collapse multiple dashes/dots
  return label
    .replace(/[-_.]/g, " ")
    .replace(/\b\w/g, (m) => m.toUpperCase())
    .trim();
}
