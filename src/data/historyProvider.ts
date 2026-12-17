import type { SiteData, BuildingStyle, StudioSummary } from "./mockData";
import { inferCategory, inferName } from "./categories";
import { emptyStudio, isStudioHost, STUDIO_KEY } from "./studio";
import { MAX_SITES } from "./cityLayout";

/**
 * How many sites the skyline can render besides the landmark — the number of
 * plots in the city plan (cityLayout.ts). Extra sites beyond it are dropped,
 * highest usage first.
 */
export { MAX_SITES } from "./cityLayout";

/**
 * When estimating dwell time from visit gaps, a gap longer than this is treated
 * as "user walked away" rather than continuous reading, and is not counted.
 */
const DWELL_GAP_CAP_MS = 30 * 60 * 1000; // 30 minutes

// ── Minimal chrome.history typing (avoids a hard dep on @types/chrome) ──
interface HistoryItem {
  url: string;
  title?: string;
  lastVisitTime?: number;
  visitCount?: number;
}
interface VisitItem {
  visitTime?: number;
}
interface ChromeHistory {
  search(q: {
    text: string;
    startTime?: number;
    endTime?: number;
    maxResults?: number;
  }): Promise<HistoryItem[]>;
  getVisits(q: { url: string }): Promise<VisitItem[]>;
}

function getChromeHistory(): ChromeHistory | null {
  const c = (globalThis as { chrome?: { history?: ChromeHistory } }).chrome;
  return c?.history ?? null;
}

export function isExtensionEnv(): boolean {
  return getChromeHistory() !== null;
}

// ── helpers ───────────────────────────────────────────────────────
/**
 * The key a visited URL is grouped under, and the origin it was served from.
 * Ordinary sites are grouped by host (minus "www."); every visit to one of
 * the studio's own hosts is grouped under a single key, whatever its path,
 * because the studio's sites count as one site. The origin — scheme, host and
 * port — is kept apart, so a site can be reopened where it was actually
 * visited: `http://localhost:3000` is not `https://localhost/`.
 */
function parseSite(url: string): { key: string; origin: string } | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    let h = u.hostname.toLowerCase();
    // A fully-qualified domain name may end in a dot; it is still the same host.
    if (h.endsWith(".")) h = h.slice(0, -1);
    if (h.startsWith("www.")) h = h.slice(4);
    return h ? { key: isStudioHost(h) ? STUDIO_KEY : h, origin: u.origin } : null;
  } catch {
    return null;
  }
}

const BUILDING_STYLES: BuildingStyle[] = [
  "box",
  "stepped",
  "cylinder",
  "twin",
  "tapered",
  "lshape",
];

/** Deterministic style per domain so a tower looks identical across reloads. */
function pickStyle(domain: string): BuildingStyle {
  let h = 0;
  for (let i = 0; i < domain.length; i++) h = (h * 31 + domain.charCodeAt(i)) >>> 0;
  return BUILDING_STYLES[h % BUILDING_STYLES.length];
}

/**
 * Adds a time span to per-hour buckets, splitting it wherever it crosses an
 * hour boundary (a 25-minute gap from 14:55 counts 5 min in hour 14, 20 in 15).
 */
function addSpan(start: number, ms: number, hours: number[]): void {
  let cursor = start;
  const end = start + ms;
  while (cursor < end) {
    const d = new Date(cursor);
    const hourEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime();
    const segEnd = Math.min(hourEnd, end);
    hours[d.getHours()] += segEnd - cursor;
    if (segEnd <= cursor) break; // cannot happen on a real clock; never loop forever
    cursor = segEnd;
  }
}

/**
 * Sum continuous reading time per site.
 *
 * Strategy: line up every visit (across all sites) on a single global
 * timeline, sorted ascending. For each visit, the gap until the *next* visit
 * (on any site) is attributed to the current site — but only when the gap is
 * short enough (<= DWELL_GAP_CAP_MS) to plausibly be "still reading". Long gaps
 * mean the tab was idle / the user was away, so they are discarded.
 *
 * The same gap is also bucketed per hour of the day, which is what drives the
 * peak-hour stat and the activity chart.
 */
function computeDwell(allEvents: { t: number; d: string }[]): {
  ms: Map<string, number>;
  hourlyMs: Map<string, number[]>;
} {
  const sorted = [...allEvents].sort((a, b) => a.t - b.t);
  const ms = new Map<string, number>();
  const hourlyMs = new Map<string, number[]>();
  for (let i = 0; i < sorted.length - 1; i++) {
    const { t, d } = sorted[i];
    const gap = sorted[i + 1].t - t;
    if (gap <= 0 || gap > DWELL_GAP_CAP_MS) continue;
    ms.set(d, (ms.get(d) ?? 0) + gap);
    let hours = hourlyMs.get(d);
    if (!hours) hourlyMs.set(d, (hours = new Array(24).fill(0)));
    addSpan(t, gap, hours);
  }
  return { ms, hourlyMs };
}

/**
 * Returns the hour with the most *time spent* as "HH:00" — not the most
 * visits, since one long reading session is a single visit. Falls back to the
 * hour with the most visits when no dwell was counted, and to null when there
 * are no visits at all.
 */
function computePeakHour(hourlyMs: number[], times: number[]): string | null {
  let best = -1;
  let bestValue = 0;
  hourlyMs.forEach((v, h) => {
    if (v > bestValue) {
      bestValue = v;
      best = h;
    }
  });
  if (best < 0) {
    const counts = new Array(24).fill(0);
    for (const t of times) counts[new Date(t).getHours()]++;
    counts.forEach((c, h) => {
      if (c > 0 && (best < 0 || c > counts[best])) best = h;
    });
  }
  return best < 0 ? null : `${String(best).padStart(2, "0")}:00`;
}

