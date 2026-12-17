export type SiteCategory = "work" | "dev" | "social" | "entertainment" | "learning" | "news";
export type BuildingStyle = "box" | "stepped" | "cylinder" | "twin" | "tapered" | "lshape" | "house";

/**
 * Sites below this many minutes are rendered as low-rise houses instead of
 * short towers, so the skyline reads with a clear downtown vs. outskirts feel.
 */
export const HOUSE_THRESHOLD = 40;

export interface SiteData {
  id: string;
  domain: string;
  name: string;
  minutes: number;
  visits: number;
  category: SiteCategory;
  lastVisit: string;
  /**
   * Where the site was last served from — scheme, host and port — so it is
   * reopened exactly there. Absent for the demo's sample sites.
   */
  url?: string;
  buildingStyle: BuildingStyle;
  /** Peak usage hour "HH:00"; absent only when no visit was recorded today. */
  peakHour?: string;
  /** Time spent per hour of the day, in minutes (24 buckets, local time). */
  hourly?: number[];
}

/**
 * The landmark's figures for the day. Everything under titanium-bullet.github.io
 * and *.titanium-bullet.workers.dev counts as one site — the same numbers any
 * tower has, and no breakdown by host or page. The landmark opens like any
 * other tower; its panel's "Open" is the portal to the studio's blog.
 */
export interface StudioSummary {
  minutes: number;
  visits: number;
  /** Time spent per hour of the day, in minutes (24 buckets, local time). */
  hourly: number[];
  /** Peak usage hour "HH:00"; absent only when no visit was recorded today. */
  peakHour?: string;
}

/**
 * The style a site is actually drawn as: anything under the house threshold
 * becomes a house regardless of its assigned style. Both the renderer and the
 * detail panel read this, so the label always matches the tower on screen.
 */
export function displayStyle(site: SiteData): BuildingStyle {
  return site.minutes < HOUSE_THRESHOLD ? "house" : site.buildingStyle;
}

export const CATEGORY_META: Record<
  SiteCategory,
  { label: string; color: string; emissive: string; accent: string }
> = {
  work:          { label: "Work",          color: "#3b82f6", emissive: "#60a5fa", accent: "#93c5fd" },
  dev:           { label: "Dev",           color: "#8b5cf6", emissive: "#a78bfa", accent: "#c4b5fd" },
  social:        { label: "Social",        color: "#f97316", emissive: "#fb923c", accent: "#fdba74" },
  entertainment: { label: "Entertainment", color: "#ec4899", emissive: "#f472b6", accent: "#f9a8d4" },
  learning:      { label: "Learning",      color: "#10b981", emissive: "#34d399", accent: "#6ee7b7" },
  news:          { label: "News",          color: "#eab308", emissive: "#facc15", accent: "#fde047" },
};

/**
 * Made-up per-hour activity (and its peak hour) for the demo dataset. The real provider measures
 * this from history; the sample data gets a stable pseudo-random shape so the
 * sparkline has something plausible to draw.
 */
function sampleActivity(seed: string): { hourly: number[]; peakHour: string } {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const hourly = Array.from({ length: 24 }, (_, i) => {
    const base = Math.sin(i / 3) * 0.3 + 0.4;
    return Math.max(0.05, Math.min(1, base + (rand() - 0.5) * 0.5));
  });
  const peak = hourly.indexOf(Math.max(...hourly));
  return { hourly, peakHour: `${String(peak).padStart(2, "0")}:00` };
}

