import { useState, useEffect } from "react";
import Scene from "./components/Scene";
import Overlay from "./components/Overlay";
import { MOCK_SITES } from "./data/mockData";
import type { SiteData, SiteCategory } from "./data/mockData";
import { loadTodaySites, isExtensionEnv } from "./data/historyProvider";

export default function App() {
  const [hoveredSite, setHoveredSite] = useState<SiteData | null>(null);
  const [selectedSite, setSelectedSite] = useState<SiteData | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<SiteCategory | null>(null);
  const [mouse, setMouse] = useState({ x: 0, y: 0 });
  const [sites, setSites] = useState<SiteData[]>(MOCK_SITES);
  const [loading, setLoading] = useState<boolean>(isExtensionEnv());

  useEffect(() => {
    const handler = (e: MouseEvent) => setMouse({ x: e.clientX, y: e.clientY });
    window.addEventListener("mousemove", handler);
    return () => window.removeEventListener("mousemove", handler);
  }, []);

  // Pull real browsing history from chrome.history when running as an extension.
  // Any failure (or empty result) silently keeps the mock skyline in place.
  useEffect(() => {
    if (!isExtensionEnv()) return;
    let cancelled = false;
    loadTodaySites()
      .then((real) => {
        if (!cancelled && real.length > 0) setSites(real);
      })
      .catch(() => {
        /* keep MOCK_SITES on error */
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#05060a]">
      {/* 3D Canvas */}
      <Scene
        sites={sites}
        categoryFilter={categoryFilter}
        selectedSite={selectedSite}
        onHover={setHoveredSite}
        onClick={setSelectedSite}
      />

      {/* UI Overlay */}
      <Overlay
        sites={sites}
        hoveredSite={hoveredSite}
        selectedSite={selectedSite}
        categoryFilter={categoryFilter}
        onCategoryFilter={setCategoryFilter}
        onCloseDetail={() => setSelectedSite(null)}
        onBarHover={setHoveredSite}
        onBarSelect={(s) => setSelectedSite((prev) => (prev?.id === s.id ? null : s))}
        mouse={mouse}
        loading={loading}
      />

      {/* Subtle vignette */}
      <div
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.55) 100%)",
        }}
      />
    </div>
  );
}
