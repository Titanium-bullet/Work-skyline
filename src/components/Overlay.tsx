import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import type { SiteData, SiteCategory, StudioSummary } from "../data/mockData";
import { CATEGORY_META, STYLE_META, displayStyle, formatMinutes, formatAverage } from "../data/mockData";
import type { TodayHistory } from "../data/historyProvider";
import {
  STUDIO_FULL_MINUTES,
  STUDIO_PAGES_HOST,
  STUDIO_PORTAL_URL,
  STUDIO_WORKERS_SUFFIX,
} from "../data/studio";
import type { FeedStatus, HoverTarget, MousePos, Selection } from "./selection";
import { LANDMARK_FLOORS, LANDMARK_NAME } from "./Landmark";
import SummaryView from "./Summary";
import {
  Brand,
  CloseButton,
  FeedBadge,
  PLATINUM,
  RetryButton,
  StatCard,
  floorsLit,
  todayLabel,
} from "./hud";

interface OverlayProps {
  sites: SiteData[];
  /** The studio's sites counted as one, as shown by the landmark. */
  studio: StudioSummary;
  /** Whole-day totals across every site (extension); null in the demo. */
  totals: TodayHistory["totals"] | null;
  status: FeedStatus;
  hovered: HoverTarget | null;
  /** What the detail panel is showing, if anything. */
  selected: Selection | null;
  categoryFilter: SiteCategory | null;
  onCategoryFilter: (c: SiteCategory | null) => void;
  onCloseDetail: () => void;
  onBarHover: (h: HoverTarget | null) => void;
  onBarSelect: (s: SiteData) => void;
  onBarSelectLandmark: () => void;
  onFocus: (s: Selection) => void;
  onRetry: () => void;
  /** The window is too small for the skyline. */
  compact: boolean;
  /** Whether the skyline is on screen — normally the opposite of `compact`. */
  skyline: boolean;
  /** The summary's way out: the skyline at full size. */
  onFullSkyline: () => void;
  /** Leaves a skyline that was asked for in a small window. */
  onBackToSummary: () => void;
  mouse: RefObject<MousePos>;
}

/**
 * Cursor-following tooltip. Its position is written straight to the DOM from a
 * mousemove listener, so moving the mouse never triggers a React render.
 */
function CursorTooltip({ mouse, children }: { mouse: RefObject<MousePos>; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const size = useRef({ w: 0, h: 0 });

  // Measured once per content change instead of on every mousemove, which
  // would force a layout per event.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) size.current = { w: el.offsetWidth, h: el.offsetHeight };
  }, [children]);

  useEffect(() => {
    const place = (x: number, y: number) => {
      const el = ref.current;
      if (!el) return;
      const { w, h } = size.current;
      el.style.left = `${Math.max(12, Math.min(x + 16, window.innerWidth - w - 12))}px`;
      el.style.top = `${Math.max(12, Math.min(y + 16, window.innerHeight - h - 12))}px`;
    };
    place(mouse.current.x, mouse.current.y);
    const onMove = (e: MouseEvent) => place(e.clientX, e.clientY);
    window.addEventListener("mousemove", onMove);
    return () => window.removeEventListener("mousemove", onMove);
  }, [mouse]);

  return (
    <div
      ref={ref}
      className="fade-in pointer-events-none absolute z-20 rounded-xl border border-white/15 bg-slate-950/90 px-4 py-3 shadow-2xl backdrop-blur-md"
      style={{ left: -9999, top: -9999 }}
    >
      {children}
    </div>
  );
}

