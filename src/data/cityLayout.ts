/**
 * The city plan. Blocks are defined by ring roads at ±5 and ±10 around Central
 * Park (±3.6), with plots at ±7.5 and ±2.5 so nothing stands in a street.
 *
 * The Titanium World Trade Center has its own plot — the one diagonally
 * north-west of the park, across the inner ring road — chosen so the tower
 * reads as the centrepiece of the default view and stays clear of the HUD at
 * every window size. Every other plot is handed to
 * the sites with the most time, closest to the park first, so the tallest
 * towers flank it; the lowest sites land beyond the outer ring road on the
 * axes, reading as suburban outskirts. The plan is mirror-symmetric across
 * both axes.
 */
export const LANDMARK_PLOT: [number, number] = [-7.5, -7.5];

const GRID: [number, number][] = [
  // inner axis — tallest towers directly border the park
  [0, -7.5], [7.5, 0], [0, 7.5], [-7.5, 0],
  // inner edges
  [7.5, -2.5], [7.5, 2.5], [-7.5, -2.5], [-7.5, 2.5],
  [2.5, -7.5], [2.5, 7.5], [-2.5, -7.5], [-2.5, 7.5],
  // inner corners (the fourth is the landmark's plot)
  [7.5, 7.5], [7.5, -7.5], [-7.5, 7.5],
  // outskirts houses — beyond the outer ring road, one on each axis
  [0, -12.5], [0, 12.5], [12.5, 0], [-12.5, 0],
];

/** Plots ordered by distance from the core: the tallest sites fill the nearest first. */
export const SLOTS: [number, number][] = [...GRID].sort(
  (a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]),
);

/** How many sites the skyline can show, besides the landmark. */
export const MAX_SITES = SLOTS.length;
