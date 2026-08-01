import { useMemo } from "react";
import * as THREE from "three";

/**
 * Decorative grey "filler" towers. They carry NO data and have no
 * interaction — they exist purely to flesh out the skyline silhouette around
 * the city edge so the colourful data towers read as the foreground.
 *
 * Geometry reuses the same shapes as `Building` (box / stepped / cylinder /
 * tapered) but with a single muted slate facade texture so they recede.
 */

type FillerStyle = "box" | "stepped" | "cylinder" | "tapered";

const STYLES: FillerStyle[] = ["box", "stepped", "cylinder", "tapered"];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One shared facade texture for every filler — cheap and consistent.
let _greyTex: THREE.CanvasTexture | null = null;
function greyTexture(): THREE.CanvasTexture {
  if (_greyTex) return _greyTex;
  const W = 128;
  const H = 256;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#0b0f17";
  ctx.fillRect(0, 0, W, H);

  const rand = mulberry32(0x9e3779b1);
  const cols = 6;
  const rows = 26;
  const cellW = W / cols;
  const cellH = H / rows;
  const winW = cellW * 0.52;
  const winH = cellH * 0.52;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (rand() > 0.5) continue;
      const x = c * cellW + (cellW - winW) / 2;
      const y = r * cellH + (cellH - winH) / 2;
      const lit = rand();
      // Cool, dimly glowing windows — a few bright sparks, most mid, some dim.
      ctx.fillStyle =
        lit < 0.08 ? "#d6e2f2" : lit < 0.24 ? "#aebfd8" : lit < 0.55 ? "#7384a4" : "#465670";
      ctx.fillRect(x, y, winW, winH);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  _greyTex = tex;
  return tex;
}

function FillerBuilding({
  position,
  height,
  style,
}: {
  position: [number, number, number];
  height: number;
  style: FillerStyle;
}) {
  // Clone so taller towers can tile more window rows without affecting others.
  const tex = useMemo(() => {
    const t = greyTexture().clone();
    t.needsUpdate = true;
    t.repeat.set(1, Math.max(1, Math.round(height / 2.2)));
    return t;
  }, [height]);

  const wall = (
    <meshStandardMaterial
      map={tex}
      emissiveMap={tex}
      emissive="#ffffff"
      emissiveIntensity={0.9}
      color="#222b3d"
      metalness={0.4}
      roughness={0.6}
    />
  );

  return (
    <group position={position}>
      {style === "box" && (
        <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.3, height, 1.3]} />
          {wall}
        </mesh>
      )}

      {style === "stepped" && (
        <>
          <mesh position={[0, height * 0.2, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.6, height * 0.4, 1.6]} />
            {wall}
          </mesh>
          <mesh position={[0, height * 0.565, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.2, height * 0.31, 1.2]} />
            {wall}
          </mesh>
          <mesh position={[0, height * 0.87, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.8, height * 0.28, 0.8]} />
            {wall}
          </mesh>
        </>
      )}

      {style === "cylinder" && (
        <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.65, 0.65, height, 20]} />
          {wall}
        </mesh>
      )}

      {style === "tapered" &&
        (() => {
          const tiers = 4;
          const th = height / tiers;
          return (
            <>
              {Array.from({ length: tiers }, (_, i) => {
                const scale = 1 - (i / tiers) * 0.4;
                const w = 1.3 * scale;
                return (
                  <mesh key={i} position={[0, th * (i + 0.5), 0]} castShadow receiveShadow>
                    <boxGeometry args={[w, th * 0.94, w]} />
                    {wall}
                  </mesh>
                );
              })}
            </>
          );
        })()}
    </group>
  );
}

/**
 * Builds a mirror-symmetric ring of filler towers at the city edge (radius
 * ~12.5, just beyond the outer ring road at ±10). Positions avoid every road
 * line (x,z ∈ {±5,±10}) and skip the two outskirts houses on the z-axis
 * (0, ±12.5). Heights stay mid-rise so the data towers remain prominent.
 */
export default function Filler() {
  const items = useMemo(() => {
    const pts: { x: number; z: number }[] = [];
    // East / West edges (x = ±12.5)
    for (const sx of [-1, 1]) {
      for (const z of [0, 2.5, -2.5, 7.5, -7.5]) pts.push({ x: sx * 12.5, z });
    }
    // North / South edges (z = ±12.5); skip x = 0 (outskirts houses live there)
    for (const sz of [-1, 1]) {
      for (const x of [2.5, -2.5, 7.5, -7.5]) pts.push({ x, z: sz * 12.5 });
    }
    // Corners
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) pts.push({ x: sx * 12.5, z: sz * 12.5 });
    }

    return pts.map((p) => {
      const rand = mulberry32((Math.floor(p.x * 131) + Math.floor(p.z * 17) + 71) >>> 0);
      const height = 1.6 + rand() * 3.6; // 1.6 .. 5.2 — mid-rise background
      const style = STYLES[Math.floor(rand() * STYLES.length)];
      return { pos: [p.x, 0, p.z] as [number, number, number], height, style };
    });
  }, []);

  return (
    <group>
      {items.map((b, i) => (
        <FillerBuilding key={i} position={b.pos} height={b.height} style={b.style} />
      ))}
    </group>
  );
}
