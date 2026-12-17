import { describe, it, expect } from "vitest";
import { LANDMARK_PLOT, MAX_SITES, SLOTS } from "./cityLayout";

const key = ([x, z]: [number, number]) => `${x},${z}`;

describe("city plan", () => {
  it("has room for every tower besides the landmark", () => {
    expect(SLOTS).toHaveLength(19);
    expect(MAX_SITES).toBe(SLOTS.length);
    expect(SLOTS.some((s) => key(s) === key(LANDMARK_PLOT))).toBe(false);
  });

  it("never puts two plots on top of each other", () => {
    expect(new Set(SLOTS.map(key)).size).toBe(SLOTS.length);
    for (const [i, a] of SLOTS.entries()) {
      for (const b of SLOTS.slice(i + 1)) {
        expect(Math.hypot(a[0] - b[0], a[1] - b[1]), `${key(a)} vs ${key(b)}`).toBeGreaterThanOrEqual(2.5);
      }
    }
  });

  it("keeps every plot out of the streets (roads run along ±5 and ±10)", () => {
    for (const [x, z] of [...SLOTS, LANDMARK_PLOT]) {
      for (const v of [x, z]) {
        expect([5, 10].some((road) => Math.abs(Math.abs(v) - road) < 0.95), `${x},${z}`).toBe(false);
      }
    }
  });

  it("is mirror-symmetric across both axes once the landmark's plot is counted", () => {
    const all = [...SLOTS, LANDMARK_PLOT];
    const has = (x: number, z: number) => all.some((s) => s[0] === x && s[1] === z);
    for (const [x, z] of all) {
      expect(has(-x, z), `mirror of ${x},${z} across z`).toBe(true);
      expect(has(x, -z), `mirror of ${x},${z} across x`).toBe(true);
    }
  });

  it("fills from the middle outwards", () => {
    const dist = SLOTS.map(([x, z]) => Math.hypot(x, z));
    expect(dist).toEqual([...dist].sort((a, b) => a - b));
    // The plots nearest the park are the three axis plots flanking the landmark…
    expect(SLOTS.slice(0, 3).map(key)).toEqual(["0,-7.5", "7.5,0", "0,7.5"]);
    // …and the last to be used are the four outskirts beyond the outer ring road.
    expect(SLOTS.slice(-4).map(key)).toEqual(["0,-12.5", "0,12.5", "12.5,0", "-12.5,0"]);
  });
});
