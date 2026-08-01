import { useMemo } from "react";
import Building from "./Building";
import type { SiteData } from "../data/mockData";
import { HOUSE_THRESHOLD } from "../data/mockData";

interface CityProps {
  sites: SiteData[];
  categoryFilter: string | null;
  selectedSite: SiteData | null;
  onHover: (s: SiteData | null) => void;
  onClick: (s: SiteData) => void;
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

/**
 * Layout: Central Park occupies the city core (±3.6), framed by ring roads at
 * ±5 then ±10. Buildings sit in the road-defined blocks (centers at ±7.5 and
 * ±2.5) so nothing overlaps a street. Slots are filled closest-to-center first
 * so the tallest towers flank the park; the two lowest "houses" land on the
 * z-axis beyond the outer ring road, reading as suburban outskirts. The grid
 * is fully mirror-symmetric across both axes.
 */
const GRID: [number, number][] = [
  // inner axis — tallest towers directly border the park
  [0, -7.5], [7.5, 0], [0, 7.5], [-7.5, 0],
  // inner edges
  [7.5, -2.5], [7.5, 2.5], [-7.5, -2.5], [-7.5, 2.5],
  [2.5, -7.5], [2.5, 7.5], [-2.5, -7.5], [-2.5, 7.5],
  // inner corners
  [7.5, 7.5], [7.5, -7.5], [-7.5, 7.5], [-7.5, -7.5],
  // outskirts houses — beyond the outer ring road, on the z-axis
  [0, -12.5], [0, 12.5],
];

export const CANAL_POS: [number, number] = [0, 0];
export const PARK_POS: [number, number] = [0, 0];

export default function City({
  sites,
  categoryFilter,
  selectedSite,
  onHover,
  onClick,
}: CityProps) {
  // Sort by minutes descending (tallest first)
  const sorted = useMemo(() => [...sites].sort((a, b) => b.minutes - a.minutes), [sites]);

  // Sort grid slots by distance from downtown core so tallest go to the center
  const positions = useMemo(
    () => [...GRID].sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1])),
    [],
  );

  return (
    <group>
      {sorted.map((site, i) => {
        const [px, pz] = positions[i];
        const isHouse = site.minutes < HOUSE_THRESHOLD;
        const height = isHouse ? houseHeight(site.minutes) : minutesToHeight(site.minutes);
        const effSite = isHouse ? { ...site, buildingStyle: "house" as const } : site;
        const dimmed =
          (categoryFilter != null && site.category !== categoryFilter) ||
          (selectedSite != null && selectedSite.id !== site.id);
        return (
          <Building
            key={site.id}
            site={effSite}
            position={[px, 0, pz]}
            height={height}
            onHover={onHover}
            onClick={onClick}
            dimmed={dimmed}
          />
        );
      })}
    </group>
  );
}
