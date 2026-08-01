import { useMemo, useState } from "react";
import type { SiteData, SiteCategory } from "../data/mockData";
import { CATEGORY_META, STYLE_META, formatMinutes } from "../data/mockData";

interface OverlayProps {
  sites: SiteData[];
  hoveredSite: SiteData | null;
  selectedSite: SiteData | null;
  categoryFilter: SiteCategory | null;
  onCategoryFilter: (c: SiteCategory | null) => void;
  onCloseDetail: () => void;
  onBarHover: (s: SiteData | null) => void;
  onBarSelect: (s: SiteData) => void;
  mouse: { x: number; y: number };
  loading?: boolean;
}

export default function Overlay({
  sites,
  hoveredSite,
  selectedSite,
  categoryFilter,
  onCategoryFilter,
  onCloseDetail,
  onBarHover,
  onBarSelect,
  mouse,
  loading = false,
}: OverlayProps) {
  const [chartOpen, setChartOpen] = useState(true);
  const today = new Date().toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const totals = useMemo(() => {
    const totalMinutes = sites.reduce((a, s) => a + s.minutes, 0);
    const totalVisits = sites.reduce((a, s) => a + s.visits, 0);
    return { totalMinutes, totalVisits, siteCount: sites.length };
  }, [sites]);

  // High → low by usage time
  const sorted = useMemo(() => [...sites].sort((a, b) => b.minutes - a.minutes), [sites]);
  const maxMinutes = sorted[0]?.minutes ?? 1;

  return (
    <>
      {/* ── Top bar: brand + stats / live badge ── */}
      <div className="pointer-events-none absolute left-0 top-0 z-10 flex w-full items-start justify-between p-6">
        <div className="pointer-events-auto">
          <div className="flex items-center gap-3.5">
            <div className="relative h-11 w-11">
              {/* outer pulse glow */}
              <div className="pulse-ring absolute inset-0 rounded-2xl bg-gradient-to-br from-cyan-400/40 via-blue-500/30 to-fuchsia-500/40 blur-md" />
              {/* base tile */}
              <div className="relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-cyan-400 via-blue-500 to-fuchsia-500 shadow-lg shadow-fuchsia-500/30">
                {/* inner highlight + depth */}
                <div className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/45" />
                <div className="pointer-events-none absolute inset-0 rounded-2xl shadow-[inset_0_1px_3px_rgba(255,255,255,0.5),inset_0_-7px_14px_rgba(0,0,0,0.4)]" />
                {/* shimmer sweep */}
                <div className="logo-sweep pointer-events-none absolute inset-0" />
                {/* glyph */}
                <svg viewBox="0 0 24 24" className="relative h-6 w-6 text-white" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                  {/* crescent moon */}
                  <path d="M18.5 3.8a5.2 5.2 0 1 0 1.6 8.4A6.4 6.4 0 1 1 18.5 3.8Z" fill="currentColor" stroke="none" opacity={0.92} />
                  {/* skyline */}
                  <path d="M2 21h20" />
                  <path d="M4 21v-5l2-1.5 2 1.5v5" />
                  <path d="M10 21v-9l3-2 3 2v9" />
                  <path d="M18 21v-7h2v7" />
                  {/* twinkling windows */}
                  <circle cx="12" cy="14" r="0.55" fill="#fde68a" stroke="none" className="logo-win logo-win-1" />
                  <circle cx="13.6" cy="16" r="0.55" fill="#fde68a" stroke="none" className="logo-win logo-win-2" />
                  <circle cx="6" cy="17.5" r="0.55" fill="#fde68a" stroke="none" className="logo-win logo-win-3" />
                  <circle cx="19" cy="16.5" r="0.5" fill="#fde68a" stroke="none" className="logo-win logo-win-2" />
                </svg>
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
              <h1 className="relative text-[1.6rem] font-extrabold leading-none tracking-tight text-white glow-cyan">
                Work Skyline
              </h1>
              <p className="relative mt-1 text-[10px] font-medium uppercase tracking-[0.22em] text-slate-400">
                Your browser history, built as a city
              </p>
            </div>
          </div>

          <div className="mt-5 flex gap-2">
            <StatCard label="Total Focus" value={formatMinutes(totals.totalMinutes)} accent="cyan" />
            <StatCard label="Sites" value={String(totals.siteCount)} accent="fuchsia" />
            <StatCard label="Visits" value={String(totals.totalVisits)} accent="violet" />
          </div>
        </div>

        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-xs text-slate-300 backdrop-blur-md">
            <div className="mb-1 flex items-center gap-2 text-[10px] uppercase tracking-wider text-slate-500">
              <span
                className={`h-1.5 w-1.5 animate-pulse rounded-full ${
                  loading ? "bg-amber-400" : "bg-emerald-400"
                }`}
              />
              {loading ? "Syncing · reading history" : "Live · Chrome Extension Feed"}
            </div>
            <div className="text-slate-200">Today · {today}</div>
          </div>
        </div>
      </div>

      {/* ── Top-right: usage-time bar chart (proportional, high → low) ── */}
      <div
        className={`pointer-events-auto absolute right-6 top-24 z-10 w-[300px] flex-col rounded-2xl border border-white/10 bg-slate-950/70 backdrop-blur-md ${chartOpen && !selectedSite ? "flex" : "hidden"}`}
        style={{ maxHeight: "62vh" }}
      >
        <div className="border-b border-white/5 px-4 pb-3 pt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Skyline Census
            </h3>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-slate-500">{totals.siteCount} towers</span>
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
              {formatMinutes(totals.totalMinutes)}
            </span>
            <span className="text-[10px] text-slate-500">tracked today</span>
          </div>
        </div>

        <ol className="flex-1 space-y-0.5 overflow-y-auto px-2 py-2">
          {sorted.map((site, i) => {
            const meta = CATEGORY_META[site.category];
            const pct = (site.minutes / maxMinutes) * 100;
            const active = hoveredSite?.id === site.id;
            const selected = selectedSite?.id === site.id;
            return (
              <li
                key={site.id}
                onMouseEnter={() => onBarHover(site)}
                onMouseLeave={() => onBarHover(null)}
                onClick={() => onBarSelect(site)}
                className={`cursor-pointer rounded-lg px-2 py-1.5 transition-colors ${
                  active ? "bg-white/[0.07]" : selected ? "bg-white/[0.05]" : "hover:bg-white/[0.04]"
                } ${selected ? "ring-1 ring-white/15" : ""}`}
              >
                <div className="flex items-center gap-2">
                  <span className="w-4 flex-none text-right font-mono text-[9px] text-slate-500">
                    {String(i + 1).padStart(2, "0")}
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
          })}
        </ol>

        <div className="border-t border-white/5 px-4 py-2.5 text-[10px] leading-relaxed text-slate-500">
          Bar length ∝ time on site. Hover to spotlight a tower, click to inspect.
        </div>
      </div>

      {/* ── Pop-up button: bring the bar chart back when hidden ── */}
      {!chartOpen && !selectedSite && (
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
      {hoveredSite && !selectedSite && (
        <div
          className="fade-in pointer-events-none absolute z-20 rounded-xl border border-white/15 bg-slate-950/90 px-4 py-3 shadow-2xl backdrop-blur-md"
          style={{
            left: Math.min(mouse.x + 16, window.innerWidth - 280),
            top: Math.min(mouse.y + 16, window.innerHeight - 130),
          }}
        >
          <HoverTooltip site={hoveredSite} />
        </div>
      )}

      {/* ── Selected detail panel ── */}
      {selectedSite && (
        <div className="pointer-events-auto absolute right-6 top-1/2 z-20 w-80 -translate-y-1/2 rounded-2xl border border-white/10 bg-slate-950/85 p-5 shadow-2xl backdrop-blur-lg fade-in">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">
                {CATEGORY_META[selectedSite.category].label} · {STYLE_META[selectedSite.buildingStyle].icon} {STYLE_META[selectedSite.buildingStyle].label}
              </div>
              <h2 className="mt-1 text-xl font-bold text-white">{selectedSite.name}</h2>
              <div className="text-xs text-slate-400">{selectedSite.domain}</div>
            </div>
            <button
              onClick={onCloseDetail}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Close"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <MiniStat
              label="Time Today"
              value={formatMinutes(selectedSite.minutes)}
              color={CATEGORY_META[selectedSite.category].emissive}
              big
            />
            <MiniStat
              label="Visits"
              value={String(selectedSite.visits)}
              color={CATEGORY_META[selectedSite.category].accent}
            />
            <MiniStat
              label="Avg / Visit"
              value={formatMinutes(Math.round(selectedSite.minutes / selectedSite.visits))}
              color={CATEGORY_META[selectedSite.category].color}
            />
            <MiniStat
              label="Peak Hour"
              value={selectedSite.peakHour ?? "—"}
              color={CATEGORY_META[selectedSite.category].emissive}
            />
          </div>

          <div className="mt-5">
            <div className="mb-2 text-[10px] uppercase tracking-wider text-slate-500">
              Activity · Last 24h
            </div>
            <Sparkline seed={selectedSite.domain} color={CATEGORY_META[selectedSite.category].emissive} />
          </div>

          <div className="mt-4 flex gap-2">
            <button className="flex-1 rounded-lg border border-white/10 bg-white/5 py-2 text-xs text-slate-200 transition hover:bg-white/10">
              Focus This Site
            </button>
            <button
              className="rounded-lg px-3 py-2 text-xs transition hover:bg-white/10"
              style={{ color: CATEGORY_META[selectedSite.category].emissive }}
            >
              Open ↗
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function StatCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: "cyan" | "fuchsia" | "violet";
}) {
  const colors = {
    cyan: "from-cyan-400/20 to-cyan-400/0 text-cyan-300 border-cyan-400/20",
    fuchsia: "from-fuchsia-500/20 to-fuchsia-500/0 text-fuchsia-300 border-fuchsia-500/20",
    violet: "from-violet-500/20 to-violet-500/0 text-violet-300 border-violet-500/20",
  }[accent];
  return (
    <div className={`rounded-xl border bg-gradient-to-br ${colors} px-3 py-2 backdrop-blur-md`}>
      <div className="text-[10px] uppercase tracking-wider opacity-70">{label}</div>
      <div className="text-lg font-bold tabular-nums">{value}</div>
    </div>
  );
}

function HoverTooltip({ site }: { site: SiteData }) {
  const meta = CATEGORY_META[site.category];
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
        <span>{STYLE_META[site.buildingStyle].icon} {STYLE_META[site.buildingStyle].label}</span>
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

function Sparkline({ seed, color }: { seed: string; color: string }) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const rand = (() => {
    let a = h >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })();

  const points = Array.from({ length: 24 }, (_, i) => {
    const base = Math.sin(i / 3) * 0.3 + 0.4;
    return Math.max(0.05, Math.min(1, base + (rand() - 0.5) * 0.5));
  });

  const W = 280;
  const H = 50;
  const path = points
    .map((p, i) => {
      const x = (i / (points.length - 1)) * W;
      const y = H - p * H;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const areaPath = `${path} L${W},${H} L0,${H} Z`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-12 w-full">
      <defs>
        <linearGradient id={`grad-${seed}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.5" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#grad-${seed})`} />
      <path d={path} fill="none" stroke={color} strokeWidth="1.5" />
    </svg>
  );
}
