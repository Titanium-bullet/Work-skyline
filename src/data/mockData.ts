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
  buildingStyle: BuildingStyle;
  /** Peak usage hour "HH:00". Present when sourced from real history. */
  peakHour?: string;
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

export const MOCK_SITES: SiteData[] = [
  { id: "s1",  domain: "github.com",           name: "GitHub",         minutes: 186, visits: 42, category: "dev",           lastVisit: "2026-04-12T18:42:00Z", buildingStyle: "tapered" },
  { id: "s2",  domain: "figma.com",            name: "Figma",          minutes: 152, visits: 12, category: "work",          lastVisit: "2026-04-12T19:05:00Z", buildingStyle: "stepped" },
  { id: "s3",  domain: "notion.so",            name: "Notion",         minutes: 128, visits: 23, category: "work",          lastVisit: "2026-04-12T17:30:00Z", buildingStyle: "box" },
  { id: "s4",  domain: "youtube.com",          name: "YouTube",        minutes: 97,  visits: 18, category: "entertainment", lastVisit: "2026-04-12T20:11:00Z", buildingStyle: "cylinder" },
  { id: "s5",  domain: "stackoverflow.com",    name: "Stack Overflow", minutes: 74,  visits: 31, category: "dev",           lastVisit: "2026-04-12T16:55:00Z", buildingStyle: "twin" },
  { id: "s6",  domain: "twitter.com",          name: "Twitter / X",    minutes: 63,  visits: 27, category: "social",        lastVisit: "2026-04-12T20:02:00Z", buildingStyle: "lshape" },
  { id: "s7",  domain: "chatgpt.com",          name: "ChatGPT",        minutes: 141, visits: 15, category: "dev",           lastVisit: "2026-04-12T19:48:00Z", buildingStyle: "tapered" },
  { id: "s8",  domain: "gmail.com",            name: "Gmail",          minutes: 58,  visits: 44, category: "work",          lastVisit: "2026-04-12T19:59:00Z", buildingStyle: "box" },
  { id: "s9",  domain: "linear.app",           name: "Linear",         minutes: 46,  visits: 9,  category: "work",          lastVisit: "2026-04-12T15:20:00Z", buildingStyle: "cylinder" },
  { id: "s10", domain: "medium.com",           name: "Medium",         minutes: 38,  visits: 6,  category: "learning",      lastVisit: "2026-04-12T13:10:00Z", buildingStyle: "stepped" },
  { id: "s11", domain: "news.ycombinator.com", name: "Hacker News",    minutes: 52,  visits: 11, category: "news",          lastVisit: "2026-04-12T19:33:00Z", buildingStyle: "box" },
  { id: "s12", domain: "reddit.com",           name: "Reddit",         minutes: 71,  visits: 19, category: "social",        lastVisit: "2026-04-12T20:15:00Z", buildingStyle: "lshape" },
  { id: "s13", domain: "spotify.com",          name: "Spotify",        minutes: 204, visits: 5,  category: "entertainment", lastVisit: "2026-04-12T20:17:00Z", buildingStyle: "twin" },
  { id: "s14", domain: "vercel.com",           name: "Vercel",         minutes: 29,  visits: 7,  category: "dev",           lastVisit: "2026-04-12T17:02:00Z", buildingStyle: "cylinder" },
  { id: "s15", domain: "docs.google.com",      name: "Google Docs",    minutes: 83,  visits: 14, category: "work",          lastVisit: "2026-04-12T18:20:00Z", buildingStyle: "stepped" },
  { id: "s16", domain: "udemy.com",            name: "Udemy",          minutes: 42,  visits: 2,  category: "learning",      lastVisit: "2026-04-12T11:45:00Z", buildingStyle: "box" },
  { id: "s17", domain: "linkedin.com",         name: "LinkedIn",       minutes: 21,  visits: 4,  category: "social",        lastVisit: "2026-04-12T09:30:00Z", buildingStyle: "tapered" },
  { id: "s18", domain: "bloomberg.com",        name: "Bloomberg",      minutes: 17,  visits: 3,  category: "news",          lastVisit: "2026-04-12T08:10:00Z", buildingStyle: "box" },
];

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
