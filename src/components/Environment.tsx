import { memo, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import * as THREE from "three";
import { CANAL_POS, PARK_POS } from "./City";
import { mergeParts, trs, type Part } from "../utils/mergeParts";

/**
 * Height-layering contract (prevents z-fighting / flicker):
 *   ground plane ......... y = -0.03
 *   neon grid ............ y =  0.005
 *   road asphalt ......... y =  0.02   (opaque)
 *   park grass ........... y =  0.03   (opaque)
 *   curb tops ............ y =  0.05   (opaque boxes)
 *   canal glow ring ...... y =  0.035
 *   water surface ........ y =  0.05   (oscillates ±0.008)
 *   ALL flat transparent markings (dashes, crosswalks, neon strips)
 *   share one layer ...... y =  0.06   with depthWrite = false
 */
const Y = {
  road: 0.02,
  grass: 0.03,
  ring: 0.035,
  water: 0.05,
  curb: 0.035, // box center; top = 0.05
  marking: 0.06,
  dock: 0.08,
};

/**
 * Static scenery is drawn as one merged mesh per material instead of one mesh
 * per part. Positions, materials and shadow flags are unchanged: the parts
 * list of each family mirrors, one for one, the elements it replaced. What
 * changes is the cost — the roads, lamps and trees alone used to account for
 * about a thousand draw calls per frame.
 */

/** One mesh — so one draw call — for any number of same-material parts. */
function Merged({
  parts,
  renderOrder,
  castShadow,
  receiveShadow,
  children,
}: {
  parts: Part[];
  renderOrder?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  children: ReactNode;
}) {
  const geometry = useMemo(() => mergeParts(parts), [parts]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} renderOrder={renderOrder} castShadow={castShadow} receiveShadow={receiveShadow}>
      {children}
    </mesh>
  );
}

// ─── Streets ──────────────────────────────────────────────────────
// A grid of roads ringing Central Park (the ±3.6 core is green, no road).
const H_STREETS = [-10, -5, 5, 10]; // run along X
const V_STREETS = [-10, -5, 5, 10]; // run along Z
const ROAD_LEN = 30;
const ROAD_W = 1.8;

function nearAny(val: number, arr: number[], tol: number) {
  return arr.some((v) => Math.abs(val - v) < tol);
}

/** Split [-span, span] into drawable centre-line segments, dropping the gap
 *  ranges (e.g. intersections) so the line breaks at every crossing. */
function lineSegments(span: number, gaps: [number, number][]): { c: number; l: number }[] {
  const pts = [-span, span];
  for (const [lo, hi] of gaps) {
    if (lo > -span) pts.push(lo);
    if (hi < span) pts.push(hi);
  }
  pts.sort((a, b) => a - b);
  const out: { c: number; l: number }[] = [];
  for (let i = 0; i + 1 < pts.length; i += 2) {
    const a = pts[i];
    const b = pts[i + 1];
    if (b - a > 0.05) out.push({ c: (a + b) / 2, l: b - a });
  }
  return out;
}

/** A quad lying in the ground plane, `x` by `z` units, centred on the origin. */
const flat = (x: number, z: number) => new THREE.PlaneGeometry(x, z).rotateX(-Math.PI / 2);

function RoadMaterial() {
  return (
    <meshStandardMaterial
      color="#1b2740"
      emissive="#0b1f33"
      emissiveIntensity={0.45}
      roughness={0.6}
      metalness={0.25}
    />
  );
}

/** Unlit decal on the shared marking layer: blended, never writes depth. */
function MarkingMaterial({ color, opacity }: { color: string; opacity: number }) {
  return <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />;
}

