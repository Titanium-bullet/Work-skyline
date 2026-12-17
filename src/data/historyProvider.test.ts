import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { loadTodaySites, loadTodayHistory, isExtensionEnv, MAX_SITES } from "./historyProvider";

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

/** An empty activity chart: 24 hour buckets at zero. */
const zeroHours = () => new Array(24).fill(0);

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

  it("counts a gap of exactly 30 minutes — the cap is inclusive", async () => {
    // b comes 31 minutes after a's last visit, so nothing but the exact-30 gap counts.
    installChrome({ "https://a.example.com": [0, 30], "https://b.example.com": [61] });
    const sites = await loadTodaySites();
    expect(findSite(sites, "a.example.com").minutes).toBe(30);
    expect(findSite(sites, "b.example.com").minutes).toBe(1);
  });

  // ── 6. with no time measured, the hour with the most visits decides ──
  it("computes peakHour from the hour with the most visits when no dwell was measured", async () => {
    // More than 30 minutes apart: no gap counts as reading time, so hour 00
    // wins with three of the four visits.
    installChrome({ "https://peak.example.com": [0, 31, 62, 500] });
    const site = findSite(await loadTodaySites(), "peak.example.com");
    expect(site.minutes).toBe(1);
    expect(site.hourly!.reduce((a, b) => a + b, 0)).toBe(0);
    expect(site.peakHour).toBe("00:00");
  });

  // ── 7. truncates to MAX_SITES, keeping the highest-usage domains ────
  it("returns at most MAX_SITES sites, dropping the least-used", async () => {
    // MAX_SITES "heavy" domains (10 min dwell each) + 7 "light" domains (1 min
    // each). Sessions are spaced 31 min apart so cross-session gaps (>30) are
    // never counted, keeping every domain's dwell deterministic.
    const fixture: Fixture = {};
    let cursor = 0;
    for (let i = 0; i < MAX_SITES; i++) {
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

  // ── 11. peakHour is the hour with the most TIME, not the most visits ──
  it("derives peakHour from dwell time rather than visit count", async () => {
    // reader: three quick visits at 09:00 (3 min total), one long read at 15:00 (20 min).
    // By visit count hour 9 would win (3 vs 1); by time spent hour 15 does.
    installChrome({
      "https://reader.example.com": [540, 541, 542, 900],
      "https://other.example.com": [543, 920],
    });
    const sites = await loadTodaySites();
    const reader = findSite(sites, "reader.example.com");
    expect(reader.peakHour).toBe("15:00");
  });

  // ── 12. a gap crossing an hour boundary is split between the two hours ──
  it("splits a dwell gap that crosses an hour boundary", async () => {
    // 14:55 → 15:20 = 25 min: 5 min belong to hour 14, 20 min to hour 15
    installChrome({
      "https://a.example.com": [895],
      "https://b.example.com": [920],
    });
    const sites = await loadTodaySites();
    const a = findSite(sites, "a.example.com");
    expect(a.hourly).toHaveLength(24);
    expect(a.hourly![14]).toBe(5);
    expect(a.hourly![15]).toBe(20);
    expect(a.hourly!.reduce((x, y) => x + y, 0)).toBe(a.minutes);
    expect(a.peakHour).toBe("15:00");
  });

  // ── 13. totals cover every domain, not just the rendered top-N ──────
  it("reports totals across every domain, including those beyond MAX_SITES", async () => {
    const fixture: Fixture = {};
    let cursor = 0;
    const heavy = MAX_SITES;
    const light = 7;
    for (let i = 0; i < heavy; i++) {
      fixture[`https://h${i}.example.com`] = [cursor, cursor + 10];
      cursor += 10 + 31;
    }
    for (let i = 0; i < light; i++) {
      fixture[`https://l${i}.example.com`] = [cursor, cursor + 1];
      cursor += 1 + 31;
    }
    installChrome(fixture);
    const { sites, totals } = await loadTodayHistory();
    expect(sites).toHaveLength(MAX_SITES);
    expect(totals).toEqual({ domains: heavy + light, minutes: heavy * 10 + light * 1, visits: (heavy + light) * 2 });
  });

  // ── 13b. the headline total is the sum of what the towers show ──────
  it("adds up the per-site minutes into the total, floors included", async () => {
    // 30 s of browsing in 6-second hops (offsets are minutes): every site is
    // floored to 1m, so the total is 5m — never less than the towers it adds up.
    installChrome({
      "https://a.example.com": [0, 0.5],
      "https://b.example.com": [0.1],
      "https://c.example.com": [0.2],
      "https://d.example.com": [0.3],
      "https://e.example.com": [0.4],
    });
    const { sites, totals } = await loadTodayHistory();
    expect(sites.every((s) => s.minutes === 1)).toBe(true);
    expect(totals.minutes).toBe(sites.reduce((a, s) => a + s.minutes, 0));
    expect(totals).toMatchObject({ minutes: 5, visits: 6, domains: 5 });
  });

  // ── 14. nothing browsed today is an empty result, not an error ──────
  it("resolves to an empty result when nothing was browsed today", async () => {
    installChrome({});
    await expect(loadTodaySites()).resolves.toEqual([]);
    await expect(loadTodayHistory()).resolves.toEqual({
      sites: [],
      studio: { minutes: 0, visits: 0, hourly: zeroHours() },
      totals: { minutes: 0, visits: 0, domains: 0 },
    });
  });

  // ── 15. the studio's sites count as one site, shown by the landmark ──
  it("folds every studio page into one site's figures and keeps them off the skyline", async () => {
    // 00:00 github.io root ──10──► a project page ──15──► the same project, another
    // path and case ──15──► a workers subdomain ──10──► github.com and the bare
    // workers host at once.
    installChrome({
      "https://titanium-bullet.github.io/": [0],
      "https://titanium-bullet.github.io/Some-Project/": [10],
      "https://titanium-bullet.github.io/some-project/about": [25],
      "https://app.titanium-bullet.workers.dev/": [40],
      "https://github.com/": [50],
      "https://titanium-bullet.workers.dev/": [50],
    });
    const { sites, studio, totals } = await loadTodayHistory();

    expect(sites.map((s) => s.domain)).toEqual(["github.com"]);
    // Four studio URLs across both hosts are one site: the same figures any
    // tower has — time, visits, the chart, the peak hour — and no breakdown
    // by host or page. Every visit counts, even the one with no dwell after it.
    expect(studio).toEqual({ minutes: 50, visits: 5, hourly: [50, ...zeroHours().slice(1)], peakHour: "00:00" }); // all of it in the first hour
    // The studio still counts as one of the day's domains.
    expect(totals).toEqual({ minutes: 51, visits: 6, domains: 2 });
  });

  it("never lets an ordinary site be mistaken for the studio", async () => {
    installChrome({
      "https://github.io/": [0],
      "https://someone-else.github.io/": [10],
      "https://evil-titanium-bullet.workers.dev/": [20],
      "https://studio/": [30], // a single-label intranet host: not the studio's key either
      "https://titanium-bullet.github.io/": [40],
    });
    const { sites, studio, totals } = await loadTodayHistory();
    expect(new Set(sites.map((s) => s.domain))).toEqual(
      new Set(["github.io", "someone-else.github.io", "evil-titanium-bullet.workers.dev", "studio"]),
    );
    // A single visit with nothing after it: time floored to a minute, the peak
    // hour falling back to when it was visited.
    expect(studio).toEqual({ minutes: 1, visits: 1, hourly: zeroHours(), peakHour: "00:00" });
    expect(totals).toEqual({ minutes: 41, visits: 5, domains: 5 });
  });

  // ── 15b. what counts as the same site, and where it is reopened ─────
  it("groups by host without www., folds a trailing-dot host into the studio, and keeps each site's origin", async () => {
    installChrome({
      "https://www.github.com/a": [10],
      "https://github.com/b": [40], // the same site once "www." is dropped
      "https://titanium-bullet.github.io./": [70], // a fully-qualified name is still the studio
      "http://localhost:3000/": [100],
      "http://user:pw@Host.Example:8443/x": [130],
      "http://[::1]:3000/": [160],
    });
    const { sites, studio } = await loadTodayHistory();

    // Every gap is exactly 30 minutes and counts. Ties on time and visits
    // (host.example, localhost) are broken alphabetically.
    expect(sites.map((s) => [s.domain, s.visits, s.minutes, s.url])).toEqual([
      ["github.com", 2, 60, "https://github.com"], // the origin of its latest visit
      ["host.example", 1, 30, "http://host.example:8443"], // credentials dropped
      ["localhost", 1, 30, "http://localhost:3000"],
      ["[::1]", 1, 1, "http://[::1]:3000"],
    ]);
    expect(studio).toMatchObject({ minutes: 30, visits: 1 });
  });

  // ── 16. a studio page cannot crowd an ordinary site out of the skyline ──
  it("does not let studio pages take up skyline slots", async () => {
    const fixture: Fixture = {};
    let cursor = 0;
    for (let i = 0; i < MAX_SITES; i++) {
      fixture[`https://h${i}.example.com`] = [cursor, cursor + 10];
      cursor += 10 + 31;
    }
    // 25 minutes — longer than any tower — so the studio would take a plot if
    // it were ranked like a site.
    fixture["https://titanium-bullet.github.io/"] = [cursor, cursor + 25];
    installChrome(fixture);
    const { sites, studio, totals } = await loadTodayHistory();
    expect(sites).toHaveLength(MAX_SITES);
    expect(sites.every((s) => s.domain.endsWith(".example.com"))).toBe(true); // every plot still a tower
    expect(studio).toMatchObject({ minutes: 25, visits: 2, peakHour: "13:00" }); // 779 → 804 min after midnight
    expect(studio.hourly.reduce((a, b) => a + b, 0)).toBe(25);
    expect(totals).toMatchObject({ domains: MAX_SITES + 1 });
  });
});
