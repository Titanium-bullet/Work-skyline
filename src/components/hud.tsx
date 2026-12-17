import { useEffect, useState } from "react";
import logo from "../assets/logo.png";
import { litFloors } from "../data/studio";
import type { FeedStatus } from "./selection";
import { LANDMARK_FLOORS } from "./Landmark";

/**
 * Pieces the two layouts share: the skyline's HUD (Overlay.tsx) and the
 * summary shown in a window too small for the city (Summary.tsx).
 */

const FEED_BADGE: Record<FeedStatus, { dot: string; label: string }> = {
  loading: { dot: "bg-amber-400", label: "Reading history…" },
  ready: { dot: "bg-emerald-400", label: "Live · Chrome History" },
  error: { dot: "bg-rose-400", label: "History unavailable" },
  demo: { dot: "bg-violet-400", label: "Demo · Sample data" },
};

export const PLATINUM = "#e6ebf2";

/** Today's date, the way the feed badge shows it. */
export function todayLabel(): string {
  return new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

/** The window's size in CSS pixels, kept current across resizes. */
export function useWindowSize(): { width: number; height: number } {
  const [size, setSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  useEffect(() => {
    const update = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return size;
}

/**
 * Storeys with their lights on, the always-lit crown excluded — counted the
 * way the tower counts them, so a figure on screen always matches the model.
 */
export function floorsLit(minutes: number): number {
  return Math.max(0, litFloors(minutes, LANDMARK_FLOORS).filter(Boolean).length - 1);
}

/** Logo tile and title. */
export function Brand() {
  return (
    <div className="flex items-center gap-3.5">
      <div className="relative h-11 w-11">
        {/* outer pulse glow */}
        <div className="pulse-ring absolute inset-0 rounded-2xl bg-gradient-to-br from-slate-300/40 via-cyan-400/25 to-fuchsia-500/25 blur-md" />
        {/* base tile */}
        <div className="relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-slate-700 via-slate-800 to-slate-950 shadow-lg shadow-cyan-500/20 ring-1 ring-inset ring-white/40">
          {/* inner highlight + depth */}
          <div className="pointer-events-none absolute inset-0 rounded-2xl shadow-[inset_0_1px_3px_rgba(255,255,255,0.4),inset_0_-7px_14px_rgba(0,0,0,0.45)]" />
          <img src={logo} alt="" draggable={false} className="relative h-9 w-9 select-none" />
        </div>
      </div>
      <div className="relative">
        {/* faint distant skyline behind the title */}
        <svg className="pointer-events-none absolute -top-1 left-0 h-12 w-48 text-white/[0.045]" viewBox="0 0 192 48" preserveAspectRatio="none" fill="currentColor">
          <rect x="0" y="30" width="10" height="18" />
          <rect x="12" y="18" width="10" height="30" />
          <rect x="24" y="24" width="10" height="24" />
          <rect x="36" y="6" width="13" height="42" />
          <rect x="51" y="20" width="10" height="28" />
          <rect x="63" y="14" width="10" height="34" />
          <rect x="75" y="26" width="10" height="22" />
          <rect x="87" y="4" width="15" height="44" />
          <rect x="104" y="22" width="10" height="26" />
          <rect x="116" y="16" width="10" height="32" />
          <rect x="128" y="9" width="13" height="39" />
          <rect x="143" y="24" width="10" height="24" />
          <rect x="155" y="18" width="10" height="30" />
          <rect x="167" y="26" width="10" height="22" />
          <rect x="179" y="20" width="10" height="28" />
        </svg>
        <h1 className="font-display relative text-[2rem] font-bold leading-[0.95] tracking-wide text-shimmer">
          Titanium Skyline
        </h1>
        <p className="relative mt-1.5 text-[10px] font-medium uppercase tracking-[0.22em] text-slate-400">
          Your browser history, built as a city
        </p>
      </div>
    </div>
  );
}

/** Where the data comes from, and which day it describes. */
export function FeedBadge({ status, today }: { status: FeedStatus; today: string }) {
  const badge = FEED_BADGE[status];
  return (
    <div className="rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-xs text-slate-300 backdrop-blur-md">
      <div className="mb-1 flex items-center gap-2 text-[10px] uppercase tracking-wider text-slate-500">
        <span className={`h-1.5 w-1.5 animate-pulse rounded-full ${badge.dot}`} />
        {badge.label}
      </div>
      <div className="text-slate-200">Today · {today}</div>
    </div>
  );
}

export function RetryButton({ onRetry }: { onRetry: () => void }) {
  return (
    <button
      onClick={onRetry}
      className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-200 transition hover:bg-white/10"
    >
      Retry
    </button>
  );
}

export function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
      aria-label="Close"
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 6 6 18M6 6l12 12" />
      </svg>
    </button>
  );
}

/** One of the city's neon accents, for a stat card over the skyline. */
const STAT_ACCENTS = {
  cyan: "border-cyan-400/20 bg-gradient-to-br from-cyan-400/20 to-cyan-400/0 text-cyan-300",
  fuchsia: "border-fuchsia-500/20 bg-gradient-to-br from-fuchsia-500/20 to-fuchsia-500/0 text-fuchsia-300",
  violet: "border-violet-500/20 bg-gradient-to-br from-violet-500/20 to-violet-500/0 text-violet-300",
};

/**
 * A headline number. Over the skyline each card takes one of the city's
 * accents; on the summary page all three are the same deep-navy glass.
 */
export function StatCard({
  label,
  value,
  accent = "cyan",
  tone = "accent",
}: {
  label: string;
  value: string;
  accent?: keyof typeof STAT_ACCENTS;
  tone?: "accent" | "navy";
}) {
  if (tone === "navy") {
    return (
      <div className="card-navy px-3 py-2 backdrop-blur-md">
        <div className="truncate text-[10px] uppercase tracking-wider text-[#8b9cba]/90">{label}</div>
        <div
          className="truncate text-lg font-bold tabular-nums text-[#dce3ef]"
          style={{ textShadow: "0 0 12px rgba(120,146,200,0.26)" }}
        >
          {value}
        </div>
      </div>
    );
  }
  return (
    <div className={`rounded-xl border px-3 py-2 backdrop-blur-md ${STAT_ACCENTS[accent]}`}>
      <div className="truncate text-[10px] uppercase tracking-wider opacity-70">{label}</div>
      <div className="text-lg font-bold tabular-nums">{value}</div>
    </div>
  );
}