/** Roads, curbs and markings sorted into families that share one material. */
function streetParts() {
  const road: Part[] = [];
  const curb: Part[] = [];
  const center: Part[] = [];
  const dash: Part[] = [];
  const zebra: Part[] = [];
  const neon: Part[] = [];

  // Horizontal roads (along X)
  H_STREETS.forEach((z) => {
    road.push({ geometry: flat(ROAD_LEN, ROAD_W), at: trs([0, Y.road, z]) });
    // Centre line — broken at every vertical-road crossing
    const hGaps: [number, number][] = V_STREETS.map((vx) => [vx - ROAD_W / 2, vx + ROAD_W / 2]);
    for (const seg of lineSegments(ROAD_LEN / 2, hGaps)) {
      center.push({ geometry: flat(seg.l, 0.05), at: trs([seg.c, Y.marking, z]) });
    }
    // Dashed lanes (skip junctions with vertical roads). The step is counted
    // in integers: adding 1.3 twenty times lands just short of 13, and the
    // last dash on the far side was never drawn.
    for (let i = -10; i <= 10; i++) {
      const x = i * 1.3;
      if (nearAny(x, V_STREETS, 1.3)) continue;
      dash.push({ geometry: flat(0.5, 0.035), at: trs([x, Y.marking, z - 0.42]) });
      dash.push({ geometry: flat(0.5, 0.035), at: trs([x, Y.marking, z + 0.42]) });
    }
    // Curbs
    for (const side of [-1, 1]) {
      curb.push({ geometry: new THREE.BoxGeometry(ROAD_LEN, 0.03, 0.14), at: trs([0, Y.curb, z + side * 0.97]) });
    }
  });

  // Vertical roads (along Z)
  V_STREETS.forEach((x) => {
    road.push({ geometry: flat(ROAD_W, ROAD_LEN), at: trs([x, Y.road, 0]) });
    // Centre line — broken at every horizontal-road crossing
    const vGaps: [number, number][] = H_STREETS.map((hz) => [hz - ROAD_W / 2, hz + ROAD_W / 2]);
    for (const seg of lineSegments(ROAD_LEN / 2, vGaps)) {
      center.push({ geometry: flat(0.05, seg.l), at: trs([x, Y.marking, seg.c]) });
    }
    for (let i = -10; i <= 10; i++) {
      const z = i * 1.3;
      if (nearAny(z, H_STREETS, 1.3)) continue;
      dash.push({ geometry: flat(0.035, 0.5), at: trs([x - 0.42, Y.marking, z]) });
      dash.push({ geometry: flat(0.035, 0.5), at: trs([x + 0.42, Y.marking, z]) });
    }
    for (const side of [-1, 1]) {
      curb.push({ geometry: new THREE.BoxGeometry(0.14, 0.03, ROAD_LEN), at: trs([x + side * 0.97, Y.curb, 0]) });
    }
  });

  // Crosswalks — one correctly-oriented zebra per intersection approach
  const cwOff = ROAD_W / 2 + 0.4; // band sits just outside the intersection box
  for (const hz of H_STREETS) {
    for (const vx of V_STREETS) {
      // Across the horizontal road (E & W): stripes long-X, thin-Z, lined in Z
      for (const sx of [-1, 1]) {
        for (let k = -2; k <= 2; k++) {
          zebra.push({ geometry: flat(0.6, 0.15), at: trs([vx + sx * cwOff, Y.marking, hz + k * 0.32]) });
        }
      }
      // Across the vertical road (N & S): stripes thin-X, long-Z, lined in X
      for (const sz of [-1, 1]) {
        for (let k = -2; k <= 2; k++) {
          zebra.push({ geometry: flat(0.15, 0.6), at: trs([vx + k * 0.32, Y.marking, hz + sz * cwOff]) });
        }
      }
    }
  }

  // Neon strips framing Central Park along its ring roads (x = ±5, z = ±5)
  for (const x of [-5, 5]) {
    for (const side of [-1, 1]) {
      neon.push({ geometry: flat(0.06, ROAD_LEN), at: trs([x + side * 0.95, Y.marking, 0]) });
    }
  }
  for (const z of [-5, 5]) {
    for (const side of [-1, 1]) {
      neon.push({ geometry: flat(ROAD_LEN, 0.06), at: trs([0, Y.marking, z + side * 0.95]) });
    }
  }

  return { road, curb, center, dash, zebra, neon };
}

function Streets() {
  const parts = useMemo(streetParts, []);
  return (
    <group>
      <Merged parts={parts.road} receiveShadow>
        <RoadMaterial />
      </Merged>
      <Merged parts={parts.curb}>
        <meshStandardMaterial color="#46587a" emissive="#1e3a5f" emissiveIntensity={0.5} roughness={0.6} metalness={0.35} />
      </Merged>
      {/* Decals are drawn most-transparent first, so wherever two of them
          overlap the sharper one is the one that ends up on top. */}
      <Merged parts={parts.zebra} renderOrder={0}>
        <MarkingMaterial color="#e2e8f0" opacity={0.4} />
      </Merged>
      <Merged parts={parts.dash} renderOrder={1}>
        <MarkingMaterial color="#e2e8f0" opacity={0.5} />
      </Merged>
      <Merged parts={parts.center} renderOrder={2}>
        <MarkingMaterial color="#fbbf24" opacity={0.75} />
      </Merged>
      <Merged parts={parts.neon} renderOrder={3}>
        <MarkingMaterial color="#22d3ee" opacity={0.5} />
      </Merged>
    </group>
  );
}

