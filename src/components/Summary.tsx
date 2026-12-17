import type { ReactNode } from "react";
import type { SiteData, StudioSummary } from "../data/mockData";
import { formatMinutes } from "../data/mockData";
import type { TodayHistory } from "../data/historyProvider";
import { SKYLINE_MIN, type FeedStatus } from "./selection";
import { Brand, FeedBadge, RetryButton, StatCard, todayLabel, useWindowSize } from "./hud";

interface SummaryProps {
  sites: SiteData[];
  studio: StudioSummary;
  totals: TodayHistory["totals"] | null;
  status: FeedStatus;
  /** Asks for the skyline at full size — full screen where the browser allows it. */
  onFullSkyline: () => void;
  onRetry: () => void;
}

/** A card in the summary for the loading / empty / error states. */
function Notice({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="fade-in rounded-2xl border border-white/10 bg-slate-950/70 p-5 text-center shadow-2xl backdrop-blur-lg">
      <div className="text-sm font-semibold text-white">{title}</div>
      <p className="mt-2 text-xs leading-relaxed text-slate-400">{body}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

/**
 * What a window too small for the city gets instead, in one centred column:
 * why there is no city, the way into the skyline at full size, and today's
 * three headline numbers — nothing more. The city is never scaled down to
 * fit, so this stands in for it.
 */
export default function SummaryView({ sites, studio, totals, status, onFullSkyline, onRetry }: SummaryProps) {
  const size = useWindowSize();
  const today = todayLabel();
  const hasAnything = sites.length > 0 || studio.minutes > 0;

  // Headline numbers describe the whole day — the studio's work included.
  const summary =
    totals ?? {
      minutes: sites.reduce((a, s) => a + s.minutes, 0) + studio.minutes,
      visits: sites.reduce((a, s) => a + s.visits, 0) + studio.visits,
      domains: sites.length + (studio.minutes > 0 ? 1 : 0),
    };

  return (
    <div
      className="absolute inset-0 z-10 flex flex-col overflow-y-auto"
      style={{
        background:
          "radial-gradient(ellipse at 15% 0%, rgba(148,163,184,0.10), transparent 55%)",
      }}
    >
      {/* m-auto centres the column when there is room, and still lets it scroll from its top when there is not */}
      <div className="fade-in m-auto flex w-full max-w-[36rem] flex-none flex-col gap-4 px-6 py-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Brand />
          <FeedBadge status={status} today={today} />
        </header>

        {/* ── Why there is no city here, and the way to it ── */}
        <section className="rounded-2xl border border-white/10 bg-slate-950/70 p-5 shadow-2xl backdrop-blur-md">
          <h2 className="text-sm font-semibold text-white">The skyline needs a bigger window</h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            This window is {size.width}×{size.height}. The city is drawn at full size from{" "}
            {SKYLINE_MIN.width}×{SKYLINE_MIN.height} up — never squeezed into a small one — so
            here is today&apos;s summary instead.
          </p>
          <button type="button" onClick={onFullSkyline} className="metal-button mt-4 w-full">
            <span>
              <span className="metal-label text-shimmer">Open the full-screen skyline</span>
            </span>
          </button>
        </section>

        {/* ── Loading / empty / error states (extension only) ── */}
        {status === "loading" && (
          <Notice title="Building your skyline…" body="Reading today's browsing history from Chrome." />
        )}
        {status === "error" && (
          <Notice
            title="Couldn't read your browsing history"
            body="Chrome declined the history request. Check that history is enabled and the extension still has its permission, then try again."
            action={<RetryButton onRetry={onRetry} />}
          />
        )}
        {status === "ready" && !hasAnything && (
          <Notice
            title="No skyline yet"
            body="Nothing has been browsed today. Visit a few sites and reopen — each one becomes a tower."
          />
        )}

        {/* ── The day in three numbers ── */}
        {hasAnything && (
          <div className="grid grid-cols-3 gap-2">
            <StatCard label="Total Focus" value={formatMinutes(summary.minutes)} tone="navy" />
            <StatCard label="Sites" value={String(summary.domains)} tone="navy" />
            <StatCard label="Visits" value={String(summary.visits)} tone="navy" />
          </div>
        )}
      </div>
    </div>
  );
}
