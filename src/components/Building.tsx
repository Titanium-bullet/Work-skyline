import { useLayoutEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { SiteData } from "../data/mockData";
import { CATEGORY_META } from "../data/mockData";

// ── Deterministic random helpers ──────────────────────────────────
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
function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** How much brighter a tower's emissive materials get while hovered. */
const HOVER_EMISSIVE_GAIN = 2.4;
/** Opacity of towers that are filtered out or not the selected one. */
const DIM_OPACITY = 0.3;

// ── Window texture generation ─────────────────────────────────────
function makeWindowTexture(
  seed: string,
  baseColor: string,
  windowColor: string,
  accentColor: string,
  density = 0.62,
): THREE.CanvasTexture {
  const W = 128, H = 256;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#080c18";
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(255,255,255,0.03)";
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 16) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }

  const rand = mulberry32(hashStr(seed));
  const cols = 6, rows = 24;
  const cellW = W / cols, cellH = H / rows;
  const winW = cellW * 0.55, winH = cellH * 0.55;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (rand() > density) continue;
      const x = c * cellW + (cellW - winW) / 2;
      const y = r * cellH + (cellH - winH) / 2;
      const r2 = rand();
      ctx.fillStyle = r2 < 0.15 ? accentColor : r2 < 0.35 ? windowColor : baseColor;
      ctx.fillRect(x, y, winW, winH);
      const grad = ctx.createLinearGradient(x, y, x, y + winH);
      grad.addColorStop(0, "rgba(255,255,255,0.22)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, winW, winH);
    }
  }

  ctx.fillStyle = windowColor;
  ctx.fillRect(0, 0, W, 2);
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.fillRect(0, 2, W, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Window textures are deterministic per seed, so bake each one once per
// document instead of on every (re)mount — textures handed to a material as a
// prop are not disposed by the renderer, so re-baking them leaked GPU memory.
const textureCache = new Map<string, THREE.CanvasTexture>();
function windowTexture(
  seed: string,
  baseColor: string,
  windowColor: string,
  accentColor: string,
  density = 0.62,
): THREE.CanvasTexture {
  const key = `${seed}|${baseColor}|${windowColor}|${accentColor}|${density}`;
  let tex = textureCache.get(key);
  if (!tex) {
    tex = makeWindowTexture(seed, baseColor, windowColor, accentColor, density);
    textureCache.set(key, tex);
  }
  return tex;
}

// ── Building component ────────────────────────────────────────────
interface BuildingProps {
  site: SiteData;
  position: [number, number, number];
  height: number;
  onHover: (s: SiteData | null) => void;
  onClick: (s: SiteData) => void;
  dimmed: boolean;
}

export default function Building({ site, position, height, onHover, onClick, dimmed }: BuildingProps) {
  const meta = CATEGORY_META[site.category];
  const style = site.buildingStyle;
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const gl = useThree((s) => s.gl);
  // Set while a hover transition is still converging; the per-frame walk below
  // is skipped entirely at rest.
  const animating = useRef(false);

  const wallTex = windowTexture(site.domain, meta.emissive, meta.color, meta.accent);
  const wallTex2 = windowTexture(site.domain + "-v2", meta.accent, meta.emissive, meta.color, 0.55);

  useFrame((_, dt) => {
    const g = groupRef.current;
    if (!g || !animating.current) return;
    const k = 1 - Math.exp(-dt * 8); // frame-rate independent easing
    let busy = false;
    gl.shadowMap.needsUpdate = true; // the tower is resizing, so its shadow is too

    const s = hovered ? 1.07 : 1.0;
    g.scale.x = THREE.MathUtils.lerp(g.scale.x, s, k);
    g.scale.z = THREE.MathUtils.lerp(g.scale.z, s, k);
    busy = Math.abs(g.scale.x - s) > 0.001;

    // Every material brightens relative to the intensity it was authored with,
    // so an accent strip meant to burn at 3.0 stays 3× a wall at 1.0.
    const gain = hovered ? HOVER_EMISSIVE_GAIN : 1;
    g.traverse((child) => {
      const mat = (child as THREE.Mesh).material;
      if (!(mat instanceof THREE.MeshStandardMaterial)) return;
      const base = (mat.userData.baseEmissive ??= mat.emissiveIntensity);
      mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, base * gain, k);
      if (Math.abs(mat.emissiveIntensity - base * gain) > 0.01 * base) busy = true;
    });
    animating.current = busy;
  });

  // Toggling `transparent` changes which shader variant a material needs, and
  // three only recompiles when told to. Do it here so dimming takes effect on
  // the very next frame rather than silently rendering opaque.
  useLayoutEffect(() => {
    groupRef.current?.traverse((child) => {
      const mat = (child as THREE.Mesh).material;
      if (mat instanceof THREE.Material) mat.needsUpdate = true;
    });
  }, [dimmed]);

  // Materials are opaque unless dimmed: opaque geometry gets early-z and skips
  // the per-frame transparent sort.
  const mat = (tex: THREE.CanvasTexture) => (
    <meshStandardMaterial
      map={tex}
      emissive={meta.emissive}
      emissiveMap={tex}
      emissiveIntensity={1}
      color={meta.color}
      metalness={0.4}
      roughness={0.55}
      transparent={dimmed}
      opacity={dimmed ? DIM_OPACITY : 1}
    />
  );
  const accentMat = (intensity = 1.5) => (
    <meshStandardMaterial
      color={meta.accent}
      emissive={meta.accent}
      emissiveIntensity={intensity}
      metalness={0.5}
      roughness={0.3}
      transparent={dimmed}
      opacity={dimmed ? DIM_OPACITY : 1}
    />
  );

  const handleOver = (e: { stopPropagation: () => void }) => { e.stopPropagation(); animating.current = true; setHovered(true); onHover(site); document.body.style.cursor = "pointer"; };
  const handleOut = (e: { stopPropagation: () => void }) => { e.stopPropagation(); animating.current = true; setHovered(false); onHover(null); document.body.style.cursor = "default"; };
  const handleClick = (e: { stopPropagation: () => void }) => { e.stopPropagation(); onClick(site); };

  return (
    <group ref={groupRef} position={position} onPointerOver={handleOver} onPointerOut={handleOut} onClick={handleClick}>
      {/* ── Body by style (all volumes kept non-coplanar to avoid z-fighting) ── */}
      {style === "box" && (
        <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.35, height, 1.35]} />
          {mat(wallTex)}
        </mesh>
      )}

      {style === "stepped" && (
        <>
          {/* Tiers separated by small vertical gaps; ledges bridge the seams */}
          <mesh position={[0, height * 0.2, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.7, height * 0.4, 1.7]} />
            {mat(wallTex)}
          </mesh>
          <mesh position={[0, height * 0.565, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.25, height * 0.31, 1.25]} />
            {mat(wallTex2)}
          </mesh>
          <mesh position={[0, height * 0.87, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.85, height * 0.28, 0.85]} />
            {mat(wallTex)}
          </mesh>
          <mesh position={[0, height * 0.405, 0]}>
            <boxGeometry args={[1.8, 0.07, 1.8]} />
            {accentMat(1.6)}
          </mesh>
          <mesh position={[0, height * 0.725, 0]}>
            <boxGeometry args={[1.35, 0.07, 1.35]} />
            {accentMat(1.6)}
          </mesh>
        </>
      )}

      {style === "cylinder" && (
        <>
          <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.7, 0.7, height, 24]} />
            {mat(wallTex)}
          </mesh>
          {/* Dome lifted slightly above the cylinder; collar ring hides the seam */}
          <mesh position={[0, height + 0.06, 0]}>
            <sphereGeometry args={[0.7, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial
              color="#0a0d16"
              emissive={meta.emissive}
              emissiveIntensity={1.2}
              metalness={0.7}
              roughness={0.2}
              transparent={dimmed}
              opacity={dimmed ? DIM_OPACITY : 1}
            />
          </mesh>
          <mesh position={[0, height + 0.03, 0]}>
            <torusGeometry args={[0.73, 0.045, 8, 32]} />
            {accentMat(2)}
          </mesh>
        </>
      )}

      {style === "twin" && (
        <>
          <mesh position={[-0.45, height / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.55, height, 0.85]} />
            {mat(wallTex)}
          </mesh>
          <mesh position={[0.45, height / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.55, height, 0.85]} />
            {mat(wallTex2)}
          </mesh>
          {/* Skybridges protrude past the tower faces — no shared planes */}
          <mesh position={[0, height * 0.55, 0]}>
            <boxGeometry args={[1.5, 0.25, 0.45]} />
            {accentMat(1.8)}
          </mesh>
          <mesh position={[0, height * 0.8, 0]}>
            <boxGeometry args={[1.5, 0.15, 0.35]} />
            {accentMat(1.2)}
          </mesh>
          <mesh position={[-0.45, height + 0.16, 0]}>
            <boxGeometry args={[0.6, 0.3, 0.9]} />
            <meshStandardMaterial color="#0a0d16" emissive={meta.emissive} emissiveIntensity={0.8} transparent={dimmed} opacity={dimmed ? DIM_OPACITY : 1} />
          </mesh>
          <mesh position={[0.45, height + 0.16, 0]}>
            <boxGeometry args={[0.6, 0.3, 0.9]} />
            <meshStandardMaterial color="#0a0d16" emissive={meta.emissive} emissiveIntensity={0.8} transparent={dimmed} opacity={dimmed ? DIM_OPACITY : 1} />
          </mesh>
        </>
      )}

      {style === "tapered" && (() => {
        const tiers = 5;
        const th = height / tiers;
        return (
          <>
            {Array.from({ length: tiers }, (_, i) => {
              const scale = 1 - (i / tiers) * 0.45;
              const w = 1.4 * scale;
              const y = th * (i + 0.5);
              return (
                <group key={i}>
                  {/* Slight vertical gap between tiers; ledge ring covers the seam */}
                  <mesh position={[0, y, 0]} castShadow receiveShadow>
                    <boxGeometry args={[w, th * 0.94, w]} />
                    {mat(i % 2 === 0 ? wallTex : wallTex2)}
                  </mesh>
                  <mesh position={[0, th * (i + 1), 0]}>
                    <boxGeometry args={[w + 0.08, 0.07, w + 0.08]} />
                    {accentMat(1.3)}
                  </mesh>
                </group>
              );
            })}
          </>
        );
      })()}

      {style === "lshape" && (
        <>
          <mesh position={[0.15, height / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.1, height, 0.7]} />
            {mat(wallTex)}
          </mesh>
          <mesh position={[-0.35, height * 0.35, 0.35]} castShadow receiveShadow>
            <boxGeometry args={[0.6, height * 0.7, 0.65]} />
            {mat(wallTex2)}
          </mesh>
          {/* Neon corner strip wrapped on the tower's outer corner */}
          <mesh position={[0.7, height / 2, 0.35]}>
            <boxGeometry args={[0.08, height, 0.08]} />
            {accentMat(3)}
          </mesh>
        </>
      )}

      {style === "house" && (
        <>
          {/* Body — short and wide, classic low-rise footprint */}
          <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.5, height, 1.5]} />
            {mat(wallTex)}
          </mesh>
          {/* Pitched hip roof — 4-sided pyramid, rotated to overhang the eaves.
              Base sits a hair above the body top; the eave ledge bridges the gap. */}
          <mesh position={[0, height + 0.34, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[1.18, 0.6, 4]} />
            <meshStandardMaterial
              color="#0d1424"
              emissive={meta.emissive}
              emissiveIntensity={0.7}
              metalness={0.4}
              roughness={0.6}
              transparent={dimmed}
              opacity={dimmed ? DIM_OPACITY : 1}
            />
          </mesh>
          {/* Eave glow strip — bridges the body/roof seam */}
          <mesh position={[0, height + 0.02, 0]}>
            <boxGeometry args={[1.64, 0.06, 1.64]} />
            {accentMat(1.4)}
          </mesh>
          {/* Chimney */}
          <mesh position={[0.42, height + 0.5, -0.32]} castShadow>
            <boxGeometry args={[0.18, 0.32, 0.18]} />
            <meshStandardMaterial
              color="#1f2937"
              emissive={meta.emissive}
              emissiveIntensity={0.4}
              transparent={dimmed}
              opacity={dimmed ? DIM_OPACITY : 1}
            />
          </mesh>
        </>
      )}

      {/* ── Common rooftop elements ── */}
      {style !== "cylinder" && style !== "house" && (
        <>
          <mesh position={[0, height + 0.35, 0]}>
            <cylinderGeometry args={[0.02, 0.05, 0.7, 8]} />
            <meshStandardMaterial
              color={meta.accent}
              emissive={meta.accent}
              emissiveIntensity={2}
              transparent={dimmed}
              opacity={dimmed ? DIM_OPACITY : 1}
            />
          </mesh>
          <mesh position={[0, height + 0.72, 0]}>
            <sphereGeometry args={[0.06, 12, 12]} />
            <meshBasicMaterial color={meta.accent} transparent={dimmed} opacity={dimmed ? DIM_OPACITY : 1} />
          </mesh>
        </>
      )}

      {/* Ground glow pad (sized to stay clear of adjacent streets); it fades out entirely when the tower is dimmed */}
      <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.8, 1.8]} />
        <meshBasicMaterial
          color={meta.emissive}
          transparent
          opacity={dimmed ? 0 : hovered ? 0.5 : 0.15}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
