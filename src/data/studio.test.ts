import { describe, it, expect } from "vitest";
import {
  STUDIO_FULL_MINUTES,
  STUDIO_KEY,
  STUDIO_PORTAL_URL,
  emptyStudio,
  isStudioHost,
  litFloors,
} from "./studio";

describe("isStudioHost", () => {
  it("claims the studio's GitHub Pages host and its Workers host", () => {
    expect(isStudioHost("titanium-bullet.github.io")).toBe(true);
    expect(isStudioHost("titanium-bullet.workers.dev")).toBe(true);
  });

  it("claims every Workers subdomain of the studio, however deep", () => {
    expect(isStudioHost("app.titanium-bullet.workers.dev")).toBe(true);
    expect(isStudioHost("a.b.titanium-bullet.workers.dev")).toBe(true);
  });

  it("is case-insensitive", () => {
    expect(isStudioHost("Titanium-Bullet.GitHub.io")).toBe(true);
    expect(isStudioHost("App.Titanium-Bullet.Workers.Dev")).toBe(true);
  });

  it("does not claim look-alike hosts", () => {
    expect(isStudioHost("github.io")).toBe(false);
    expect(isStudioHost("someone-else.github.io")).toBe(false);
    expect(isStudioHost("not-titanium-bullet.workers.dev")).toBe(false);
    expect(isStudioHost("titanium-bullet.workers.dev.example.com")).toBe(false);
    expect(isStudioHost("titanium-bullet.github.io.example.com")).toBe(false);
    expect(isStudioHost("evil-titanium-bullet.workers.dev")).toBe(false); // a different worker, not a subdomain
  });
});

describe("studio constants", () => {
  it("the portal is the studio's blog — the site's home page", () => {
    expect(STUDIO_PORTAL_URL).toBe("https://titanium-bullet.github.io/");
  });

  it("the studio's key can never be a hostname, so it cannot collide with a site", () => {
    expect(STUDIO_KEY).toContain(":");
    expect(isStudioHost(STUDIO_KEY)).toBe(false);
  });

  it("the studio starts the day at zero, with a chart to draw", () => {
    const zero = new Array(24).fill(0);
    expect(emptyStudio()).toEqual({ minutes: 0, visits: 0, hourly: zero });
    expect(emptyStudio()).not.toBe(emptyStudio()); // a fresh object each time
  });
});

describe("litFloors", () => {
  const litIndices = (minutes: number, floors = 28) =>
    litFloors(minutes, floors).map((on, i) => (on ? i : -1)).filter((i) => i >= 0);

  it("leaves the tower dark but for its crown when the studio has not been worked on", () => {
    expect(litIndices(0)).toEqual([27]);
    expect(litFloors(-5, 28).filter(Boolean)).toHaveLength(1);
  });

  it("turns on more floors with time spent, and tops out at all of them", () => {
    expect(litIndices(STUDIO_FULL_MINUTES / 2)).toHaveLength(15); // 14 of 27 + crown
    expect(litIndices(STUDIO_FULL_MINUTES * 5)).toHaveLength(28);
  });

  it("spreads the lit floors over the whole tower instead of stacking them at the base", () => {
    const lit = litIndices(30); // 7 lit floors plus the crown
    expect(lit[0]).toBeLessThan(7); // some near the base
    expect(lit[lit.length - 2]).toBeGreaterThan(20); // some near the top, crown aside
    // Nudged, but never bunched: no run of dark floors longer than about two fair shares.
    const gaps = lit.slice(1).map((v, i) => v - lit[i]);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(7);
  });

  it("never lights a floor twice", () => {
    for (const minutes of [1, 7, 30, 59, 61, 90, 119, 400]) {
      const lit = litIndices(minutes);
      expect(new Set(lit).size).toBe(lit.length);
    }
  });

  it("always ends with the crown, whatever the tower's height", () => {
    for (const floors of [2, 8, 28, 60]) {
      const lit = litFloors(30, floors);
      expect(lit).toHaveLength(floors);
      expect(lit[floors - 1]).toBe(true);
    }
  });
});
