import type { SiteData, BuildingStyle } from "./mockData";
import { inferCategory, inferName } from "./categories";

/**
 * Maximum number of sites the skyline can render — matches the fixed GRID in
 * City.tsx. Any extra domains beyond this are dropped (highest usage first).
 */
export const MAX_SITES = 18;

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
function parseDomain(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    let h = u.hostname.toLowerCase();
    if (h.startsWith("www.")) h = h.slice(4);
    return h || null;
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

/** Returns the busiest hour "HH:00" across a domain's visit timestamps. */
function computePeakHour(times: number[]): string {
  if (times.length === 0) return "12:00";
  const hours = new Array(24).fill(0);
  for (const t of times) hours[new Date(t).getHours()]++;
  let best = 0;
  for (let h = 1; h < 24; h++) if (hours[h] > hours[best]) best = h;
  return `${String(best).padStart(2, "0")}:00`;
}

/**
 * Sum continuous reading time per domain.
 *
 * Strategy: line up every visit (across all domains) on a single global
 * timeline, sorted ascending. For each visit, the gap until the *next* visit
 * (on any site) is attributed to the current domain — but only when the gap is
 * short enough (< DWELL_GAP_CAP_MS) to plausibly be "still reading". Long gaps
 * mean the tab was idle / the user was away, so they are discarded.
 */
function computeDwellMs(allEvents: { t: number; d: string }[]): Map<string, number> {
  const sorted = [...allEvents].sort((a, b) => a.t - b.t);
  const dwell = new Map<string, number>();
  for (let i = 0; i < sorted.length - 1; i++) {
    const gap = sorted[i + 1].t - sorted[i].t;
    if (gap > 0 && gap <= DWELL_GAP_CAP_MS) {
      dwell.set(sorted[i].d, (dwell.get(sorted[i].d) ?? 0) + gap);
    }
  }
  return dwell;
}

async function fetchDomainVisits(
  history: ChromeHistory,
  items: HistoryItem[],
  startTime: number,
  endTime: number,
): Promise<{ domainTimes: Map<string, number[]>; domainLast: Map<string, number> }> {
  const domainTimes = new Map<string, number[]>();
  const domainLast = new Map<string, number>();
  const BATCH = 25;
  for (let i = 0; i < items.length; i += BATCH) {
    const batch = items.slice(i, i + BATCH);
    await Promise.all(
      batch.map(async (item) => {
        const domain = parseDomain(item.url);
        if (!domain) return;
        let visits: VisitItem[];
        try {
          visits = await history.getVisits({ url: item.url });
        } catch {
          return;
        }
        const times: number[] = [];
        let maxT = 0;
        for (const v of visits) {
          const t = v.visitTime;
          if (typeof t !== "number") continue;
          if (t >= startTime && t <= endTime) times.push(t);
          if (t > maxT) maxT = t;
        }
        if (times.length === 0) return;
        const existing = domainTimes.get(domain);
        if (existing) existing.push(...times);
        else domainTimes.set(domain, [...times]);
        domainLast.set(domain, Math.max(domainLast.get(domain) ?? 0, maxT, item.lastVisitTime ?? 0));
      }),
    );
  }
  return { domainTimes, domainLast };
}

/**
 * Load today's browsing history and aggregate it into the SiteData[] shape the
 * frontend already consumes. Throws when not running inside a Chrome extension
 * (so the caller can fall back to mock data).
 */
export async function loadTodaySites(): Promise<SiteData[]> {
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

  const { domainTimes, domainLast } = await fetchDomainVisits(history, items, start, end);

  // Flatten every visit onto one global timeline for dwell estimation.
  const allEvents: { t: number; d: string }[] = [];
  for (const [d, ts] of domainTimes) for (const t of ts) allEvents.push({ t, d });
  const dwell = computeDwellMs(allEvents);

  const sites: SiteData[] = [];
  for (const [domain, times] of domainTimes) {
    const ms = dwell.get(domain) ?? 0;
    const minutes = Math.max(1, Math.round(ms / 60000));
    sites.push({
      id: domain,
      domain,
      name: inferName(domain),
      minutes,
      visits: times.length,
      category: inferCategory(domain),
      lastVisit: new Date(domainLast.get(domain) ?? end).toISOString(),
      buildingStyle: pickStyle(domain),
      peakHour: computePeakHour(times),
    });
  }

  sites.sort((a, b) => b.minutes - a.minutes);
  return sites.slice(0, MAX_SITES);
}