// ─── Canal / Lake ──────────────────────────────────────────────────
function Shoreline() {
  // local coords, relative to canal center
  const rocks: [number, number][] = [
    [2.55, 0.7], [-2.55, -0.6], [1.8, -1.45], [-1.8, 1.4], [2.4, -1.2], [-2.3, 1.1],
  ];
  const parts = useMemo(() => {
    const stone: Part[] = rocks.map(([x, z], i) => ({
      geometry: new THREE.DodecahedronGeometry(0.13, 0),
      at: trs([x, 0.06, z], [0.3 * i, 0.7 * i, 0.2], 0.8 + (i % 3) * 0.2),
    }));
    const reeds: Part[] = [];
    for (const [x, z] of [[2.3, 1.0], [-2.3, -1.0]]) {
      for (let j = 0; j < 5; j++) {
        reeds.push({
          geometry: new THREE.CylinderGeometry(0.008, 0.012, 0.44, 4),
          at: trs([x, 0, z]).multiply(trs([(j - 2) * 0.05, 0.22, (j % 2) * 0.05], [0, 0, (j - 2) * 0.05])),
        });
      }
    }
    return { stone, reeds };
  }, []);
  return (
    <group>
      {/* sand / beach border */}
      <mesh position={[0, Y.ring, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[2.58, 1.85, 1]}>
        <ringGeometry args={[0.9, 1.0, 64]} />
        <meshStandardMaterial color="#3b2f20" roughness={0.95} />
      </mesh>
      {/* subtle neon under-waterline glow — above the sand ring, below the water at its lowest */}
      <mesh position={[0, Y.ring + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[2.52, 1.8, 1]}>
        <ringGeometry args={[0.95, 1.0, 64]} />
        <meshBasicMaterial color="#0ea5e9" transparent opacity={0.16} depthWrite={false} />
      </mesh>
      <Merged parts={parts.stone}>
        <meshStandardMaterial color="#4b5563" roughness={0.95} metalness={0.1} />
      </Merged>
      {/* reed clumps on opposite shores */}
      <Merged parts={parts.reeds}>
        <meshStandardMaterial color="#14532d" emissive="#22c55e" emissiveIntensity={0.15} />
      </Merged>
    </group>
  );
}

function LilyPads() {
  const pads: [number, number][] = [
    [1.0, 0.4], [-1.2, -0.3], [0.3, 0.55], [-0.6, -0.5],
  ];
  const parts = useMemo(() => {
    const leaves: Part[] = [];
    const blooms: Part[] = [];
    pads.forEach(([x, z], i) => {
      leaves.push({ geometry: new THREE.CircleGeometry(0.12, 16), at: trs([x, Y.water + 0.012, z], [-Math.PI / 2, 0, i]) });
      if (i % 2 === 0) blooms.push({ geometry: new THREE.SphereGeometry(0.025, 8, 8), at: trs([x + 0.04, Y.water + 0.042, z]) });
    });
    return { leaves, blooms };
  }, []);
  return (
    <group>
      <Merged parts={parts.leaves}>
        <meshStandardMaterial color="#166534" emissive="#22c55e" emissiveIntensity={0.2} roughness={0.8} transparent opacity={0.9} />
      </Merged>
      <Merged parts={parts.blooms}>
        <meshStandardMaterial color="#f9a8d4" emissive="#f472b6" emissiveIntensity={1.2} />
      </Merged>
    </group>
  );
}

function RippleRing({ delay }: { delay: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = (clock.getElapsedTime() + delay) % 3;
    const p = t / 3;
    const s = 0.1 + p * 0.8;
    ref.current.scale.set(s, s, s);
    const mat = ref.current.material as THREE.MeshBasicMaterial;
    mat.opacity = (1 - p) * 0.5;
  });
  return (
    <mesh ref={ref} position={[0, Y.water + 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.8, 1, 32]} />
      <meshBasicMaterial color="#7dd3fc" transparent opacity={0.5} depthWrite={false} />
    </mesh>
  );
}

function Boat() {
  const ref = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    ref.current.position.set(
      Math.sin(t * 0.12) * 1.9,
      0.075 + Math.sin(t * 1.3) * 0.01,
      Math.sin(t * 0.27) * 0.9,
    );
    ref.current.rotation.y = Math.cos(t * 0.12) * 0.35;
    ref.current.rotation.z = Math.sin(t * 0.9) * 0.03;
  });

  return (
    <group ref={ref}>
      {/* Hull */}
      <mesh>
        <boxGeometry args={[0.55, 0.09, 0.22]} />
        <meshStandardMaterial color="#92400e" roughness={0.7} />
      </mesh>
      {/* Cabin */}
      <mesh position={[-0.08, 0.09, 0]}>
        <boxGeometry args={[0.2, 0.09, 0.16]} />
        <meshStandardMaterial color="#fbbf24" emissive="#fbbf24" emissiveIntensity={0.7} />
      </mesh>
      {/* Bow light */}
      <mesh position={[0.28, 0.06, 0]}>
        <sphereGeometry args={[0.025, 6, 6]} />
        <meshBasicMaterial color="#fef08a" />
      </mesh>
    </group>
  );
}

