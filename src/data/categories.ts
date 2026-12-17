import type { SiteCategory } from "./mockData";

/**
 * Mapping of known hosts to their category. Covers the sites used by the
 * mock data plus a handful of other popular ones; unknown hosts fall back to
 * the heuristics below.
 */
const DOMAIN_CATEGORY: Record<string, SiteCategory> = {
  // dev
  "github.com": "dev",
  "gitlab.com": "dev",
  "bitbucket.org": "dev",
  "github.io": "dev", // project pages / docs hosted on GitHub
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
  "docker.com": "dev",
  "postman.com": "dev",
  "digitalocean.com": "dev",
  "visualstudio.com": "dev",
  "console.cloud.google.com": "dev",
  "cloud.google.com": "dev",
  "portal.azure.com": "dev",
  "aws.amazon.com": "dev",

  // work
  "figma.com": "work",
  "notion.so": "work",
  "notion.site": "work",
  "linear.app": "work",
  "atlassian.com": "work",
  "gmail.com": "work",
  "mail.google.com": "work",
  "docs.google.com": "work",
  "drive.google.com": "work",
  "calendar.google.com": "work",
  "meet.google.com": "work",
  "chat.google.com": "work",
  "slack.com": "work",
  "teams.microsoft.com": "work",
  "zoom.us": "work",

  // social
  "twitter.com": "social",
  "x.com": "social",
  "reddit.com": "social",
  "linkedin.com": "social",
  "instagram.com": "social",
  "facebook.com": "social",
  "threads.net": "social",
  "discord.com": "social",
  "tiktok.com": "social",
  "whatsapp.com": "social",
  "telegram.org": "social",
  "t.me": "social",
  "mastodon.social": "social",
  "bsky.app": "social",
  "pinterest.com": "social",
  "quora.com": "social",
  "zhihu.com": "social",
  "weibo.com": "social",
  "xiaohongshu.com": "social",
  "weixin.qq.com": "social",

  // entertainment
  "youtube.com": "entertainment",
  "youtu.be": "entertainment",
  "spotify.com": "entertainment",
  "netflix.com": "entertainment",
  "twitch.tv": "entertainment",
  "bilibili.com": "entertainment",
  "douyin.com": "entertainment",
  "iqiyi.com": "entertainment",
  "youku.com": "entertainment",
  "vimeo.com": "entertainment",
  "soundcloud.com": "entertainment",
  "disneyplus.com": "entertainment",
  "hulu.com": "entertainment",
  "primevideo.com": "entertainment",
  "steampowered.com": "entertainment",
  "imdb.com": "entertainment",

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
  "arxiv.org": "learning",
  "scholar.google.com": "learning",
  "leetcode.com": "learning",
  "w3schools.com": "learning",

  // news
  "news.ycombinator.com": "news",
  "bloomberg.com": "news",
  "nytimes.com": "news",
  "theguardian.com": "news",
  "bbc.com": "news",
  "bbc.co.uk": "news",
  "cnn.com": "news",
  "reuters.com": "news",
  "techcrunch.com": "news",
  "theverge.com": "news",
  "arstechnica.com": "news",
  "wired.com": "news",
  "economist.com": "news",
  "ft.com": "news",
  "wsj.com": "news",
  "163.com": "news",
};

/**
 * Proper display names for hosts where title-casing the domain falls short —
 * brand casing ("GitHub", not "Github"), multi-word names, and products that
 * live on a subdomain ("mail.google.com" → "Gmail").
 */
const DOMAIN_NAME: Record<string, string> = {
  "github.com": "GitHub",
  "gitlab.com": "GitLab",
  "stackoverflow.com": "Stack Overflow",
  "chatgpt.com": "ChatGPT",
  "openai.com": "OpenAI",
  "developer.mozilla.org": "MDN",
  "dev.to": "DEV",
  "codepen.io": "CodePen",
  "postman.com": "Postman",
  "youtube.com": "YouTube",
  "youtu.be": "YouTube",
  "twitter.com": "Twitter / X",
  "x.com": "X",
  "linkedin.com": "LinkedIn",
  "tiktok.com": "TikTok",
  "instagram.com": "Instagram",
  "facebook.com": "Facebook",
  "news.ycombinator.com": "Hacker News",
  "bloomberg.com": "Bloomberg",
  "nytimes.com": "The New York Times",
  "bbc.com": "BBC",
  "bbc.co.uk": "BBC",
  "cnn.com": "CNN",
  "techcrunch.com": "TechCrunch",
  "theverge.com": "The Verge",
  "arstechnica.com": "Ars Technica",
  "wikipedia.org": "Wikipedia",
  "freecodecamp.org": "freeCodeCamp",
  "khanacademy.org": "Khan Academy",
  "mail.google.com": "Gmail",
  "docs.google.com": "Google Docs",
  "drive.google.com": "Google Drive",
  "calendar.google.com": "Google Calendar",
  "meet.google.com": "Google Meet",
  "chat.google.com": "Google Chat",
  "teams.microsoft.com": "Microsoft Teams",
  "outlook.live.com": "Outlook",
  "outlook.office.com": "Outlook",
  "disneyplus.com": "Disney+",
  "primevideo.com": "Prime Video",
  "web.whatsapp.com": "WhatsApp",
  "whatsapp.com": "WhatsApp",
  "web.telegram.org": "Telegram",
  "telegram.org": "Telegram",
  "weixin.qq.com": "WeChat",
  "mail.qq.com": "QQ Mail",
};

