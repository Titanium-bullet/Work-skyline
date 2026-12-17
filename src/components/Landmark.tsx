import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { StudioSummary } from "../data/mockData";
import { LANDMARK_PLOT } from "../data/cityLayout";
import { litFloors } from "../data/studio";
import { mergeParts, type Part } from "../utils/mergeParts";

export const LANDMARK_NAME = "Titanium World Trade Center";

/**
 * Height of the tip of the spire; the camera rig aims at half of it. Sized so
 * the tower clears the HUD at the smallest window the city is shown in — and
 * in an 800×600 one, when the skyline is asked for there.
 */
export const LANDMARK_HEIGHT = 12.6;

// ── Dimensions (world units; the tallest ordinary tower tops out near 10) ──
/** Top of the glass podium, where the tower proper begins. */
const PODIUM_TOP = 1.0;
const ROOF = 10.4;
const TOWER_H = ROOF - PODIUM_TOP;
/** Half-diagonal of the square at the tower's base; its edges run with the streets. */
const BASE_HALF = 0.88;
/** Half-diagonal of the roof square — the same square turned 45°. */
const ROOF_HALF = 0.66;
/** Half-width of the podium — a square just wider than the tower's base. */
const PODIUM_HALF = 0.92;
const SPIRE_TOP = LANDMARK_HEIGHT - 0.08;
export const LANDMARK_FLOORS = 28;
const DIM_OPACITY = 0.3;

const PLATINUM = new THREE.Color("#e6ebf2");
/** The spandrel between floors: opaque, and the darkest thing on the tower. */
const SPANDREL = new THREE.Color("#0b111d");

// The curtain wall is unlit and shaded by hand, the way glass at night is: a
// pane shows whatever it faces. The tower has two kinds of face — four rise
// from the base edges, four hang from the roof edges — and they are given
// apart by lightness, the hanging ones being the lighter, so the eight
// triangles stay legible at a glance. Within each kind the colour runs from
// cool steel on the side away from the city's warm haze to bronze on the
// side that faces it.
const RISING_COOL = new THREE.Color("#2c4068");
const RISING_WARM = new THREE.Color("#5c6780");
const HANGING_COOL = new THREE.Color("#4c6894");
const HANGING_WARM = new THREE.Color("#978b78");
/**
 * The direction the tower's warm haze comes from. It is chosen for the default
 * view — the faces turned to it are the ones that catch a bronze tint — and is
 * deliberately not the azimuth of the glow in the environment map
 * (NightEnvironment in Scene.tsx), which sits elsewhere on the horizon.
 */
const WARM_DIR = new THREE.Vector3(Math.cos(0.4 * Math.PI), 0, Math.sin(0.4 * Math.PI)).normalize();

// Faces that hang from the roof edges lean back further than faces that rise
// from the base edges; that difference is how the two are told apart.
const isHanging = (normal: THREE.Vector3) => normal.y > 0.05;

/** Facet shading for one unlit pane of the tower's curtain wall. */
function glassTint(normal: THREE.Vector3): THREE.Color {
  const towardWarm = Math.max(0, normal.x * WARM_DIR.x + normal.z * WARM_DIR.z);
  return isHanging(normal)
    ? HANGING_COOL.clone().lerp(HANGING_WARM, towardWarm)
    : RISING_COOL.clone().lerp(RISING_WARM, towardWarm);
}

/**
 * A lit floor: interior light seen through the glass, the same platinum white
 * all the way up the tower. It is a little dimmer on the faces seen edge-on,
 * which keeps the facets legible where the tower is lit.
 */
function litTint(normal: THREE.Vector3): THREE.Color {
  return PLATINUM.clone().multiplyScalar(isHanging(normal) ? 1.3 : 1.0);
}


