import { describe, it, expect } from "vitest";
import {
  formatMinutes,
  formatAverage,
  displayStyle,
  HOUSE_THRESHOLD,
  MOCK_SITES,
  MOCK_STUDIO,
  CATEGORY_META,
  STYLE_META,
} from "./mockData";
import { MAX_SITES } from "./cityLayout";

describe("formatMinutes", () => {
  it("formats sub-hour durations as minutes", () => {
    expect(formatMinutes(0)).toBe("0m");
    expect(formatMinutes(1)).toBe("1m");
    expect(formatMinutes(30)).toBe("30m");
    expect(formatMinutes(59)).toBe("59m");
  });

  it("formats whole hours without a minute suffix", () => {
    expect(formatMinutes(60)).toBe("1h");
    expect(formatMinutes(120)).toBe("2h");
    expect(formatMinutes(180)).toBe("3h");
  });

  it("formats mixed hours and minutes", () => {
    expect(formatMinutes(90)).toBe("1h 30m");
    expect(formatMinutes(186)).toBe("3h 6m");
    expect(formatMinutes(125)).toBe("2h 5m");
  });
});

describe("formatAverage", () => {
  it("shows sub-30-second averages as '<1m' instead of a misleading '0m'", () => {
    expect(formatAverage(0.02)).toBe("<1m");
    expect(formatAverage(0.49)).toBe("<1m");
    expect(formatAverage(0)).toBe("0m");
    expect(formatAverage(0.5)).toBe("1m");
    expect(formatAverage(14)).toBe("14m");
  });
});

describe("displayStyle", () => {
  it("draws light sites as houses whatever style they were assigned", () => {
    const site = { ...MOCK_SITES[0], buildingStyle: "twin" as const };
    expect(displayStyle({ ...site, minutes: 1 })).toBe("house");
    expect(displayStyle({ ...site, minutes: HOUSE_THRESHOLD - 1 })).toBe("house");
    expect(displayStyle({ ...site, minutes: HOUSE_THRESHOLD })).toBe("twin");
  });
});

describe("MOCK_SITES integrity", () => {
  it("is a non-empty array that fills every plot in the city plan", () => {
    expect(Array.isArray(MOCK_SITES)).toBe(true);
    expect(MOCK_SITES.length).toBe(MAX_SITES);
  });

  it("only contains sites with valid categories and building styles", () => {
    for (const site of MOCK_SITES) {
      expect(CATEGORY_META).toHaveProperty(site.category);
      expect(STYLE_META).toHaveProperty(site.buildingStyle);
    }
  });

  it("gives every sample site a full day of hourly activity to plot", () => {
    for (const site of MOCK_SITES) {
      expect(site.hourly, `hourly for ${site.domain}`).toHaveLength(24);
      expect(site.hourly!.every((m) => m >= 0)).toBe(true);
    }
  });
});

describe("MOCK_STUDIO integrity", () => {
  it("has the figures of one site and keeps no per-site breakdown", () => {
    expect(Object.keys(MOCK_STUDIO).sort()).toEqual(["hourly", "minutes", "peakHour", "visits"]);
    expect(MOCK_STUDIO.minutes).toBeGreaterThan(0);
    expect(MOCK_STUDIO.visits).toBeGreaterThan(0);
    expect(MOCK_STUDIO.hourly).toHaveLength(24);
    // The peak hour names the busiest bucket of the chart, as it does for a real site.
    expect(MOCK_STUDIO.peakHour).toBe(`${String(MOCK_STUDIO.hourly!.indexOf(Math.max(...MOCK_STUDIO.hourly!))).padStart(2, "0")}:00`);
  });
});