/** Toggles true full screen (browser chrome hidden). Esc always exits. */
function FullscreenButton() {
  const [active, setActive] = useState(() => !!document.fullscreenElement);

  useEffect(() => {
    const sync = () => setActive(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  const toggle = () => {
    // requestFullscreen needs the click itself; if the embedder refuses the
    // request, staying windowed is the right outcome.
    const request = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    request.catch(() => {});
  };

  return (
    <button
      onClick={toggle}
      title={active ? "Exit full screen (Esc)" : "Full screen"}
      aria-label={active ? "Exit full screen" : "Full screen"}
      aria-pressed={active}
      className="flex w-11 items-center justify-center rounded-xl border border-white/10 bg-slate-950/60 text-slate-300 backdrop-blur-md transition hover:border-white/20 hover:text-white"
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        {active ? (
          <>
            <path d="M8 3v3a2 2 0 0 1-2 2H3" />
            <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
            <path d="M3 16h3a2 2 0 0 1 2 2v3" />
            <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
          </>
        ) : (
          <>
            <path d="M8 3H5a2 2 0 0 0-2 2v3" />
            <path d="M16 3h3a2 2 0 0 1 2 2v3" />
            <path d="M8 21H5a2 2 0 0 1-2-2v-3" />
            <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
          </>
        )}
      </svg>
    </button>
  );
}

/** Centered card for the loading / empty / error states. */
function CenterNotice({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="pointer-events-auto absolute left-1/2 top-1/2 z-10 w-[320px] max-w-[calc(100vw-3rem)] -translate-x-1/2 -translate-y-1/2 fade-in">
      <div className="rounded-2xl border border-white/10 bg-slate-950/85 p-5 text-center shadow-2xl backdrop-blur-lg">
        <div className="text-sm font-semibold text-white">{title}</div>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">{body}</p>
        {action && <div className="mt-4 flex justify-center">{action}</div>}
      </div>
    </div>
  );
}

/**
 * The interface over the 3D city: brand and headline numbers, the usage-time
 * list, the category legend, tooltips and the detail panel. A window too small
 * for the city gets the summary instead, until the skyline is asked for.
 */
export default function Overlay({
  sites,
  studio,
  totals,
  status,
  hovered,
  selected,
  categoryFilter,
  onCategoryFilter,
  onCloseDetail,
  onBarHover,
  onBarSelect,
  onBarSelectLandmark,
  onFocus,
  onRetry,
  compact,
  skyline,
  onFullSkyline,
  onBackToSummary,
  mouse,
}: OverlayProps) {
  const today = todayLabel();
  const hasStudio = studio.minutes > 0;
  const hasAnything = sites.length > 0 || hasStudio;

  // Headline numbers describe the whole day — the studio's work included.
  const summary = useMemo(
    () =>
      totals ?? {
        minutes: sites.reduce((a, s) => a + s.minutes, 0) + studio.minutes,
        visits: sites.reduce((a, s) => a + s.visits, 0) + studio.visits,
        domains: sites.length + (studio.minutes > 0 ? 1 : 0),
      },
    [totals, sites, studio],
  );

  // High → low by usage time. Bars share one scale with the landmark.
  const sorted = useMemo(() => [...sites].sort((a, b) => b.minutes - a.minutes), [sites]);
  const maxMinutes = Math.max(sorted[0]?.minutes ?? 0, studio.minutes, 1);
  /** Ordinary sites visited today — the landmark is counted as a domain, not a site. */
  const siteCount = summary.domains - (hasStudio ? 1 : 0);
  const [chartOpen, setChartOpen] = useState(true);

  if (!skyline) {
    return (
      <SummaryView
        sites={sites}
        studio={studio}
        totals={totals}
        status={status}
        onFullSkyline={onFullSkyline}
        onRetry={onRetry}
      />
    );
  }

  const selectedSite = selected?.kind === "site" ? selected.site : null;
  const landmarkSelected = selected?.kind === "landmark";
  const hoveredSite = hovered?.kind === "site" ? hovered.site : null;
  const landmarkHovered = hovered?.kind === "landmark";

  return (
    <>
      {/* ── Top bar: brand + stats / live badge ── */}
      <div className="pointer-events-none absolute left-0 top-0 z-10 flex w-full flex-wrap items-start justify-between gap-4 p-6">
        <div className="pointer-events-auto">
          <Brand />
          <div className="mt-5 flex gap-2">
            <StatCard label="Total Focus" value={formatMinutes(summary.minutes)} accent="cyan" />
            <StatCard label="Sites" value={String(summary.domains)} accent="fuchsia" />
            <StatCard label="Visits" value={String(summary.visits)} accent="violet" />
          </div>
        </div>

        <div className="pointer-events-auto flex items-stretch gap-2">
          {compact && (
            <button
              onClick={onBackToSummary}
              title="Back to the summary"
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-3 text-xs text-slate-300 backdrop-blur-md transition hover:border-white/20 hover:text-white"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 12H5" />
                <path d="m12 19-7-7 7-7" />
              </svg>
              Summary
            </button>
          )}
          <FullscreenButton />
          <FeedBadge status={status} today={today} />
        </div>
      </div>

      {/* ── Loading / empty / error states (extension only) ── */}
      {status === "loading" && (
        <CenterNotice title="Building your skyline…" body="Reading today's browsing history from Chrome." />
      )}
      {status === "error" && (
        <CenterNotice
          title="Couldn't read your browsing history"
          body="Chrome declined the history request. Check that history is enabled and the extension still has its permission, then try again."
          action={<RetryButton onRetry={onRetry} />}
        />
      )}
      {status === "ready" && !hasAnything && (
        <CenterNotice
          title="No skyline yet"
          body="Nothing has been browsed today. Visit a few sites and reopen — each one becomes a tower."
        />
      )}

      {/* ── Top-right: usage-time bar chart (proportional, high → low) ── */}
      {hasAnything && (
        <div
          className={`pointer-events-auto absolute right-6 top-24 z-10 w-[300px] max-w-[calc(100vw-3rem)] flex-col rounded-2xl border border-white/10 bg-slate-950/70 backdrop-blur-md ${chartOpen && !selected ? "flex" : "hidden"}`}
          style={{ maxHeight: "62vh" }}
        >
          <div className="border-b border-white/5 px-4 pb-3 pt-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                Skyline Census
              </h3>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-slate-500">{sites.length} towers</span>
                <button
                  onClick={() => setChartOpen(false)}
                  className="rounded-md p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
                  aria-label="Hide chart"
                >
                  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold tabular-nums text-cyan-300 glow-cyan">
                {formatMinutes(summary.minutes)}
              </span>
              <span className="text-[10px] text-slate-500">tracked today</span>
            </div>
          </div>

          <ol className="flex-1 space-y-0.5 overflow-y-auto px-2 py-2">
            {/* The landmark leads the list: it is the studio's sites counted as one, not a rank. */}
            <li
              onMouseEnter={() => onBarHover({ kind: "landmark" })}
              onMouseLeave={() => onBarHover(null)}
              onClick={onBarSelectLandmark}
              className={`cursor-pointer rounded-lg border-b border-white/[0.06] px-2 py-2 transition-colors ${
                landmarkHovered
                  ? "bg-white/[0.08]"
                  : landmarkSelected
                    ? "bg-white/[0.05]"
                    : "bg-white/[0.02] hover:bg-white/[0.05]"
              } ${landmarkSelected ? "ring-1 ring-white/15" : ""}`}
            >
              <div className="flex items-center gap-2">
                <span className="w-4 flex-none text-center text-[11px] leading-none text-slate-200">★</span>
                <span
                  className="h-1.5 w-1.5 flex-none rounded-full"
                  style={{ backgroundColor: PLATINUM, boxShadow: `0 0 7px ${PLATINUM}` }}
                />
                <span className="flex-1 truncate text-[11px] font-semibold text-slate-100">{LANDMARK_NAME}</span>
                <span
                  className="font-mono text-[10px] tabular-nums"
                  style={{ color: landmarkHovered || landmarkSelected ? PLATINUM : "#94a3b8" }}
                >
                  {formatMinutes(studio.minutes)}
                </span>
              </div>
              <div className="ml-6 mt-1 h-[7px] overflow-hidden rounded-full bg-white/[0.04]">
                <div
                  className="h-full rounded-full transition-[width,box-shadow] duration-300"
                  style={{
                    width: `${(studio.minutes / maxMinutes) * 100}%`,
                    background: `linear-gradient(90deg, #7dd3fc, ${PLATINUM})`,
                    boxShadow: landmarkHovered || landmarkSelected ? "0 0 12px #cbd5e1aa" : "0 0 5px #cbd5e144",
                  }}
                />
              </div>
              <div className="ml-6 mt-1 truncate text-[10px] text-slate-500">
                {hasStudio
                  ? `Studio portal · ${floorsLit(studio.minutes)} of ${LANDMARK_FLOORS - 1} floors lit`
                  : "Studio portal · no time yet"}
              </div>
            </li>

            {sorted.map((site, i) => (
              <SiteRow
                key={site.id}
                site={site}
                rank={i}
                maxMinutes={maxMinutes}
                active={hoveredSite?.id === site.id}
                selected={selectedSite?.id === site.id}
                onHover={(s) => onBarHover(s ? { kind: "site", site: s } : null)}
                onSelect={onBarSelect}
              />
            ))}
          </ol>

          <div className="border-t border-white/5 px-4 py-2.5 text-[10px] leading-relaxed text-slate-500">
            {siteCount > sites.length && (
              <>
                Top {sites.length} of {siteCount} sites.{" "}
              </>
            )}
            Bar length ∝ time on site. Hover to spotlight a tower, click to inspect.
          </div>
        </div>
      )}

      {/* ── Pop-up button: bring the bar chart back when hidden ── */}
      {hasAnything && !chartOpen && !selected && (
        <button
          onClick={() => setChartOpen(true)}
          className="pointer-events-auto absolute right-6 top-24 z-10 flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-xs text-slate-200 backdrop-blur-md transition hover:border-white/20 hover:bg-slate-900/80"
          aria-label="Show chart"
        >
          <svg className="h-4 w-4 text-cyan-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 3v18h18" />
            <path d="M7 14v4" />
            <path d="M12 9v9" />
            <path d="M17 5v13" />
          </svg>
          <span>Census</span>
        </button>
      )}

      {/* ── Bottom: category filter / legend ── */}
      <div className="pointer-events-auto absolute bottom-0 left-0 right-0 z-10 flex flex-col items-center gap-3 p-6">
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/10 bg-slate-950/70 px-3 py-2 backdrop-blur-md">
          <button
            onClick={() => onCategoryFilter(null)}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              categoryFilter === null
                ? "bg-white text-slate-900"
                : "text-slate-300 hover:bg-white/10"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-gradient-to-r from-cyan-400 to-fuchsia-400" />
            All
          </button>
          {(Object.keys(CATEGORY_META) as SiteCategory[]).map((cat) => {
            const meta = CATEGORY_META[cat];
            const active = categoryFilter === cat;
            const count = sites.filter((s) => s.category === cat).length;
            return (
              <button
                key={cat}
                onClick={() => onCategoryFilter(active ? null : cat)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  active ? "text-white" : "text-slate-300 hover:bg-white/10"
                }`}
                style={active ? { backgroundColor: meta.color + "33", boxShadow: `0 0 0 1px ${meta.color}88 inset` } : undefined}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: meta.emissive, boxShadow: `0 0 8px ${meta.emissive}` }} />
                {meta.label}
                <span className="text-slate-500">{count}</span>
              </button>
            );
          })}
        </div>
        <div className="text-[11px] text-slate-500">
          Drag to rotate · Scroll to zoom · Hover a tower · Click to inspect
        </div>
      </div>

      {/* ── Hover tooltip following the cursor ── */}
      {hovered && !selected && (
        <CursorTooltip mouse={mouse}>
          {hoveredSite ? <SiteTooltip site={hoveredSite} /> : <LandmarkTooltip studio={studio} />}
        </CursorTooltip>
      )}

      {/* ── Selected detail panel ──
          Framed between the top badges and the bottom legend so it never
          covers either, and scrolling inside that frame when it is taller. */}
      {selected && (
        <div className="pointer-events-none absolute inset-x-0 bottom-24 top-24 z-20 flex justify-end px-6">
          <div className="pointer-events-auto max-h-full w-80 max-w-full overflow-y-auto rounded-2xl border border-white/10 bg-slate-950/85 p-5 shadow-2xl backdrop-blur-lg fade-in">
            {selectedSite ? (
              <SiteDetail site={selectedSite} onClose={onCloseDetail} onFocus={() => onFocus(selected)} />
            ) : (
              <LandmarkDetail studio={studio} onClose={onCloseDetail} onFocus={() => onFocus(selected)} />
            )}
          </div>
        </div>
      )}
    </>
  );
}

interface SiteRowProps {
  site: SiteData;
  rank: number;
  /** The longest bar in the list: every row is scaled against it. */
  maxMinutes: number;
  active?: boolean;
  selected?: boolean;
  onHover: (site: SiteData | null) => void;
  onSelect: (site: SiteData) => void;
}

/** One tower in the usage-time list: rank, name, time, and a bar ∝ time. */
function SiteRow({ site, rank, maxMinutes, active, selected, onHover, onSelect }: SiteRowProps) {
  const meta = CATEGORY_META[site.category];
  const pct = (site.minutes / maxMinutes) * 100;
  return (
    <li
      onMouseEnter={() => onHover(site)}
      onMouseLeave={() => onHover(null)}
      onClick={() => onSelect(site)}
      className={`cursor-pointer rounded-lg px-2 py-1.5 transition-colors ${
        active ? "bg-white/[0.07]" : selected ? "bg-white/[0.05]" : "hover:bg-white/[0.04]"
      } ${selected ? "ring-1 ring-white/15" : ""}`}
    >
      <div className="flex items-center gap-2">
        <span className="w-4 flex-none text-right font-mono text-[9px] text-slate-500">
          {String(rank + 1).padStart(2, "0")}
        </span>
        <span
          className="h-1.5 w-1.5 flex-none rounded-full"
          style={{ backgroundColor: meta.emissive, boxShadow: `0 0 6px ${meta.emissive}` }}
        />
        <span className="flex-1 truncate text-[11px] text-slate-200">{site.domain}</span>
        <span
          className="font-mono text-[10px] tabular-nums"
          style={{ color: active || selected ? meta.accent : "#94a3b8" }}
        >
          {formatMinutes(site.minutes)}
        </span>
      </div>
      <div className="ml-6 mt-1 h-[7px] overflow-hidden rounded-full bg-white/[0.04]">
        <div
          className="h-full rounded-full transition-[width,box-shadow] duration-300"
          style={{
            width: `${pct}%`,
            background: `linear-gradient(90deg, ${meta.color}cc, ${meta.emissive})`,
            boxShadow: active || selected ? `0 0 12px ${meta.emissive}aa` : `0 0 5px ${meta.emissive}44`,
          }}
        />
      </div>
    </li>
  );
}

function SiteDetail({
  site,
  onClose,
  onFocus,
}: {
  site: SiteData;
  onClose: () => void;
  onFocus: () => void;
}) {
  const meta = CATEGORY_META[site.category];
  const style = STYLE_META[displayStyle(site)];
  return (
    <>
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">
            {meta.label} · {style.icon} {style.label}
          </div>
          <h2 className="mt-1 text-xl font-bold text-white">{site.name}</h2>
          <div className="text-xs text-slate-400">{site.domain}</div>
        </div>
        <CloseButton onClick={onClose} />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <MiniStat label="Time Today" value={formatMinutes(site.minutes)} color={meta.emissive} big />
        <MiniStat label="Visits" value={String(site.visits)} color={meta.accent} />
        <MiniStat
          label="Avg / Visit"
          value={formatAverage(site.visits > 0 ? site.minutes / site.visits : 0)}
          color={meta.color}
        />
        <MiniStat label="Peak Hour" value={site.peakHour ?? "—"} color={meta.emissive} />
      </div>

      {site.hourly && (
        <div className="mt-5">
          <div className="mb-2 text-[10px] uppercase tracking-wider text-slate-500">Activity · Today, by hour</div>
          <Sparkline values={site.hourly} color={meta.emissive} />
          <HourAxis />
        </div>
      )}

      <div className="mt-4 flex gap-2">
        <button
          onClick={onFocus}
          className="flex-1 rounded-lg border border-white/10 bg-white/5 py-2 text-xs text-slate-200 transition hover:bg-white/10"
        >
          Focus This Site
        </button>
        {/* Where the site was actually visited: http://localhost:3000 stays http and keeps its port. */}
        <a
          href={site.url ?? `https://${site.domain}/`}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg px-3 py-2 text-xs transition hover:bg-white/10"
          style={{ color: meta.emissive }}
        >
          Open ↗
        </a>
      </div>
    </>
  );
}

/**
 * The landmark's panel: the figures any tower's panel shows, for the studio's
 * sites counted as one. Only "Open" is different — it is the portal to the
 * studio's blog. Rendered inside the shared detail frame.
 */
function LandmarkDetail({
  studio,
  onClose,
  onFocus,
}: {
  studio: StudioSummary;
  onClose: () => void;
  onFocus: () => void;
}) {
  // Studio time turns lights on across the tower; this is how many are on.
  const lit = floorsLit(studio.minutes);
  const litPct = Math.round((lit / (LANDMARK_FLOORS - 1)) * 100);

  return (
    <>
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-wider" style={{ color: PLATINUM }}>
            ★ Studio portal
          </div>
          <h2 className="mt-1 text-xl font-bold leading-tight text-white">{LANDMARK_NAME}</h2>
          <div className="text-xs text-slate-400">
            {STUDIO_PAGES_HOST} · *.{STUDIO_WORKERS_SUFFIX}
          </div>
        </div>
        <CloseButton onClick={onClose} />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <MiniStat label="Time Today" value={formatMinutes(studio.minutes)} color={PLATINUM} big />
        <MiniStat label="Visits" value={String(studio.visits)} color="#cbd5e1" />
        <MiniStat
          label="Avg / Visit"
          value={formatAverage(studio.visits > 0 ? studio.minutes / studio.visits : 0)}
          color="#e2e8f0"
        />
        <MiniStat label="Peak Hour" value={studio.peakHour ?? "—"} color={PLATINUM} />
      </div>

      {studio.hourly.some((m) => m > 0) && (
        <div className="mt-5">
          <div className="mb-2 text-[10px] uppercase tracking-wider text-slate-500">Activity · Today, by hour</div>
          <Sparkline values={studio.hourly} color={PLATINUM} />
          <HourAxis />
        </div>
      )}

      <div className="mt-5">
        <div className="flex items-center gap-2">
          <span className="flex-none text-[10px] uppercase tracking-wider text-slate-500">
            Floors lit{" "}
            <span className="normal-case tracking-normal text-slate-600">
              · all at {STUDIO_FULL_MINUTES} min
            </span>
          </span>
          <div className="h-[6px] flex-1 overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{ width: `${litPct}%`, background: `linear-gradient(90deg, #7dd3fc, ${PLATINUM})` }}
            />
          </div>
          <span className="w-9 flex-none text-right font-mono text-[10px] tabular-nums text-slate-400">{litPct}%</span>
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        <button
          onClick={onFocus}
          className="flex-1 rounded-lg border border-white/10 bg-white/5 py-2 text-xs text-slate-200 transition hover:bg-white/10"
        >
          Focus the landmark
        </button>
        <a
          href={STUDIO_PORTAL_URL}
          target="_blank"
          rel="noopener noreferrer"
          title={`Open ${STUDIO_PORTAL_URL}`}
          className="rounded-lg px-3 py-2 text-xs transition hover:bg-white/10"
          style={{ color: PLATINUM }}
        >
          Open ↗
        </a>
      </div>
      <p className="mt-2.5 text-[10px] leading-relaxed text-slate-500">
        Every page under {STUDIO_PAGES_HOST} and *.{STUDIO_WORKERS_SUFFIX} counts as one site. Open
        leads to the studio&apos;s blog.
      </p>
    </>
  );
}

function MiniStat({
  label,
  value,
  color,
  big,
}: {
  label: string;
  value: string;
  color: string;
  big?: boolean;
}) {
  return (
    <div className="rounded-lg border border-white/5 bg-white/[0.02] p-3">
      <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
      <div
        className={`font-bold tabular-nums ${big ? "text-2xl" : "text-lg"}`}
        style={{ color }}
      >
        {value}
      </div>
    </div>
  );
}

function HourAxis() {
  return (
    <div className="mt-1 flex justify-between font-mono text-[9px] text-slate-600">
      {["00", "06", "12", "18", "24"].map((h) => (
        <span key={h}>{h}</span>
      ))}
    </div>
  );
}

/** One line chart of per-hour time, scaled to its busiest hour. */
function Sparkline({ values, color }: { values: number[]; color: string }) {
  const id = `grad-${color.replace("#", "")}`;
  const W = 280;
  const H = 50;
  const max = Math.max(0, ...values);
  const points = values.map((v, i) => {
    const x = (i / Math.max(1, values.length - 1)) * W;
    const y = H - 2 - (max > 0 ? v / max : 0) * (H - 6);
    return [x, y] as const;
  });
  const path = points
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");
  const areaPath = `${path} L${W},${H} L0,${H} Z`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-12 w-full" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.5" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${id})`} />
      <path d={path} fill="none" stroke={color} strokeWidth="1.5" />
    </svg>
  );
}

function SiteTooltip({ site }: { site: SiteData }) {
  const meta = CATEGORY_META[site.category];
  const style = STYLE_META[displayStyle(site)];
  return (
    <div className="min-w-[210px]">
      <div className="flex items-center gap-2">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: meta.emissive, boxShadow: `0 0 10px ${meta.emissive}` }}
        />
        <span className="text-[10px] uppercase tracking-wider" style={{ color: meta.accent }}>
          {meta.label}
        </span>
      </div>
      <div className="mt-1 text-base font-bold text-white">{site.name}</div>
      <div className="flex items-center gap-1.5 text-xs text-slate-400">
        <span>{site.domain}</span>
        <span className="text-slate-600">·</span>
        <span>{style.icon} {style.label}</span>
      </div>
      <div className="mt-3 flex items-end justify-between gap-6">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Time</div>
          <div className="text-xl font-bold tabular-nums text-white">{formatMinutes(site.minutes)}</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Visits</div>
          <div className="text-xl font-bold tabular-nums text-white">{site.visits}</div>
        </div>
      </div>
    </div>
  );
}

function LandmarkTooltip({ studio }: { studio: StudioSummary }) {
  return (
    <div className="min-w-[230px]">
      <div className="flex items-center gap-2">
        <span className="text-[13px] leading-none text-slate-200">★</span>
        <span className="text-[10px] uppercase tracking-wider" style={{ color: PLATINUM }}>
          Studio portal
        </span>
      </div>
      <div className="mt-1 text-base font-bold text-white">{LANDMARK_NAME}</div>
      <div className="text-xs text-slate-400">
        {STUDIO_PAGES_HOST} · *.{STUDIO_WORKERS_SUFFIX}
      </div>
      <div className="mt-3 flex items-end justify-between gap-6">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Time</div>
          <div className="text-xl font-bold tabular-nums text-white">{formatMinutes(studio.minutes)}</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Visits</div>
          <div className="text-xl font-bold tabular-nums text-white">{studio.visits}</div>
        </div>
      </div>
    </div>
  );
}
