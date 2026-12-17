import { useEffect, useRef, useState } from "react";
import Scene from "./components/Scene";
import Overlay from "./components/Overlay";
import ErrorBoundary from "./components/ErrorBoundary";
import { MOCK_SITES, MOCK_STUDIO } from "./data/mockData";
import type { SiteCategory, SiteData, StudioSummary } from "./data/mockData";
import { loadTodayHistory, isExtensionEnv, type TodayHistory } from "./data/historyProvider";
import { emptyStudio } from "./data/studio";
import {
  isCompactViewport,
  isSameSelection,
  type FeedStatus,
  type HoverTarget,
  type MousePos,
  type Selection,
} from "./components/selection";

function SceneUnavailable() {
  // Above the bottom legend rather than dead centre, where the loading /
  // empty / error notices sit — the two must never overlap.
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-28 z-[5] flex justify-center px-6">
      <div className="max-w-[340px] rounded-2xl border border-white/10 bg-slate-950/80 px-6 py-5 text-center backdrop-blur-md">
        <div className="text-sm font-semibold text-white">The 3D view couldn&apos;t start</div>
        <div className="mt-1 max-w-[260px] text-xs leading-relaxed text-slate-400">
          WebGL 2 isn&apos;t available in this browser or profile, so the city can&apos;t be drawn. The statistics are
          still accurate.
        </div>
      </div>
    </div>
  );
}

/**
 * R3F creates its WebGL renderer inside an un-awaited async call, so when the
 * context can't be made the failure surfaces as an unhandled rejection that no
 * React error boundary ever sees — the canvas would just stay silently empty.
 * Probe for WebGL 2 (the only version three.js supports) before mounting.
 */
function supportsWebGL(): boolean {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext(); // release the probe context
    return gl !== null;
  } catch {
    return false;
  }
}

/** True while the window is too small for the skyline. */
function useCompactViewport(): boolean {
  const [compact, setCompact] = useState(() => isCompactViewport(window.innerWidth, window.innerHeight));
  useEffect(() => {
    const update = () => setCompact(isCompactViewport(window.innerWidth, window.innerHeight));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return compact;
}

export default function App() {
  // The sample dataset belongs to the plain dev page only. Inside the
  // extension the skyline starts empty and then shows either real history or
  // an explicit empty / error state — never made-up sites labelled as live.
  const extension = isExtensionEnv();
  const [sites, setSites] = useState<SiteData[]>(() => (extension ? [] : MOCK_SITES));
  const [studio, setStudio] = useState<StudioSummary>(() => (extension ? emptyStudio() : MOCK_STUDIO));
  const [totals, setTotals] = useState<TodayHistory["totals"] | null>(null);
  const [status, setStatus] = useState<FeedStatus>(() => (extension ? "loading" : "demo"));
  const [retryKey, setRetryKey] = useState(0);
  const [webgl] = useState(supportsWebGL);

  const [categoryFilter, setCategoryFilter] = useState<SiteCategory | null>(null);
  const [hovered, setHovered] = useState<HoverTarget | null>(null);
  /** What the detail panel is showing: a tower, or the landmark. */
  const [selected, setSelected] = useState<Selection | null>(null);
  /** What to fly the camera to. A fresh object per request re-fires the flight. */
  const [focusRequest, setFocusRequest] = useState<Selection | null>(null);

  // In a small window the summary replaces the skyline. The user can still ask
  // for the skyline there; the wish lasts only while the window stays small.
  const compact = useCompactViewport();
  const [skylineWanted, setSkylineWanted] = useState(false);
  const showSkyline = !compact || skylineWanted;
  useEffect(() => {
    if (!compact) setSkylineWanted(false);
  }, [compact]);

  // The city can go away — the window shrank, or the user went back to the
  // summary — with the cursor still over a tower. A tower that is unmounted
  // never reports that the pointer left, so clear what it set behind it.
  useEffect(() => {
    if (showSkyline) return;
    setHovered(null);
    document.body.style.cursor = "";
  }, [showSkyline]);

  // Cursor position for the tooltip lives in a ref: holding it in state would
  // re-render the whole scene tree on every mousemove (~11 ms of work each).
  const mouse = useRef<MousePos>({ x: 0, y: 0 });
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      mouse.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener("mousemove", handler);
    return () => window.removeEventListener("mousemove", handler);
  }, []);

  // Pull real browsing history from chrome.history when running as an extension.
  // An empty result is a valid outcome (nothing browsed yet today); only a
  // rejected promise counts as an error.
  useEffect(() => {
    if (!extension) return;
    let cancelled = false;
    setStatus("loading");
    loadTodayHistory()
      .then(({ sites, studio, totals }) => {
        if (cancelled) return;
        setSites(sites);
        setStudio(studio);
        setTotals(totals);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [extension, retryKey]);

  // However the detail panel is closed, the camera returns to the overview.
  useEffect(() => {
    if (!selected) setFocusRequest(null);
  }, [selected]);

  // Clicking the tower that is already open closes its panel, as the close button does.
  const selectSite = (site: SiteData) =>
    setSelected((prev) => (isSameSelection(prev, { kind: "site", site }) ? null : { kind: "site", site }));
  const selectLandmark = () => setSelected((prev) => (prev?.kind === "landmark" ? null : { kind: "landmark" }));

  // The summary's way into the skyline: full screen if the browser allows it,
  // otherwise a fresh tab the user can size themselves. Either way the
  // skyline comes on in this window too, so the click always does something
  // visible — even where full screen is refused and pop-ups are blocked.
  const openFullSkyline = async () => {
    setSkylineWanted(true);
    try {
      await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    } catch {
      window.open(window.location.href, "_blank", "noopener");
    }
  };

  // Leaving a skyline that was asked for in a small window also leaves the
  // full screen it asked for.
  const backToSummary = () => {
    setSkylineWanted(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#05060a]">
      {/* 3D Canvas — not even mounted in a small window */}
      {showSkyline && (
        <ErrorBoundary fallback={<SceneUnavailable />}>
          {webgl ? (
            <Scene
              sites={sites}
              studio={studio}
              categoryFilter={categoryFilter}
              selected={selected}
              onHover={setHovered}
              onClick={(site) => (site ? selectSite(site) : setSelected(null))}
              onSelectLandmark={selectLandmark}
              focusRequest={focusRequest}
            />
          ) : (
            <SceneUnavailable />
          )}
        </ErrorBoundary>
      )}

      {/* UI Overlay: the skyline's HUD, or the summary in a small window */}
      <Overlay
        sites={sites}
        studio={studio}
        totals={totals}
        status={status}
        hovered={hovered}
        selected={selected}
        categoryFilter={categoryFilter}
        onCategoryFilter={setCategoryFilter}
        onCloseDetail={() => setSelected(null)}
        onBarHover={setHovered}
        onBarSelect={selectSite}
        onBarSelectLandmark={selectLandmark}
        onFocus={(s) => setFocusRequest(s.kind === "site" ? { kind: "site", site: { ...s.site } } : { kind: "landmark" })}
        onRetry={() => setRetryKey((k) => k + 1)}
        compact={compact}
        skyline={showSkyline}
        onFullSkyline={openFullSkyline}
        onBackToSummary={backToSummary}
        mouse={mouse}
      />

      {/* Subtle vignette */}
      {showSkyline && (
        <div
          className="pointer-events-none absolute inset-0 z-0"
          style={{
            background:
              "radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.55) 100%)",
          }}
        />
      )}
    </div>
  );
}