function Canal() {
  const waterRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  const [cx, cz] = CANAL_POS;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (matRef.current) matRef.current.emissiveIntensity = 0.35 + Math.sin(t * 0.8) * 0.08;
    if (waterRef.current) waterRef.current.position.y = Y.water + Math.sin(t * 0.4) * 0.008;
  });

  const posts = useMemo<Part[]>(
    () => [-0.3, 0.3].map((dx) => ({ geometry: new THREE.CylinderGeometry(0.02, 0.02, 0.12, 6), at: trs([1.7 + dx, 0.05, 0.55]) })),
    [],
  );

  return (
    <group position={[cx, 0, cz]}>
      {/* Water — a roundish lake sitting in the middle of Central Park */}
      <mesh ref={waterRef} position={[0, Y.water, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[2.4, 1.7, 1]}>
        <circleGeometry args={[1, 48]} />
        <meshStandardMaterial
          ref={matRef}
          color="#0c4a6e"
          emissive="#0ea5e9"
          emissiveIntensity={0.35}
          metalness={0.92}
          roughness={0.08}
          transparent
          opacity={0.82}
        />
      </mesh>

      <Shoreline />
      <LilyPads />
      <RippleRing delay={0} />
      <RippleRing delay={1.5} />

      {/* Dock */}
      <mesh position={[1.7, Y.dock, 0.42]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.7, 0.3]} />
        <meshStandardMaterial color="#4a3728" roughness={0.9} />
      </mesh>
      {/* Dock posts */}
      <Merged parts={posts}>
        <meshStandardMaterial color="#292524" />
      </Merged>

      {/* Surface glints */}
      <Sparkles count={18} scale={[5, 0.5, 3.5]} position={[0, 0.12, 0]} size={2} speed={0.3} color="#7dd3fc" />

      <Boat />
    </group>
  );
}

// ─── Parks ────────────────────────────────────────────────────────
type TreeVariant = "conifer" | "broadleaf" | "shade";

function Fountain() {
  const jetRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (jetRef.current) {
      jetRef.current.scale.y = 1 + Math.sin(clock.getElapsedTime() * 3) * 0.12;
    }
  });
  return (
    <group position={[0, 0.04, 0]}>
      {/* basin */}
      <mesh position={[0, 0.04, 0]}>
        <cylinderGeometry args={[0.3, 0.32, 0.1, 20]} />
        <meshStandardMaterial color="#334155" roughness={0.6} metalness={0.4} />
      </mesh>
      {/* water */}
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[0.27, 0.27, 0.04, 20]} />
        <meshStandardMaterial color="#0c4a6e" emissive="#22d3ee" emissiveIntensity={0.6} metalness={0.8} roughness={0.15} transparent opacity={0.85} />
      </mesh>
      {/* jet */}
      <mesh ref={jetRef} position={[0, 0.28, 0]}>
        <cylinderGeometry args={[0.02, 0.06, 0.4, 8]} />
        <meshStandardMaterial color="#67e8f9" emissive="#22d3ee" emissiveIntensity={1.2} transparent opacity={0.5} />
      </mesh>
      <mesh position={[0, 0.5, 0]}>
        <sphereGeometry args={[0.06, 8, 8]} />
        <meshBasicMaterial color="#a5f3fc" transparent opacity={0.6} />
      </mesh>
      <Sparkles count={14} scale={[0.5, 0.5, 0.5]} position={[0, 0.4, 0]} size={2} speed={0.6} color="#a5f3fc" />
    </group>
  );
}

/**
 * Everything in the park that never moves, grouped by material. Coordinates
 * are local to the park; each part's matrix is the old group → mesh nesting
 * (group position and scale, then the mesh's own offset) folded into one.
 */
