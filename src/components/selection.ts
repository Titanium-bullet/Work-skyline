import type { SiteData } from "../data/mockData";

/** Where the data on screen comes from. */
export type FeedStatus = "loading" | "ready" | "error" | "demo";

/**
 * What the cursor is over in the 3D scene: a site's tower, or the landmark.
 */
export type HoverTarget = { kind: "site"; site: SiteData } | { kind: "landmark" };

/**
 * What the detail panel is showing. The landmark is inspected like any tower;
 * only its "Open" differs — a portal to the studio's blog instead of a link
 * to a site.
 */
export type Selection = { kind: "site"; site: SiteData } | { kind: "landmark" };

export interface MousePos {
  x: number;
  y: number;
}

/**
 * The smallest window the 3D city is shown in, in CSS pixels. Under it the app
 * shows a summary with a way into the full-screen skyline instead — the city,
 * and the landmark in particular, are never scaled down to fit a small window.
 */
export const SKYLINE_MIN = { width: 1024, height: 640 };

/** True when the viewport is too small for the skyline. */
export function isCompactViewport(width: number, height: number): boolean {
  return width < SKYLINE_MIN.width || height < SKYLINE_MIN.height;
}

/**
 * Whether two selections name the same thing. A site is matched by id, so a
 * fresh copy of its record counts as the same site.
 */
export function isSameSelection(a: Selection | null, b: Selection | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.kind !== b.kind) return false;
  if (a.kind === "site" && b.kind === "site") return a.site.id === b.site.id;
  return a.kind === "landmark" && b.kind === "landmark";
}