type XZ = [number, number];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const BASE: XZ[] = [
  [BASE_HALF, -BASE_HALF], [BASE_HALF, BASE_HALF], [-BASE_HALF, BASE_HALF], [-BASE_HALF, -BASE_HALF],
];
const ROOF_SQUARE: XZ[] = [[ROOF_HALF, 0], [0, ROOF_HALF], [-ROOF_HALF, 0], [0, -ROOF_HALF]];
const heightAt = (v: number) => PODIUM_TOP + v * TOWER_H;

/**
 * The eight corners of the tower's cross-section part-way up (v = 0 at the
 * base, 1 at the roof). Each corner slides straight from a base corner to a
 * roof corner, so the surface between two neighbouring corners is one flat
 * triangle — and the whole tower is eight of them.
 */
function section(v: number): XZ[] {
  const out: XZ[] = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    out.push(
      [lerp(BASE[i][0], ROOF_SQUARE[i][0], v), lerp(BASE[i][1], ROOF_SQUARE[i][1], v)],
      [lerp(BASE[j][0], ROOF_SQUARE[i][0], v), lerp(BASE[j][1], ROOF_SQUARE[i][1], v)],
    );
  }
  return out;
}

interface Course {
  /** Fraction of the tower's height the strip spans (0 = base, 1 = roof). */
  from: number;
  to: number;
  color?: THREE.Color;
  /** Per-face colour, for skins shaded by the way each face is turned. */
  shade?: (normal: THREE.Vector3) => THREE.Color;
  /** Pushes the strip outward from the axis so it sits proud of the surface. */
  grow?: number;
}

/**
 * Flat-shaded strips of the tower's skin between two heights: the glass shell
 * itself is one full-height course, the lit floors are many thin ones.
 */