function parkParts() {
  const half = 3.6; // Central Park half-extent (the lake sits at its center)
  const hedgeY = Y.grass + 0.07;

  const hedges: Part[] = [
    { geometry: new THREE.BoxGeometry(half * 2, 0.16, 0.16), at: trs([0, hedgeY, half]) },
    { geometry: new THREE.BoxGeometry(half * 2, 0.16, 0.16), at: trs([0, hedgeY, -half]) },
    { geometry: new THREE.BoxGeometry(0.16, 0.16, half * 2), at: trs([half, hedgeY, 0]) },
    { geometry: new THREE.BoxGeometry(0.16, 0.16, half * 2), at: trs([-half, hedgeY, 0]) },
  ];

  // Perimeter loop path — a square ring kept outside the lake
  const paths: Part[] = [
    { geometry: flat(5.5, 0.34), at: trs([0, 0.055, -2.9]) },
    { geometry: flat(5.5, 0.34), at: trs([0, 0.055, 2.9]) },
    { geometry: flat(0.34, 5.5), at: trs([-2.9, 0.055, 0]) },
    { geometry: flat(0.34, 5.5), at: trs([2.9, 0.055, 0]) },
  ];

  // Tree allée ringing the lawn (x, z, variant) — all well outside the lake
  const ringTrees: [number, number, TreeVariant][] = [
    [-3.1, -3.1, "shade"], [-1.55, -3.1, "broadleaf"], [0, -3.1, "conifer"], [1.55, -3.1, "broadleaf"], [3.1, -3.1, "shade"],
    [-3.1, 3.1, "conifer"], [-1.55, 3.1, "shade"], [0, 3.1, "broadleaf"], [1.55, 3.1, "conifer"], [3.1, 3.1, "broadleaf"],
    [-3.1, -1.55, "broadleaf"], [-3.1, 1.55, "conifer"],
    [3.1, -1.55, "conifer"], [3.1, 1.55, "shade"],
  ];
  const trunks: Part[] = [];
  const conesTop: Part[] = [];
  const conesSkirt: Part[] = [];
  const broadleaf: Part[] = []; // also the small lobe of every "shade" tree
  const shade: Part[] = [];
  ringTrees.forEach(([x, z, variant], i) => {
    const tree = trs([x, 0, z], [0, 0, 0], 1.0 + (i % 3) * 0.08);
    const limb = (geometry: THREE.BufferGeometry, y: number, dx = 0, dz = 0) => ({ geometry, at: tree.clone().multiply(trs([dx, y, dz])) });
    trunks.push(limb(new THREE.CylinderGeometry(0.04, 0.07, 0.6, 6), 0.3));
    if (variant === "conifer") {
      conesTop.push(limb(new THREE.ConeGeometry(0.32, 0.7, 8), 0.78));
      conesSkirt.push(limb(new THREE.ConeGeometry(0.38, 0.5, 8), 0.55));
    } else if (variant === "broadleaf") {
      broadleaf.push(limb(new THREE.IcosahedronGeometry(0.34, 1), 0.82));
    } else {
      shade.push(limb(new THREE.IcosahedronGeometry(0.42, 1), 0.72));
      broadleaf.push(limb(new THREE.IcosahedronGeometry(0.26, 1), 0.92, 0.2, 0.06));
    }
  });

  // Bushes in the open quadrants — two lobes each, two greens
  const bushOuter: Part[] = [];
  const bushInner: Part[] = [];
  for (const [x, z, s] of [[-1.9, -1.9, 1.1], [1.9, -1.9, 0.9], [-1.9, 1.9, 0.95]] as [number, number, number][]) {
    const bush = trs([x, 0, z], [0, 0, 0], s);
    bushOuter.push({ geometry: new THREE.IcosahedronGeometry(0.18, 1), at: bush.clone().multiply(trs([0, 0.12, 0])) });
    bushInner.push({ geometry: new THREE.IcosahedronGeometry(0.12, 1), at: bush.clone().multiply(trs([0.14, 0.1, 0.06])) });
  }

  // Benches along the loop
  const benches: Part[] = [-1.4, 1.4].flatMap((x) => [
    { geometry: new THREE.BoxGeometry(0.5, 0.1, 0.18), at: trs([x, 0.14, -2.65]) },
    { geometry: new THREE.BoxGeometry(0.5, 0.1, 0.18), at: trs([x, 0.14, 2.65]) },
  ]);

  // Park lamps at the loop corners
  const lampCorners: [number, number][] = [[2.9, 2.9], [-2.9, 2.9], [2.9, -2.9], [-2.9, -2.9]];
  const lampPoles: Part[] = lampCorners.map(([x, z]) => ({ geometry: new THREE.CylinderGeometry(0.02, 0.03, 1.2, 6), at: trs([x, 0.6, z]) }));
  const lampBulbs: Part[] = lampCorners.map(([x, z]) => ({ geometry: new THREE.SphereGeometry(0.06, 8, 8), at: trs([x, 1.22, z]) }));

  // Flower beds on the west and east lawns, one merged mesh per colour
  const colors = ["#f472b6", "#fbbf24", "#a78bfa", "#fb7185", "#fde68a"];
  const spots: [number, number, string][] = [
    [0, 0, colors[0]], [0.18, 0.05, colors[1]], [-0.16, 0.08, colors[2]],
    [0.08, -0.18, colors[3]], [-0.12, -0.1, colors[4]], [0.2, -0.12, colors[0]],
  ];
  const flowers = colors.map((color) => ({
    color,
    parts: [-2.5, 2.5].flatMap((bx) =>
      spots
        .filter(([, , c]) => c === color)
        .map(([sx, sz]): Part => ({ geometry: new THREE.SphereGeometry(0.035, 6, 6), at: trs([bx + sx, 0.08, sz]) })),
    ),
  }));

  return { hedges, paths, trunks, conesTop, conesSkirt, broadleaf, shade, bushOuter, bushInner, benches, lampPoles, lampBulbs, flowers };
}

