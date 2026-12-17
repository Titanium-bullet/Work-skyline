import { useMemo } from "react";
import Building from "./Building";
import Landmark from "./Landmark";
import type { BuildingStyle, SiteData, StudioSummary } from "../data/mockData";
import { HOUSE_THRESHOLD, displayStyle } from "../data/mockData";
import { SLOTS } from "../data/cityLayout";
import type { HoverTarget, Selection } from "./selection";

interface CityProps {
  sites: SiteData[];
  studio: StudioSummary;
  categoryFilter: string | null;
  /** What the detail panel is showing, if anything. */
  selected: Selection | null;
  onHover: (h: HoverTarget | null) => void;
  onClick: (s: SiteData) => void;
  onSelectLandmark: () => void;
}

function minutesToHeight(minutes: number): number {
  const minH = 1.4;
  const maxH = 9.5;
  const maxM = 240;
  const t = Math.sqrt(Math.min(minutes, maxM) / maxM);
  return minH + t * (maxH - minH);
}

/**
 * Houses are kept short and below the tower floor (1.4) so they read as a
 * distinct low-rise outskirts vs. the downtown skyscrapers.
 */
function houseHeight(minutes: number): number {
  const t = Math.min(minutes, HOUSE_THRESHOLD) / HOUSE_THRESHOLD; // 0..1
  return 0.7 + t * 0.45; // 0.7 .. 1.15
}

export const CANAL_POS: [number, number] = [0, 0];
export const PARK_POS: [number, number] = [0, 0];

export interface PlacedSite {
  site: SiteData;
  position: [number, number, number];
  height: number;
  style: BuildingStyle;
}

/**
 * Assigns every site a plot from the city plan (tallest first, nearest the
 * park) plus its height and the style it is actually drawn as. Pure, so the
 * camera rig can look up a tower's position without duplicating the layout
 * rules. Sites beyond the plan's capacity are dropped rather than rendered
 * off-grid.
 */
export function layoutCity(sites: SiteData[]): Map<string, PlacedSite> {
  const sorted = [...sites].sort((a, b) => b.minutes - a.minutes);
  const out = new Map<string, PlacedSite>();
  sorted.slice(0, SLOTS.length).forEach((site, i) => {
    const [px, pz] = SLOTS[i];
    const style = displayStyle(site);
    out.set(site.id, {
      site,
      position: [px, 0, pz],
      height: style === "house" ? houseHeight(site.minutes) : minutesToHeight(site.minutes),
      style,
    });
  });
  return out;
}

export default function City({
  sites,
  studio,
  categoryFilter,
  selected,
  onHover,
  onClick,
  onSelectLandmark,
}: CityProps) {
  const placed = useMemo(() => [...layoutCity(sites).values()], [sites]);
  // Whatever is in the spotlight — a selected tower or a category — the
  // landmark steps back with everything else; selected itself, it is the
  // towers that step back.
  const landmarkSelected = selected?.kind === "landmark";
  const landmarkDimmed = categoryFilter != null || (selected != null && !landmarkSelected);

  return (
    <group>
      <Landmark
        studio={studio}
        dimmed={landmarkDimmed}
        selected={landmarkSelected}
        onHover={(hovering) => onHover(hovering ? { kind: "landmark" } : null)}
        onClick={onSelectLandmark}
      />
      {placed.map(({ site, position, height, style }) => {
        const effSite = style === site.buildingStyle ? site : { ...site, buildingStyle: style };
        const dimmed =
          (categoryFilter != null && site.category !== categoryFilter) ||
          (selected?.kind === "site" && selected.site.id !== site.id) ||
          landmarkSelected;
        return (
          <Building
            key={site.id}
            site={effSite}
            position={position}
            height={height}
            onHover={(s) => onHover(s ? { kind: "site", site: s } : null)}
            onClick={onClick}
            dimmed={dimmed}
          />
        );
      })}
    </group>
  );
}