function towerSkin(courses: Course[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const outward = new THREE.Vector3();

  const tri = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, course: Course) => {
    let b = q;
    let c = r;
    const normal = ab.subVectors(b, p).cross(ac.subVectors(c, p));
    if (normal.lengthSq() < 1e-12) return; // the sliver at a triangle's tip
    normal.normalize();
    outward.set((p.x + b.x + c.x) / 3, 0, (p.z + b.z + c.z) / 3);
    if (normal.dot(outward) < 0) {
      [b, c] = [c, b];
      normal.negate();
    }
    const color = course.shade ? course.shade(normal) : (course.color as THREE.Color);
    for (const v of [p, b, c]) {
      positions.push(v.x, v.y, v.z);
      normals.push(normal.x, normal.y, normal.z);
      colors.push(color.r, color.g, color.b);
    }
  };

  for (const course of courses) {
    const { from, to, grow = 1 } = course;
    const lo = section(from);
    const hi = section(to);
    const yLo = heightAt(from);
    const yHi = heightAt(to);
    const at = ([x, z]: XZ, y: number) => new THREE.Vector3(x * grow, y, z * grow);
    for (let k = 0; k < 8; k++) {
      const n = (k + 1) % 8;
      const a = at(lo[k], yLo);
      const b = at(lo[n], yLo);
      const c = at(hi[n], yHi);
      const d = at(hi[k], yHi);
      tri(a, b, c, course);
      tri(a, c, d, course);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

/**
 * The tower's wireframe accents, which are what make the eight triangles read
 * as glass curtain wall: `bold` returns the eight ridges and the outlines of
 * roof and base, otherwise three mullions per face, all converging on the
 * corners.
 */
function towerLines(bold: boolean): THREE.BufferGeometry {
  const points: number[] = [];
  const at = ([x, z]: XZ, y: number) => new THREE.Vector3(x, y, z);
  const mix = (a: XZ, b: XZ, u: number): XZ => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
  const seg = (a: THREE.Vector3, b: THREE.Vector3) => points.push(a.x, a.y, a.z, b.x, b.y, b.z);
  const y0 = PODIUM_TOP;
  const y1 = ROOF;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    if (bold) {
      seg(at(BASE[i], y0), at(ROOF_SQUARE[i], y1)); // ridges
      seg(at(BASE[i], y0), at(ROOF_SQUARE[(i + 3) % 4], y1));
      seg(at(BASE[i], y0), at(BASE[j], y0)); // outlines
      seg(at(ROOF_SQUARE[i], y1), at(ROOF_SQUARE[j], y1));
    } else {
      // The face rising from base edge i→j to roof corner i…
      for (const u of [0.25, 0.5, 0.75]) seg(at(mix(BASE[i], BASE[j], u), y0), at(ROOF_SQUARE[i], y1));
      // …and the one hanging from roof edge i→j to base corner j.
      for (const u of [0.25, 0.5, 0.75]) seg(at(mix(ROOF_SQUARE[i], ROOF_SQUARE[j], u), y1), at(BASE[j], y0));
    }
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
}

/** A flat square outline of thin bars, lying in the ground plane. */
function squareOutline(half: number, bar: number, thickness: number, y: number): THREE.BufferGeometry {
  const across = new THREE.Matrix4().makeRotationY(Math.PI / 2);
  return mergeParts(
    [-1, 1].flatMap((side): Part[] => [
      { geometry: new THREE.BoxGeometry(half * 2, thickness, bar), at: new THREE.Matrix4().makeTranslation(0, y, side * (half - bar / 2)) },
      {
        geometry: new THREE.BoxGeometry(half * 2, thickness, bar),
        at: new THREE.Matrix4().makeTranslation(side * (half - bar / 2), y, 0).multiply(across),
      },
    ]),
  );
}

/**
 * The tower's curtain wall, floor by floor. Each band is one storey of glass:
 * unlit it mirrors whatever it faces (see glassTint), so the eight triangles
 * stay legible; lit it glows from within. Time spent across the studio decides
 * how many storeys have their lights on — see litFloors.
 */
function floorBands(studio: StudioSummary): THREE.BufferGeometry {
  const lit = litFloors(studio.minutes, LANDMARK_FLOORS);
  const courses = lit.map((isLit, f): Course => ({
    from: (f + 0.16) / LANDMARK_FLOORS,
    to: (f + 0.84) / LANDMARK_FLOORS,
    grow: 1.016,
    shade: isLit ? litTint : glassTint,
  }));
  return towerSkin(courses);
}

interface LandmarkProps {
  studio: StudioSummary;
  /** True whenever something else is in the spotlight (a selection or a category filter). */
  dimmed: boolean;
  /** True while its panel is open: the tower then holds its hover highlight. */
  selected: boolean;
  onHover: (hovering: boolean) => void;
  /** Opens the landmark's panel, as clicking a tower opens that tower's. */
  onClick: () => void;
}

/**
 * The studio's landmark, modelled on One World Trade Center: a slender
 * tapering tower whose square base turns into a roof square rotated 45°
 * through eight flat glass triangles, on a glass podium, with a long lit
 * spire. It always stands — a landmark does not come and go — but it only
 * lights up with the studio's own work: time on titanium-bullet.github.io and
 * *.titanium-bullet.workers.dev, the studio's sites counted as one. It is
 * inspected like any tower; its panel's "Open" is the portal to the studio's
 * blog.
 */
export default function Landmark({ studio, dimmed, selected, onHover, onClick }: LandmarkProps) {
  const root = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const hoverT = useRef(0);

  const bands = useMemo(() => floorBands(studio), [studio]);
  useEffect(() => () => bands.dispose(), [bands]);

  const geometry = useMemo(
    () => {
      const spireH = SPIRE_TOP - ROOF;
      return {
        shell: towerSkin([{ from: 0, to: 1, color: SPANDREL }]),
        ridges: towerLines(true),
        mullions: towerLines(false),
        plaza: mergeParts([
          { geometry: new THREE.BoxGeometry(2.9, 0.08, 2.9), at: new THREE.Matrix4().makeTranslation(0, 0.04, 0) },
          { geometry: new THREE.BoxGeometry(2.3, 0.17, 2.3), at: new THREE.Matrix4().makeTranslation(0, 0.165, 0) },
        ]),
        plazaLight: squareOutline(1.42, 0.035, 0.012, 0.086),
        podium: new THREE.BoxGeometry(PODIUM_HALF * 2, PODIUM_TOP - 0.22, PODIUM_HALF * 2).translate(0, (PODIUM_TOP + 0.22) / 2, 0),
        podiumBands: mergeParts([0.42, 0.68, 0.93].map((y) => ({ geometry: squareOutline(PODIUM_HALF + 0.016, 0.028, 0.02, y) }))),
        parapet: new THREE.BoxGeometry(ROOF_HALF * Math.SQRT2, 0.06, ROOF_HALF * Math.SQRT2)
          .rotateY(Math.PI / 4)
          .translate(0, ROOF, 0),
        spire: mergeParts([
          { geometry: new THREE.CylinderGeometry(0.025, 0.075, spireH, 10), at: new THREE.Matrix4().makeTranslation(0, ROOF + spireH / 2, 0) },
          { geometry: new THREE.TorusGeometry(0.46, 0.03, 8, 40).rotateX(Math.PI / 2), at: new THREE.Matrix4().makeTranslation(0, ROOF + 0.03, 0) },
          { geometry: new THREE.TorusGeometry(0.17, 0.016, 8, 28).rotateX(Math.PI / 2), at: new THREE.Matrix4().makeTranslation(0, ROOF + 1.0, 0) },
          { geometry: new THREE.TorusGeometry(0.11, 0.014, 8, 24).rotateX(Math.PI / 2), at: new THREE.Matrix4().makeTranslation(0, ROOF + 1.7, 0) },
        ]),
      };
    },
    [],
  );
  useEffect(
    () => () => {
      for (const g of Object.values(geometry)) g.dispose();
    },
    [geometry],
  );

  // Toggling `transparent` changes which shader variant a material needs, and
  // three only recompiles when told to.
  useLayoutEffect(() => {
    root.current?.traverse((child) => {
      const mat = (child as THREE.Mesh).material;
      if (mat instanceof THREE.Material) mat.needsUpdate = true;
    });
  }, [dimmed]);

  const shellMat = useRef<THREE.MeshBasicMaterial>(null);
  const bandsMat = useRef<THREE.MeshBasicMaterial>(null);
  const linesMat = useRef<THREE.LineBasicMaterial>(null);
  const mullionMat = useRef<THREE.LineBasicMaterial>(null);
  const spireMat = useRef<THREE.MeshStandardMaterial>(null);
  const beaconMat = useRef<THREE.MeshBasicMaterial>(null);
  const strobe = useRef<THREE.Mesh>(null);
  const glowPad = useRef<THREE.MeshBasicMaterial>(null);

  useFrame(({ clock }, dt) => {
    const t = clock.getElapsedTime();
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 8); // frame-rate independent easing
    hoverT.current = THREE.MathUtils.lerp(hoverT.current, hovered || selected ? 1 : 0, k);
    const h = hoverT.current;

    linesMat.current?.color.copy(PLATINUM).multiplyScalar(1.3 + 0.8 * h);
    mullionMat.current?.color.copy(PLATINUM).multiplyScalar(0.16 + 0.2 * h);
    bandsMat.current?.color.setScalar(1 + 0.35 * h);
    shellMat.current?.color.setScalar(1 + 0.3 * h);
    if (spireMat.current) spireMat.current.emissiveIntensity = 1.4 * (1 + 0.4 * h);
    // Awake with the studio's work; a slow, faint pulse when idle.
    const pulse = studio.minutes > 0 ? 3.2 + Math.sin(t * 2.4) * 1.6 : 1.3 + Math.sin(t * 1.2) * 0.5;
    beaconMat.current?.color.setScalar(pulse * (1 + 0.5 * h));
    if (strobe.current) strobe.current.visible = t % 1.6 < 0.12;
    if (glowPad.current) glowPad.current.opacity = 0.08 + 0.24 * h;
  });

  const opacity = dimmed ? DIM_OPACITY : 1;

  const handleOver = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    setHovered(true);
    onHover(true);
    document.body.style.cursor = "pointer";
  };
  const handleOut = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    setHovered(false);
    onHover(false);
    document.body.style.cursor = "default";
  };
  const handleClick = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    onClick();
  };

  return (
    <group
      ref={root}
      position={[LANDMARK_PLOT[0], 0, LANDMARK_PLOT[1]]}
      onPointerOver={handleOver}
      onPointerOut={handleOut}
      onClick={handleClick}
    >
      {/* Plaza and podium */}
      <mesh geometry={geometry.plaza} castShadow receiveShadow>
        <meshStandardMaterial color="#161c29" metalness={0.9} roughness={0.32} transparent={dimmed} opacity={opacity} />
      </mesh>
      <mesh geometry={geometry.plazaLight}>
        <meshBasicMaterial color={PLATINUM.clone().multiplyScalar(0.9)} transparent={dimmed} opacity={opacity} />
      </mesh>
      <mesh geometry={geometry.podium} castShadow receiveShadow>
        <meshBasicMaterial color="#1d2b44" transparent={dimmed} opacity={opacity} />
      </mesh>
      <mesh geometry={geometry.podiumBands}>
        <meshBasicMaterial color={PLATINUM.clone().multiplyScalar(0.8)} transparent={dimmed} opacity={opacity} />
      </mesh>

      {/* The tower: lit floors just outside a faceted glass shell */}
      <mesh geometry={bands}>
        <meshBasicMaterial ref={bandsMat} vertexColors transparent={dimmed} opacity={opacity} />
      </mesh>
      <mesh geometry={geometry.shell} castShadow>
        <meshBasicMaterial ref={shellMat} vertexColors transparent={dimmed} opacity={opacity} />
      </mesh>
      <lineSegments geometry={geometry.ridges}>
        <lineBasicMaterial ref={linesMat} color={PLATINUM.clone().multiplyScalar(1.3)} transparent opacity={dimmed ? 0.3 : 1} />
      </lineSegments>
      <lineSegments geometry={geometry.mullions}>
        <lineBasicMaterial ref={mullionMat} color={PLATINUM.clone().multiplyScalar(0.16)} transparent opacity={dimmed ? 0.3 : 1} />
      </lineSegments>
      <mesh geometry={geometry.parapet} castShadow>
        <meshStandardMaterial color="#c7ced9" metalness={0.9} roughness={0.25} transparent={dimmed} opacity={opacity} />
      </mesh>

      {/* Spire, beacon and aviation strobe */}
      <mesh geometry={geometry.spire} castShadow>
        <meshStandardMaterial
          ref={spireMat}
          color="#9aa4b5"
          emissive={PLATINUM}
          emissiveIntensity={1.4}
          metalness={0.6}
          roughness={0.35}
          transparent={dimmed}
          opacity={opacity}
        />
      </mesh>
      <mesh position={[0, SPIRE_TOP + 0.02, 0]}>
        <sphereGeometry args={[0.08, 16, 12]} />
        <meshBasicMaterial ref={beaconMat} color="#ffffff" transparent={dimmed} opacity={opacity} />
      </mesh>
      <mesh ref={strobe} position={[0, ROOF + 1.35, 0]}>
        <sphereGeometry args={[0.04, 8, 8]} />
        <meshBasicMaterial color="#ff2d2d" toneMapped={false} transparent opacity={dimmed ? DIM_OPACITY : 1} />
      </mesh>

      {/* Light pooling on the plaza */}
      <mesh position={[0, 0.095, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.1, 48]} />
        <meshBasicMaterial ref={glowPad} color={PLATINUM} transparent opacity={0.08} depthWrite={false} />
      </mesh>
    </group>
  );
}