function Park() {
  const [px, pz] = PARK_POS;
  const half = 3.6; // Central Park half-extent (the lake sits at its center)
  const parts = useMemo(parkParts, []);

  return (
    <group position={[px, 0, pz]}>
      {/* Lawn — a huge Central Park rectangle */}
      <mesh position={[0, Y.grass, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[half * 2, half * 2]} />
        <meshStandardMaterial color="#0e5a37" emissive="#10b981" emissiveIntensity={0.12} roughness={0.9} />
      </mesh>

      {/* Hedge border */}
      <Merged parts={parts.hedges} castShadow>
        <meshStandardMaterial color="#065f46" emissive="#10b981" emissiveIntensity={0.22} roughness={0.85} />
      </Merged>

      {/* Perimeter loop path — a square ring kept outside the lake */}
      <Merged parts={parts.paths}>
        <meshStandardMaterial color="#8a817c" roughness={0.95} />
      </Merged>

      {/* Tree allée around the perimeter */}
      <Merged parts={parts.trunks} castShadow>
        <meshStandardMaterial color="#4a3728" roughness={0.9} />
      </Merged>
      <Merged parts={parts.conesTop} castShadow>
        <meshStandardMaterial color="#065f46" emissive="#10b981" emissiveIntensity={0.18} roughness={0.85} />
      </Merged>
      <Merged parts={parts.conesSkirt} castShadow>
        <meshStandardMaterial color="#064e3b" emissive="#10b981" emissiveIntensity={0.12} roughness={0.85} />
      </Merged>
      <Merged parts={parts.broadleaf} castShadow>
        <meshStandardMaterial color="#0e6e3e" emissive="#22c55e" emissiveIntensity={0.14} roughness={0.8} flatShading />
      </Merged>
      <Merged parts={parts.shade} castShadow>
        <meshStandardMaterial color="#0b5a34" emissive="#16a34a" emissiveIntensity={0.12} roughness={0.85} flatShading />
      </Merged>

      {/* Bethesda-style fountain on the SE lawn */}
      <group position={[2.2, 0, 2.2]}>
        <Fountain />
      </group>

      {/* Bushes, rocks, flower beds in the open quadrants */}
      <Merged parts={parts.bushOuter} castShadow>
        <meshStandardMaterial color="#0b5a34" emissive="#16a34a" emissiveIntensity={0.12} roughness={0.85} flatShading />
      </Merged>
      <Merged parts={parts.bushInner} castShadow>
        <meshStandardMaterial color="#0e6e3e" emissive="#22c55e" emissiveIntensity={0.14} roughness={0.8} flatShading />
      </Merged>
      <mesh position={[1.4, 0.05, 1.4]} rotation={[0.3, 0.5, 0.2]} castShadow>
        <dodecahedronGeometry args={[0.16, 0]} />
        <meshStandardMaterial color="#3f4757" roughness={0.9} metalness={0.1} />
      </mesh>
      {parts.flowers.map(({ color, parts: petals }) => (
        <Merged key={color} parts={petals}>
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.4} />
        </Merged>
      ))}

      {/* Benches along the loop */}
      <Merged parts={parts.benches}>
        <meshStandardMaterial color="#78716c" roughness={0.8} />
      </Merged>

      {/* Park lamps at the loop corners */}
      <Merged parts={parts.lampPoles}>
        <meshStandardMaterial color="#6b7280" metalness={0.7} roughness={0.3} />
      </Merged>
      <Merged parts={parts.lampBulbs}>
        <meshBasicMaterial color="#fef08a" />
      </Merged>

      {/* Fireflies over the lawn */}
      <Sparkles count={40} scale={[7, 2.5, 7]} position={[0, 1.2, 0]} size={2.5} speed={0.4} color="#fbbf24" />
    </group>
  );
}

