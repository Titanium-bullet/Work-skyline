import type { StudioSummary } from "./mockData";

/**
 * The studio's own corner of the web. Everything served from these hosts is
 * Titanium Bullet's output, so it is not ranked against ordinary sites: the
 * whole corner counts as one site — one set of figures, no breakdown by host
 * or page — and is shown by the landmark, the Titanium World Trade Center.
 * The landmark opens like any other tower; its panel's "Open" is a portal to
 * the studio's blog.
 */
export const STUDIO_PAGES_HOST = "titanium-bullet.github.io";
export const STUDIO_WORKERS_SUFFIX = "titanium-bullet.workers.dev";

/** Where the landmark's "Open ↗" leads: the studio's blog, which is the site's home page. */
export const STUDIO_PORTAL_URL = `https://${STUDIO_PAGES_HOST}/`;

/** Minutes of studio time in a day that light the landmark up to its top. */
export const STUDIO_FULL_MINUTES = 120;

/**
 * The one key every visit to a studio site is counted under. It contains a
 * colon, which no hostname can, so it can never collide with a real site's key.
 */
export const STUDIO_KEY = "studio:all";

/**
 * True for any host of the studio's: the GitHub Pages host, with everything
 * under it, and every Workers subdomain.
 */
export function isStudioHost(host: string): boolean {
  const h = host.toLowerCase();
  return h === STUDIO_PAGES_HOST || h === STUDIO_WORKERS_SUFFIX || h.endsWith(`.${STUDIO_WORKERS_SUFFIX}`);
}

/** The studio's figures before anything was browsed — all zero, like an empty day. */
export const emptyStudio = (): StudioSummary => ({
  minutes: 0,
  visits: 0,
  hourly: new Array(24).fill(0),
});

/**
 * Which floors of the landmark are lit. Time spent across the whole studio
 * decides how many; they are spread evenly over the tower rather than stacked
 * up from the ground, so the tower reads as one building with lights on in
 * scattered storeys — the way a real tower looks at night — instead of a
 * bright base under a dark top. The topmost floor is the crown, and is always
 * lit.
 */
export function litFloors(minutes: number, floors: number): boolean[] {
  const body = floors - 1;
  const count = Math.round(body * Math.min(1, Math.max(0, minutes) / STUDIO_FULL_MINUTES));
  const lit = new Array<boolean>(floors).fill(false);
  for (let i = 0; i < count; i++) {
    // Evenly spaced, then nudged by a fixed pseudo-random amount so the tower
    // looks lived in rather than ruled like a barcode.
    const jitter = (((i * 2654435761) >>> 0) % 1000) / 1000 - 0.5;
    let at = Math.min(body - 1, Math.max(0, Math.round((i + 0.5 + jitter * 0.9) * (body / count))));
    while (lit[at]) at = (at + 1) % body; // never the same floor twice
    lit[at] = true;
  }
  lit[floors - 1] = true;
  return lit;
}
