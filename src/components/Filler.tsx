import { memo, useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeParts, trs, type Part } from "../utils/mergeParts";

/**
 * Decorative grey "filler" towers. They carry NO data and have no
 * interaction — they exist purely to flesh out the skyline silhouette around
 * the city edge so the colourful data towers read as the foreground.
 *
 * Geometry reuses the same shapes as `Building` (box / stepped / cylinder /
 * tapered) but with a single muted slate facade texture so they recede. All
 * of them share that one material, so the whole ring is a single merged mesh.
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

/**
 * Geometry of one filler tower in local coordinates (base on y = 0). Taller
 * towers tile more window rows: that used to be a per-texture `repeat`, which
 * is the same as scaling the V coordinate, so it is baked into each part here
 * and every tower can share one material.
 */
function fillerParts(height: number, style: FillerStyle, at: THREE.Matrix4): Part[] {
  const uv: [number, number] = [1, Math.max(1, Math.round(height / 2.2))];
  const part = (geometry: THREE.BufferGeometry, y: number): Part => ({
    geometry,
    uvScale: uv,
    at: at.clone().multiply(trs([0, y, 0])),
  });
  switch (style) {
    case "box":
      return [part(new THREE.BoxGeometry(1.3, height, 1.3), height / 2)];
    case "stepped":
      return [
        part(new THREE.BoxGeometry(1.6, height * 0.4, 1.6), height * 0.2),
        part(new THREE.BoxGeometry(1.2, height * 0.31, 1.2), height * 0.565),
        part(new THREE.BoxGeometry(0.8, height * 0.28, 0.8), height * 0.87),
      ];
    case "cylinder":
      return [part(new THREE.CylinderGeometry(0.65, 0.65, height, 20), height / 2)];
    case "tapered": {
      const tiers = 4;
      const th = height / tiers;
      return Array.from({ length: tiers }, (_, i) => {
        const w = 1.3 * (1 - (i / tiers) * 0.4);
        return part(new THREE.BoxGeometry(w, th * 0.94, w), th * (i + 0.5));
      });
    }
  }
}

/**
 * Builds a mirror-symmetric ring of filler towers at the city edge (radius
 * ~12.5, just beyond the outer ring road at ±10). Positions avoid every road
 * line (x,z ∈ {±5,±10}) and leave the four plots on the axes (0, ±12.5),
 * (±12.5, 0) to the outskirts houses. Heights stay mid-rise so the data towers
 * remain prominent.
 */
const SLOTS: { x: number; z: number }[] = [
  // East / West edges (x = ±12.5)
  ...[-1, 1].flatMap((sx) => [2.5, -2.5, 7.5, -7.5].map((z) => ({ x: sx * 12.5, z }))),
  // North / South edges (z = ±12.5); skip x = 0 (outskirts houses live there)
  ...[-1, 1].flatMap((sz) => [2.5, -2.5, 7.5, -7.5].map((x) => ({ x, z: sz * 12.5 }))),
  // Corners
  ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ x: sx * 12.5, z: sz * 12.5 }))),
];

/** Static scenery — memoized so app-level re-renders (hover, selection) never rebuild it. */
export default memo(function Filler() {
  const geometry = useMemo(
    () =>
      mergeParts(
        SLOTS.flatMap((p) => {
          const rand = mulberry32((Math.floor(p.x * 131) + Math.floor(p.z * 17) + 71) >>> 0);
          const height = 1.6 + rand() * 3.6; // 1.6 .. 5.2 — mid-rise background
          const style = STYLES[Math.floor(rand() * STYLES.length)];
          return fillerParts(height, style, trs([p.x, 0, p.z]));
        }),
      ),
    [],
  );
  const facade = useMemo(() => greyTexture(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial
        map={facade}
        emissiveMap={facade}
        emissive="#ffffff"
        emissiveIntensity={0.9}
        color="#222b3d"
        metalness={0.4}
        roughness={0.6}
      />
    </mesh>
  );
});