// ─── Street Lights ────────────────────────────────────────────────
/** Every lamp in two meshes: the metalwork (poles + arms) and the bulbs. */
function streetLightParts() {
  const poles: Part[] = [];
  const bulbs: Part[] = [];
  const add = (x: number, z: number) => {
    poles.push({ geometry: new THREE.CylinderGeometry(0.015, 0.025, 1.6, 5), at: trs([x, 0.8, z]) });
    poles.push({ geometry: new THREE.CylinderGeometry(0.01, 0.01, 0.4, 4), at: trs([x + 0.15, 1.55, z], [0, 0, -Math.PI / 4]) });
    bulbs.push({ geometry: new THREE.SphereGeometry(0.05, 8, 8), at: trs([x + 0.28, 1.6, z]) });
  };
  // Along every vertical road, lamps on both sides
  for (const x of V_STREETS) {
    for (let z = -12; z <= 12; z += 4) {
      add(x - 0.95, z);
      add(x + 0.95, z);
    }
  }
  // Along every horizontal road, lamps on both sides
  for (const z of H_STREETS) {
    for (let x = -12; x <= 12; x += 4) {
      add(x, z - 0.95);
      add(x, z + 0.95);
    }
  }
  return { poles, bulbs };
}

function StreetLights() {
  const parts = useMemo(streetLightParts, []);
  return (
    <group>
      <Merged parts={parts.poles}>
        <meshStandardMaterial color="#4b5563" metalness={0.8} roughness={0.3} />
      </Merged>
      <Merged parts={parts.bulbs}>
        <meshBasicMaterial color="#fde68a" />
      </Merged>
    </group>
  );
}

// ─── Birds ────────────────────────────────────────────────────────
const FLOCKS = [
  { offset: 0, radius: 18, speed: 1, height: 11 },
  { offset: 4, radius: 22, speed: 0.7, height: 13 },
  { offset: 8, radius: 15, speed: 1.3, height: 9 },
];
const BIRDS_PER_FLOCK = 5;
const BIRD_COUNT = FLOCKS.length * BIRDS_PER_FLOCK;

// Scratch objects reused every frame so the animation allocates nothing.
const scratch = {
  flockPos: new THREE.Vector3(),
  flockQuat: new THREE.Quaternion(),
  offset: new THREE.Vector3(),
  birdPos: new THREE.Vector3(),
  birdQuat: new THREE.Quaternion(),
  roll: new THREE.Quaternion(),
  euler: new THREE.Euler(),
  unit: new THREE.Vector3(1, 1, 1),
  bird: new THREE.Matrix4(),
  part: new THREE.Matrix4(),
};
const WING_L = trs([-0.08, 0, 0], [0, 0, 0.3]);
const WING_R = trs([0.08, 0, 0], [0, 0, -0.3]);

/**
 * All three flocks in three instanced draws (bodies, left wings, right
 * wings) instead of one mesh per bird part. The motion is unchanged: each
 * flock orbits the city at its own speed and altitude, and every bird rolls
 * about its own axis on its own phase to flap.
 */