/**
 * Heuristic keyword → category rules, applied to the words of a host's labels
 * when no explicit mapping matches. `whole` only matches a complete word — for
 * short, generic keywords where a substring match misfires constantly
 * ("capitalone" contains "api", "grammarly" contains "gram", "deviantart"
 * starts with "dev"). `affix` additionally matches words that start or end
 * with the keyword ("learnanything", "dailynews", "myplay"). First rule with a
 * hit wins.
 */
const KEYWORD_RULES: { whole: string[]; affix: string[]; cat: SiteCategory }[] = [
  { cat: "dev",           whole: ["git", "github", "gitlab", "code", "dev", "api", "stack", "lint", "npm", "developer", "developers"], affix: ["code", "stack"] },
  { cat: "work",          whole: ["mail", "inbox", "docs", "sheet", "doc", "wiki", "office", "task", "kanban", "jira", "confluence"], affix: ["kanban"] },
  { cat: "social",        whole: ["chat", "messenger", "social", "tweet", "gram"], affix: [] },
  { cat: "entertainment", whole: ["play", "tube", "video", "stream", "tv", "movie", "music", "cast", "watch", "anime", "game"], affix: ["tube", "video", "movie", "music", "play"] },
  { cat: "learning",      whole: ["learn", "course", "academy", "school", "edu", "teach", "tutorial", "lecture", "study"], affix: ["learn", "course", "academy", "tutorial", "school"] },
  { cat: "news",          whole: ["news", "blog", "press", "times", "post", "herald", "daily", "magazine", "wire"], affix: ["news", "herald", "magazine"] },
];

/** Subdomains that carry no meaning of their own and are dropped from names. */
const TRIVIAL_SUB = new Set(["www", "m", "mobile", "app", "web", "home", "login", "auth", "accounts", "secure", "static", "cdn", "assets", "old", "new"]);

/** Second-level labels under which the registrable name sits one label deeper. */
const SECOND_LEVEL = new Set(["com", "co", "org", "net", "gov", "edu", "ac", "go", "ne", "or", "mil"]);

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/**
 * Splits a hostname into the registrable site and the subdomain directly
 * under it, e.g. "docs.google.com" → { site: "google.com", label: "google",
 * sub: "docs" } and "www.rakuten.co.jp" → { site: "rakuten.co.jp", label:
 * "rakuten", sub: "www" }. Without a public-suffix list this is a heuristic:
 * the last label is the TLD, and a second-level label under a short country
 * code ("co.uk", "com.au") counts as two.
 */
export function splitHost(host: string): { site: string; label: string; sub: string } {
  const labels = host.split(".").filter(Boolean);
  const n = labels.length;
  const tld = labels[n - 1] ?? host;
  const twoLevelTld = n >= 3 && tld.length <= 3 && SECOND_LEVEL.has(labels[n - 2]);
  const start = Math.max(0, n - (twoLevelTld ? 3 : 2));
  return {
    site: labels.slice(start).join("."), // "notion.so", "rakuten.co.jp"
    label: labels[start] ?? host,        // "notion", "rakuten"
    sub: labels[start - 1] ?? "",        // "team-acme", "www"
  };
}

/** The words of a host: labels split again on dashes and underscores. */
function words(host: string): string[] {
  return host.split(/[.\-_]+/).filter(Boolean);
}

function keywordHit(host: string): SiteCategory | null {
  const ws = words(host);
  for (const rule of KEYWORD_RULES) {
    const hit = ws.some((w) => rule.whole.includes(w) || rule.affix.some((k) => w.startsWith(k) || w.endsWith(k)));
    if (hit) return rule.cat;
  }
  return null;
}

export function inferCategory(domain: string): SiteCategory {
  const d = domain.toLowerCase().replace(/^www\./, "");
  if (DOMAIN_CATEGORY[d]) return DOMAIN_CATEGORY[d];

  // The host's own words are the most specific signal (music.163.com is
  // entertainment even though 163.com is a news portal).
  const byWord = keywordHit(d);
  if (byWord) return byWord;

  // Fall back to the registrable site (team-acme.notion.so → notion.so)
  const { site } = splitHost(d);
  if (site !== d && DOMAIN_CATEGORY[site]) return DOMAIN_CATEGORY[site];

  return "work"; // sensible default — most time-on-page is work-ish
}

/**
 * Turn a raw domain into a friendly display name, e.g.
 *   "github.com"            → "GitHub"
 *   "mail.google.com"       → "Gmail"
 *   "www.rakuten.co.jp"     → "Rakuten"
 *   "team-acme.notion.so"   → "Notion (team-acme)"
 */
export function inferName(domain: string): string {
  const d = domain.toLowerCase().replace(/^www\./, "");
  if (IPV4.test(d) || d.includes(":")) return d; // bare IP addresses (v4 / v6)
  if (DOMAIN_NAME[d]) return DOMAIN_NAME[d];

  const { label, sub } = splitHost(d);
  const base = label
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (m) => m.toUpperCase())
    .trim();

  // A meaningful subdomain tells apart towers that share one site, such as
  // per-workspace Notion pages or one Wikipedia per language.
  if (sub && !TRIVIAL_SUB.has(sub)) return `${base} (${sub})`;
  return base;
}
