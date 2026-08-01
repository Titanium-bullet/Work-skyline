import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { loadTodaySites, isExtensionEnv, MAX_SITES } from "./historyProvider";

/**
 * The six valid tower styles produced by historyProvider (the "house" style is
 * only ever applied later, in City.tsx, so it must never appear here).
 */
const TOWER_STYLES = ["box", "stepped", "cylinder", "twin", "tapered", "lshape"];

/**
 * Build a fake chrome.history from a fixture of { url: [minuteOffsets] }.
 *
 * Each offset is "minutes after today's midnight"; we turn it into a real
 * timestamp so the production code's [startTime, endTime] window accepts it.
 * We freeze the clock (below) to late evening so large offsets always land
 * inside "today", making the tests wall-clock independent.
 */
type Fixture = Record<string, number[]>;

function todayMidnight(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function installChrome(fixture: Fixture): void {
  const base = todayMidnight();
  (globalThis as { chrome?: unknown }).chrome = {
    history: {
      async search() {
        return Object.keys(fixture).map((url) => ({ url }));
      },
      async getVisits({ url }: { url: string }) {
        return (fixture[url] ?? []).map((m) => ({ visitTime: base + m * 60000 }));
      },
    },
  };
}

function clearChrome(): void {
  delete (globalThis as { chrome?: unknown }).chrome;
}

const findSite = (sites: Awaited<ReturnType<typeof loadTodaySites>>, domain: string) =>
  sites.find((s) => s.domain === domain)!;

describe("historyProvider", () => {
  beforeEach(() => {
    // Freeze time at 2026-04-12 23:00 local → ~23h of "today" budget for offsets.
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 12, 23, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
    clearChrome();
  });

  // ── 1. environment detection ───────────────────────────────────────
  it("isExtensionEnv() is false without chrome and true with chrome.history", () => {
    clearChrome();
    expect(isExtensionEnv()).toBe(false);
    installChrome({});
    expect(isExtensionEnv()).toBe(true);
  });

  // ── 2. hard failure outside an extension ───────────────────────────
  it("loadTodaySites() rejects when chrome.history is unavailable", async () => {
    clearChrome();
    await expect(loadTodaySites()).rejects.toThrow(/chrome\.history|not available/i);
  });

  // ── 3. basic aggregation: visit counts + per-site dwell + sorting ──
  it("aggregates visits per domain and sorts by minutes descending", async () => {
    // timeline: github@5, youtube@10, github@20
    //   github@5  → next youtube@10 → +5 to github
    //   youtube@10 → next github@20 → +10 to youtube
    //   github@20  → (no next within window) → 0
    installChrome({
      "https://github.com": [5, 20],
      "https://youtube.com": [10],
    });
    const sites = await loadTodaySites();
    expect(sites).toHaveLength(2);
    expect(findSite(sites, "youtube.com")).toMatchObject({ minutes: 10, visits: 1 });
    expect(findSite(sites, "github.com")).toMatchObject({ minutes: 5, visits: 2 });
    expect(sites[0].minutes).toBeGreaterThanOrEqual(sites[1].minutes); // sorted desc
  });

  // ── 4. core rule: a gap is attributed to the EARLIER domain ────────
  it("attributes the gap between two visits to the earlier site", async () => {
    installChrome({
      "https://a.example.com": [0],
      "https://b.example.com": [10],
    });
    const sites = await loadTodaySites();
    expect(findSite(sites, "a.example.com").minutes).toBe(10); // got the 10-min gap
    expect(findSite(sites, "b.example.com").minutes).toBe(1); // last → floor of 1
  });

  // ── 5a. gaps under the 30-min cap are counted ──────────────────────
  it("counts a sub-30-minute gap as dwell time", async () => {
    installChrome({
      "https://a.example.com": [0],
      "https://b.example.com": [25],
    });
    const sites = await loadTodaySites();
    expect(findSite(sites, "a.example.com").minutes).toBe(25);
  });

  // ── 5b. gaps over the 30-min cap are discarded ─────────────────────
  it("discards a gap longer than 30 minutes (user considered away)", async () => {
    installChrome({
      "https://a.example.com": [0],
      "https://b.example.com": [35],
    });
    const sites = await loadTodaySites();
    expect(findSite(sites, "a.example.com").minutes).toBe(1); // gap dropped → floor 1
  });

  // ── 6. peak hour is derived from the busiest hour of visits ────────
  it("computes peakHour from the hour with the most visits", async () => {
    // 840, 841, 842 min after midnight → 14:00, 14:01, 14:02
    installChrome({ "https://peak.example.com": [840, 841, 842] });
    const sites = await loadTodaySites();
    expect(findSite(sites, "peak.example.com").peakHour).toBe("14:00");
  });

  // ── 7. truncates to MAX_SITES, keeping the highest-usage domains ────
  it("returns at most MAX_SITES sites, dropping the least-used", async () => {
    // 18 "heavy" domains (10 min dwell each) + 7 "light" domains (1 min each).
    // Sessions are spaced 31 min apart so cross-session gaps (>30) are never
    // counted, keeping every domain's dwell deterministic.
    const fixture: Fixture = {};
    let cursor = 0;
    for (let i = 0; i < 18; i++) {
      fixture[`https://h${i}.example.com`] = [cursor, cursor + 10];
      cursor += 10 + 31;
    }
    for (let i = 0; i < 7; i++) {
      fixture[`https://l${i}.example.com`] = [cursor, cursor + 1];
      cursor += 1 + 31;
    }
    installChrome(fixture);

    const sites = await loadTodaySites();
    expect(sites).toHaveLength(MAX_SITES);
    // every kept site is a heavy one with 10 minutes; every light one dropped
    expect(sites.every((s) => s.minutes === 10)).toBe(true);
    expect(sites.every((s) => s.domain.startsWith("h"))).toBe(true);
  });

  // ── 8. only http(s) URLs are kept; chrome://, file:// are dropped ──
  it("ignores non-http(s) URLs such as chrome:// and file://", async () => {
    installChrome({
      "chrome://settings/": [5],
      "file:///etc/hosts": [6],
      "https://ok.example.com": [7],
    });
    const sites = await loadTodaySites();
    expect(sites).toHaveLength(1);
    expect(sites[0].domain).toBe("ok.example.com");
  });

  // ── 9. building style is valid and stable per domain ───────────────
  it("assigns a valid tower style and keeps it stable across calls", async () => {
    installChrome({ "https://github.com": [5, 6] });
    const first = await loadTodaySites();
    const second = await loadTodaySites();
    expect(TOWER_STYLES).toContain(first[0].buildingStyle);
    expect(second[0].buildingStyle).toBe(first[0].buildingStyle);
  });

  // ── 10. lastVisit is a valid ISO timestamp within today ────────────
  it("produces a valid lastVisit timestamp inside today's window", async () => {
    installChrome({ "https://github.com": [10] });
    const sites = await loadTodaySites();
    const lv = new Date(sites[0].lastVisit);
    expect(lv.toString()).not.toBe("Invalid Date");
    const start = todayMidnight();
    const end = new Date().getTime();
    expect(lv.getTime()).toBeGreaterThanOrEqual(start);
    expect(lv.getTime()).toBeLessThanOrEqual(end);
  });
});