function Birds() {
  const body = useRef<THREE.InstancedMesh>(null);
  const wingL = useRef<THREE.InstancedMesh>(null);
  const wingR = useRef<THREE.InstancedMesh>(null);

  useFrame(({ clock }) => {
    if (!body.current || !wingL.current || !wingR.current) return;
    const t = clock.getElapsedTime();
    let i = 0;
    for (const f of FLOCKS) {
      const ft = t * f.speed + f.offset;
      const angle = ft * 0.2;
      scratch.flockPos.set(Math.cos(angle) * f.radius, f.height + Math.sin(ft * 0.35) * 1.5, Math.sin(angle) * f.radius);
      // Position is (cos a, sin a)·r, so the flock travels along (−sin a, cos a):
      // a yaw of −a points its local +Z, and so each bird's wings and the
      // formation's line, along that path.
      scratch.flockQuat.setFromEuler(scratch.euler.set(0, -angle, 0));
      for (let b = 0; b < BIRDS_PER_FLOCK; b++) {
        // flock → bird offset → roll, as the old nested groups had it
        scratch.offset.set(Math.abs(b - 2) * 0.25, 0, (b - 2) * 0.4).applyQuaternion(scratch.flockQuat);
        scratch.roll.setFromEuler(scratch.euler.set(0, 0, Math.sin(t * 6 + b * 1.3) * 0.35));
        scratch.bird.compose(
          scratch.birdPos.copy(scratch.flockPos).add(scratch.offset),
          scratch.birdQuat.copy(scratch.flockQuat).multiply(scratch.roll),
          scratch.unit,
        );
        body.current.setMatrixAt(i, scratch.bird);
        wingL.current.setMatrixAt(i, scratch.part.copy(scratch.bird).multiply(WING_L));
        wingR.current.setMatrixAt(i, scratch.part.copy(scratch.bird).multiply(WING_R));
        i++;
      }
    }
    body.current.instanceMatrix.needsUpdate = true;
    wingL.current.instanceMatrix.needsUpdate = true;
    wingR.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={body} args={[undefined, undefined, BIRD_COUNT]} frustumCulled={false}>
        <sphereGeometry args={[0.04, 6, 6]} />
        <meshBasicMaterial color="#1f2937" />
      </instancedMesh>
      <instancedMesh ref={wingL} args={[undefined, undefined, BIRD_COUNT]} frustumCulled={false}>
        <boxGeometry args={[0.14, 0.008, 0.04]} />
        <meshBasicMaterial color="#374151" />
      </instancedMesh>
      <instancedMesh ref={wingR} args={[undefined, undefined, BIRD_COUNT]} frustumCulled={false}>
        <boxGeometry args={[0.14, 0.008, 0.04]} />
        <meshBasicMaterial color="#374151" />
      </instancedMesh>
    </>
  );
}

// ─── Airplane ─────────────────────────────────────────────────────
function Airplane() {
  const groupRef = useRef<THREE.Group>(null);
  const beaconRef = useRef<THREE.Mesh>(null);
  const strobeLRef = useRef<THREE.Mesh>(null);
  const strobeRRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.getElapsedTime();
    const angle = t * 0.08;
    const r = 38;
    groupRef.current.position.set(
      Math.cos(angle) * r,
      21 + Math.sin(t * 0.05) * 0.5,
      Math.sin(angle) * r,
    );
    // The fuselage points along local +Z, and the orbit's direction of travel
    // at (cos a, sin a)·r is (−sin a, cos a): a yaw of −a lines the two up.
    groupRef.current.rotation.y = -angle;

    // Red anti-collision beacon — slow single flash (~0.8 Hz)
    if (beaconRef.current) beaconRef.current.visible = t % 1.2 < 0.3;
    // White wingtip strobes — double flash every ~1.4 s
    const sp = t % 1.4;
    const strobeOn = sp < 0.06 || (sp > 0.12 && sp < 0.18);
    if (strobeLRef.current) strobeLRef.current.visible = strobeOn;
    if (strobeRRef.current) strobeRRef.current.visible = strobeOn;
  });

  const nav = (color: string, pos: [number, number, number]) => (
    <mesh position={pos}>
      <sphereGeometry args={[0.06, 8, 8]} />
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  );

  return (
    <group ref={groupRef}>
      {/* Fuselage */}
      <mesh>
        <boxGeometry args={[0.22, 0.12, 1.0]} />
        <meshBasicMaterial color="#e5e7eb" />
      </mesh>
      {/* Wings */}
      <mesh position={[0, 0, -0.05]}>
        <boxGeometry args={[1.4, 0.035, 0.22]} />
        <meshBasicMaterial color="#d1d5db" />
      </mesh>
      {/* Vertical stabilizer */}
      <mesh position={[0, 0.12, -0.45]}>
        <boxGeometry args={[0.04, 0.18, 0.14]} />
        <meshBasicMaterial color="#9ca3af" />
      </mesh>
      {/* Horizontal stabilizer */}
      <mesh position={[0, 0.02, -0.45]}>
        <boxGeometry args={[0.4, 0.03, 0.12]} />
        <meshBasicMaterial color="#9ca3af" />
      </mesh>

      {/* Navigation lights (steady): green starboard, red port, white tail.
          Facing +Z with +Y up, starboard is −X. */}
      {nav("#22c55e", [-0.7, 0, -0.05])}
      {nav("#ef4444", [0.7, 0, -0.05])}
      {nav("#f8fafc", [0, 0.17, -0.5])}

      {/* Red anti-collision beacon (top of fuselage) */}
      <mesh ref={beaconRef} position={[0, 0.09, 0]}>
        <sphereGeometry args={[0.08, 8, 8]} />
        <meshBasicMaterial color="#ff2d2d" toneMapped={false} />
      </mesh>
      {/* White wingtip strobes (double flash) */}
      <mesh ref={strobeRRef} position={[-0.7, 0.05, -0.05]}>
        <sphereGeometry args={[0.08, 8, 8]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </mesh>
      <mesh ref={strobeLRef} position={[0.7, 0.05, -0.05]}>
        <sphereGeometry args={[0.08, 8, 8]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </mesh>

      {/* Contrail */}
      <mesh position={[0, 0, -1.2]}>
        <boxGeometry args={[0.02, 0.02, 2.0]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.15} />
      </mesh>
    </group>
  );
}

// ─── Export ───────────────────────────────────────────────────────
/** Static scenery. Memoized: it takes no props, so it must not be re-rendered
 *  every time the app re-renders for a hover. */
export default memo(function Environment() {
  return (
    <group>
      <Streets />
      <Park />
      <Canal />
      <StreetLights />
      <Birds />
      <Airplane />
    </group>
  );
});