export const MOCK_SITES: SiteData[] = [
  { id: "s1",  domain: "github.com",           name: "GitHub",         minutes: 186, visits: 42, category: "dev",           lastVisit: "2026-04-12T18:42:00Z", buildingStyle: "tapered", ...sampleActivity("github.com") },
  { id: "s2",  domain: "figma.com",            name: "Figma",          minutes: 152, visits: 12, category: "work",          lastVisit: "2026-04-12T19:05:00Z", buildingStyle: "stepped",  ...sampleActivity("figma.com") },
  { id: "s3",  domain: "notion.so",            name: "Notion",         minutes: 128, visits: 23, category: "work",          lastVisit: "2026-04-12T17:30:00Z", buildingStyle: "box",      ...sampleActivity("notion.so") },
  { id: "s4",  domain: "youtube.com",          name: "YouTube",        minutes: 97,  visits: 18, category: "entertainment", lastVisit: "2026-04-12T20:11:00Z", buildingStyle: "cylinder", ...sampleActivity("youtube.com") },
  { id: "s5",  domain: "stackoverflow.com",    name: "Stack Overflow", minutes: 74,  visits: 31, category: "dev",           lastVisit: "2026-04-12T16:55:00Z", buildingStyle: "twin",     ...sampleActivity("stackoverflow.com") },
  { id: "s6",  domain: "twitter.com",          name: "Twitter / X",    minutes: 63,  visits: 27, category: "social",        lastVisit: "2026-04-12T20:02:00Z", buildingStyle: "lshape",   ...sampleActivity("twitter.com") },
  { id: "s7",  domain: "chatgpt.com",          name: "ChatGPT",        minutes: 141, visits: 15, category: "dev",           lastVisit: "2026-04-12T19:48:00Z", buildingStyle: "tapered",  ...sampleActivity("chatgpt.com") },
  { id: "s8",  domain: "gmail.com",            name: "Gmail",          minutes: 58,  visits: 44, category: "work",          lastVisit: "2026-04-12T19:59:00Z", buildingStyle: "box",      ...sampleActivity("gmail.com") },
  { id: "s9",  domain: "linear.app",           name: "Linear",         minutes: 46,  visits: 9,  category: "work",          lastVisit: "2026-04-12T15:20:00Z", buildingStyle: "cylinder", ...sampleActivity("linear.app") },
  { id: "s10", domain: "medium.com",           name: "Medium",         minutes: 38,  visits: 6,  category: "learning",      lastVisit: "2026-04-12T13:10:00Z", buildingStyle: "stepped",  ...sampleActivity("medium.com") },
  { id: "s11", domain: "news.ycombinator.com", name: "Hacker News",    minutes: 52,  visits: 11, category: "news",          lastVisit: "2026-04-12T19:33:00Z", buildingStyle: "box",      ...sampleActivity("news.ycombinator.com") },
  { id: "s12", domain: "reddit.com",           name: "Reddit",         minutes: 71,  visits: 19, category: "social",        lastVisit: "2026-04-12T20:15:00Z", buildingStyle: "lshape",   ...sampleActivity("reddit.com") },
  { id: "s13", domain: "spotify.com",          name: "Spotify",        minutes: 204, visits: 5,  category: "entertainment", lastVisit: "2026-04-12T20:17:00Z", buildingStyle: "twin",     ...sampleActivity("spotify.com") },
  { id: "s14", domain: "vercel.com",           name: "Vercel",         minutes: 29,  visits: 7,  category: "dev",           lastVisit: "2026-04-12T17:02:00Z", buildingStyle: "cylinder", ...sampleActivity("vercel.com") },
  { id: "s15", domain: "docs.google.com",      name: "Google Docs",    minutes: 83,  visits: 14, category: "work",          lastVisit: "2026-04-12T18:20:00Z", buildingStyle: "stepped",  ...sampleActivity("docs.google.com") },
  { id: "s16", domain: "udemy.com",            name: "Udemy",          minutes: 42,  visits: 2,  category: "learning",      lastVisit: "2026-04-12T11:45:00Z", buildingStyle: "box",      ...sampleActivity("udemy.com") },
  { id: "s17", domain: "linkedin.com",         name: "LinkedIn",       minutes: 21,  visits: 4,  category: "social",        lastVisit: "2026-04-12T09:30:00Z", buildingStyle: "tapered",  ...sampleActivity("linkedin.com") },
  { id: "s18", domain: "bloomberg.com",        name: "Bloomberg",      minutes: 17,  visits: 3,  category: "news",          lastVisit: "2026-04-12T08:10:00Z", buildingStyle: "box",      ...sampleActivity("bloomberg.com") },
  { id: "s19", domain: "x.com",                 name: "X",              minutes: 12,  visits: 6,  category: "social",        lastVisit: "2026-04-12T07:50:00Z", buildingStyle: "box",      ...sampleActivity("x.com") },
];

/**
 * The landmark's figures in the demo: made-up totals for the studio's sites
 * counted as one, and nothing more — the landmark stands for them as a whole
 * and names none.
 */
export const MOCK_STUDIO: StudioSummary = { minutes: 62, visits: 9, ...sampleActivity("titanium-bullet.github.io") };

export const STYLE_META: Record<BuildingStyle, { label: string; icon: string }> = {
  box:     { label: "Classic Tower",  icon: "🏢" },
  stepped: { label: "Art Deco",       icon: "🏛️" },
  cylinder:{ label: "Glass Tower",    icon: "🔮" },
  twin:    { label: "Twin Towers",    icon: "🏗️" },
  tapered: { label: "Modern Spire",   icon: "⚙️" },
  lshape:  { label: "L-Complex",      icon: "🧩" },
  house:   { label: "Low-Rise House", icon: "🏠" },
};

export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/**
 * Formats an average that may be a fraction of a minute. A plain round would
 * print "0m" for anything under 30 seconds, which reads like missing data.
 */
export function formatAverage(minutes: number): string {
  if (minutes > 0 && minutes < 0.5) return "<1m";
  return formatMinutes(Math.round(minutes));
}