const tenths = (ms: number) => Math.round(ms / 6000) / 10;

interface SiteVisits {
  /** Today's visit timestamps per site key. */
  times: Map<string, number[]>;
  last: Map<string, number>;
  /** Where each site was most recently served from, as an origin. */
  origins: Map<string, string>;
}

async function fetchSiteVisits(
  history: ChromeHistory,
  items: HistoryItem[],
  startTime: number,
  endTime: number,
): Promise<SiteVisits> {
  const times = new Map<string, number[]>();
  const last = new Map<string, number>();
  const origins = new Map<string, string>();
  // chrome.history has no bulk API for visit times, so one getVisits call per
  // URL is unavoidable — but the calls are independent. Waiting on them in
  // small sequential rounds made a heavy day (1,000+ URLs) take four times
  // longer than firing them together. Chunked only to bound memory on extreme
  // histories.
  const CHUNK = 1000;
  for (let i = 0; i < items.length; i += CHUNK) {
    const batch = items.slice(i, i + CHUNK);
    await Promise.all(
      batch.map(async (item) => {
        const parsed = parseSite(item.url);
        if (!parsed) return;
        const { key } = parsed;
        let visits: VisitItem[];
        try {
          visits = await history.getVisits({ url: item.url });
        } catch {
          return;
        }
        const today: number[] = [];
        let maxT = 0;
        for (const v of visits) {
          const t = v.visitTime;
          if (typeof t !== "number") continue;
          if (t >= startTime && t <= endTime) today.push(t);
          if (t > maxT) maxT = t;
        }
        if (today.length === 0) return;
        const existing = times.get(key);
        if (existing) existing.push(...today);
        else times.set(key, [...today]);
        // The origin kept is the one of the site's latest visit.
        const itemLast = Math.max(maxT, item.lastVisitTime ?? 0);
        if (itemLast > (last.get(key) ?? 0)) origins.set(key, parsed.origin);
        last.set(key, Math.max(last.get(key) ?? 0, itemLast));
      }),
    );
  }
  return { times, last, origins };
}

export interface TodayHistory {
  /** The top `MAX_SITES` ordinary sites by time spent, tallest first. */
  sites: SiteData[];
  /**
   * The studio's sites counted as one — everything under titanium-bullet.github.io
   * and *.titanium-bullet.workers.dev — as shown by the landmark.
   */
  studio: StudioSummary;
  /**
   * Totals across *every* site visited today — ordinary and studio, shown or
   * not. `minutes` sums the same per-site values the towers display, so the
   * headline always adds up.
   */
  totals: { minutes: number; visits: number; domains: number };
}

/**
 * Load today's browsing history and aggregate it into the shape the frontend
 * consumes. Throws when not running inside a Chrome extension (so the caller
 * can show an error state with a retry). An empty result is not an error: it
 * simply means nothing has been browsed today.
 */
export async function loadTodayHistory(): Promise<TodayHistory> {
  const history = getChromeHistory();
  if (!history) throw new Error("chrome.history is not available — not an extension context");

  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const end = now.getTime();

  const items = await history.search({
    text: "",
    startTime: start,
    endTime: end,
    maxResults: 10000,
  });

  const { times, last, origins } = await fetchSiteVisits(history, items, start, end);

  // Flatten every visit onto one global timeline for dwell estimation.
  const allEvents: { t: number; d: string }[] = [];
  for (const [key, ts] of times) for (const t of ts) allEvents.push({ t, d: key });
  const dwell = computeDwell(allEvents);

  const sites: SiteData[] = [];
  let studio: StudioSummary = emptyStudio();
  let totalVisits = 0;
  /** The chart and peak hour measured for one key's visits — a site's or the studio's. */
  const activity = (key: string, ts: number[]) => {
    const hours = dwell.hourlyMs.get(key) ?? new Array(24).fill(0);
    return { hourly: hours.map(tenths), peakHour: computePeakHour(hours, ts) ?? undefined };
  };
  for (const [key, ts] of times) {
    const minutes = Math.max(1, Math.round((dwell.ms.get(key) ?? 0) / 60000));
    totalVisits += ts.length;
    // The studio's visits share one key: every page on its hosts is one site,
    // with the same figures any tower has, and takes no skyline plot.
    if (key === STUDIO_KEY) {
      studio = { minutes, visits: ts.length, ...activity(key, ts) };
      continue;
    }
    sites.push({
      id: key,
      domain: key,
      name: inferName(key),
      minutes,
      visits: ts.length,
      category: inferCategory(key),
      lastVisit: new Date(last.get(key) ?? end).toISOString(),
      url: origins.get(key),
      buildingStyle: pickStyle(key),
      ...activity(key, ts),
    });
  }

  // Most time first. Ties go to the site with more visits, then to the
  // alphabetically first host: many sites end the day on the 1-minute floor,
  // and which of them make the skyline must not depend on the order Chrome
  // happened to answer in.
  sites.sort((a, b) => b.minutes - a.minutes || b.visits - a.visits || a.domain.localeCompare(b.domain));
  return {
    sites: sites.slice(0, MAX_SITES),
    studio,
    totals: {
      minutes: sites.reduce((a, s) => a + s.minutes, 0) + studio.minutes,
      visits: totalVisits,
      domains: sites.length + (studio.minutes > 0 ? 1 : 0),
    },
  };
}

/** Convenience wrapper: just the sites, for callers that don't need the rest. */
export async function loadTodaySites(): Promise<SiteData[]> {
  return (await loadTodayHistory()).sites;
}
