import { describe, it, expect } from "vitest";
import {
  formatMinutes,
  MOCK_SITES,
  CATEGORY_META,
  STYLE_META,
} from "./mockData";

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

describe("MOCK_SITES integrity", () => {
  it("is a non-empty array that fills the whole skyline grid (18 slots)", () => {
    expect(Array.isArray(MOCK_SITES)).toBe(true);
    expect(MOCK_SITES.length).toBe(18);
  });

  it("only contains sites with valid categories and building styles", () => {
    for (const site of MOCK_SITES) {
      expect(CATEGORY_META).toHaveProperty(site.category);
      expect(STYLE_META).toHaveProperty(site.buildingStyle);
    }
  });
});
