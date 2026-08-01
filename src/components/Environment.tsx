import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import * as THREE from "three";
import { CANAL_POS, PARK_POS } from "./City";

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

function Marking({
  position,
  args,
  color,
  opacity,
}: {
  position: [number, number, number];
  args: [number, number];
  color: string;
  opacity: number;
}) {
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={args} />
      <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

function Streets() {
  const markings: React.ReactNode[] = [];

  // Horizontal roads (along X)
  H_STREETS.forEach((z) => {
    markings.push(
      <mesh key={`road-h${z}`} position={[0, Y.road, z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[ROAD_LEN, ROAD_W]} />
        <RoadMaterial />
      </mesh>,
    );
    // Centre line — broken at every vertical-road crossing
    const hGaps: [number, number][] = V_STREETS.map((vx) => [vx - ROAD_W / 2, vx + ROAD_W / 2]);
    for (const seg of lineSegments(ROAD_LEN / 2, hGaps)) {
      markings.push(
        <Marking key={`cl-h${z}-${seg.c.toFixed(2)}`} position={[seg.c, Y.marking, z]} args={[seg.l, 0.05]} color="#fbbf24" opacity={0.75} />,
      );
    }
    // Dashed lanes (skip junctions with vertical roads)
    for (let x = -13; x <= 13; x += 1.3) {
      if (nearAny(x, V_STREETS, 1.3)) continue;
      markings.push(
        <Marking key={`d-h${z}-${x}a`} position={[x, Y.marking, z - 0.42]} args={[0.5, 0.035]} color="#e2e8f0" opacity={0.5} />,
        <Marking key={`d-h${z}-${x}b`} position={[x, Y.marking, z + 0.42]} args={[0.5, 0.035]} color="#e2e8f0" opacity={0.5} />,
      );
    }
    // Curbs
    for (const side of [-1, 1]) {
      markings.push(
        <mesh key={`curb-h${z}-${side}`} position={[0, Y.curb, z + side * 0.97]}>
          <boxGeometry args={[ROAD_LEN, 0.03, 0.14]} />
          <meshStandardMaterial color="#46587a" emissive="#1e3a5f" emissiveIntensity={0.5} roughness={0.6} metalness={0.35} />
        </mesh>,
      );
    }
  });

  // Vertical roads (along Z)
  V_STREETS.forEach((x) => {
    markings.push(
      <mesh key={`road-v${x}`} position={[x, Y.road, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[ROAD_W, ROAD_LEN]} />
        <RoadMaterial />
      </mesh>,
    );
    // Centre line — broken at every horizontal-road crossing
    const vGaps: [number, number][] = H_STREETS.map((hz) => [hz - ROAD_W / 2, hz + ROAD_W / 2]);
    for (const seg of lineSegments(ROAD_LEN / 2, vGaps)) {
      markings.push(
        <Marking key={`cl-v${x}-${seg.c.toFixed(2)}`} position={[x, Y.marking, seg.c]} args={[0.05, seg.l]} color="#fbbf24" opacity={0.75} />,
      );
    }
    for (let z = -13; z <= 13; z += 1.3) {
      if (nearAny(z, H_STREETS, 1.3)) continue;
      markings.push(
        <Marking key={`d-v${x}-${z}a`} position={[x - 0.42, Y.marking, z]} args={[0.035, 0.5]} color="#e2e8f0" opacity={0.5} />,
        <Marking key={`d-v${x}-${z}b`} position={[x + 0.42, Y.marking, z]} args={[0.035, 0.5]} color="#e2e8f0" opacity={0.5} />,
      );
    }
    for (const side of [-1, 1]) {
      markings.push(
        <mesh key={`curb-v${x}-${side}`} position={[x + side * 0.97, Y.curb, 0]}>
          <boxGeometry args={[0.14, 0.03, ROAD_LEN]} />
          <meshStandardMaterial color="#46587a" emissive="#1e3a5f" emissiveIntensity={0.5} roughness={0.6} metalness={0.35} />
        </mesh>,
      );
    }
  });

  // Crosswalks — one correctly-oriented zebra per intersection approach
  const cwOff = ROAD_W / 2 + 0.4; // band sits just outside the intersection box
  for (const hz of H_STREETS) {
    for (const vx of V_STREETS) {
      // Across the horizontal road (E & W): stripes long-X, thin-Z, lined in Z
      for (const sx of [-1, 1]) {
        for (let k = -2; k <= 2; k++) {
          markings.push(
            <Marking key={`cw-h-${hz}-${vx}-${sx}-${k}`} position={[vx + sx * cwOff, Y.marking, hz + k * 0.32]} args={[0.6, 0.15]} color="#e2e8f0" opacity={0.4} />,
          );
        }
      }
      // Across the vertical road (N & S): stripes thin-X, long-Z, lined in X
      for (const sz of [-1, 1]) {
        for (let k = -2; k <= 2; k++) {
          markings.push(
            <Marking key={`cw-v-${hz}-${vx}-${sz}-${k}`} position={[vx + k * 0.32, Y.marking, hz + sz * cwOff]} args={[0.15, 0.6]} color="#e2e8f0" opacity={0.4} />,
          );
        }
      }
    }
  }

  // Neon strips framing Central Park along its ring roads (x = ±5, z = ±5)
  for (const x of [-5, 5]) {
    for (const side of [-1, 1]) {
      markings.push(
        <Marking key={`neon-v${x}-${side}`} position={[x + side * 0.95, Y.marking, 0]} args={[0.06, ROAD_LEN]} color="#22d3ee" opacity={0.5} />,
      );
    }
  }
  for (const z of [-5, 5]) {
    for (const side of [-1, 1]) {
      markings.push(
        <Marking key={`neon-h${z}-${side}`} position={[0, Y.marking, z + side * 0.95]} args={[ROAD_LEN, 0.06]} color="#22d3ee" opacity={0.5} />,
      );
    }
  }

  return <group>{markings}</group>;
}

// ─── Canal / Lake ──────────────────────────────────────────────────
function Shoreline() {
  // local coords, relative to canal center
  const rocks: [number, number][] = [
    [2.55, 0.7], [-2.55, -0.6], [1.8, -1.45], [-1.8, 1.4], [2.4, -1.2], [-2.3, 1.1],
  ];
  return (
    <group>
      {/* sand / beach border */}
      <mesh position={[0, Y.ring, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[2.58, 1.85, 1]}>
        <ringGeometry args={[0.9, 1.0, 64]} />
        <meshStandardMaterial color="#3b2f20" roughness={0.95} />
      </mesh>
      {/* subtle neon under-waterline glow */}
      <mesh position={[0, Y.ring - 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[2.52, 1.8, 1]}>
        <ringGeometry args={[0.95, 1.0, 64]} />
        <meshBasicMaterial color="#0ea5e9" transparent opacity={0.16} depthWrite={false} />
      </mesh>
      {rocks.map(([x, z], i) => (
        <mesh key={i} position={[x, 0.06, z]} scale={0.8 + (i % 3) * 0.2} rotation={[0.3 * i, 0.7 * i, 0.2]}>
          <dodecahedronGeometry args={[0.13, 0]} />
          <meshStandardMaterial color="#4b5563" roughness={0.95} metalness={0.1} />
        </mesh>
      ))}
      {/* reed clumps on opposite shores */}
      {[[2.3, 1.0], [-2.3, -1.0]].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          {Array.from({ length: 5 }, (_, j) => (
            <mesh key={j} position={[(j - 2) * 0.05, 0.22, (j % 2) * 0.05]} rotation={[0, 0, (j - 2) * 0.05]}>
              <cylinderGeometry args={[0.008, 0.012, 0.44, 4]} />
              <meshStandardMaterial color="#14532d" emissive="#22c55e" emissiveIntensity={0.15} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function LilyPads() {
  const pads: [number, number][] = [
    [1.0, 0.4], [-1.2, -0.3], [0.3, 0.55], [-0.6, -0.5],
  ];
  return (
    <group>
      {pads.map(([x, z], i) => (
        <group key={i} position={[x, Y.water + 0.012, z]}>
          <mesh rotation={[-Math.PI / 2, 0, i]}>
            <circleGeometry args={[0.12, 16]} />
            <meshStandardMaterial color="#166534" emissive="#22c55e" emissiveIntensity={0.2} roughness={0.8} transparent opacity={0.9} />
          </mesh>
          {i % 2 === 0 && (
            <mesh position={[0.04, 0.03, 0]}>
              <sphereGeometry args={[0.025, 8, 8]} />
              <meshStandardMaterial color="#f9a8d4" emissive="#f472b6" emissiveIntensity={1.2} />
            </mesh>
          )}
        </group>
      ))}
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
      {[-0.3, 0.3].map((dx) => (
        <mesh key={dx} position={[1.7 + dx, 0.05, 0.55]}>
          <cylinderGeometry args={[0.02, 0.02, 0.12, 6]} />
          <meshStandardMaterial color="#292524" />
        </mesh>
      ))}

      {/* Surface glints */}
      <Sparkles count={18} scale={[5, 0.5, 3.5]} position={[0, 0.12, 0]} size={2} speed={0.3} color="#7dd3fc" />

      <Boat />
    </group>
  );
}

// ─── Parks ────────────────────────────────────────────────────────
type TreeVariant = "conifer" | "broadleaf" | "shade";

function Tree({
  position,
  scale = 1,
  variant = "conifer",
}: {
  position: [number, number, number];
  scale?: number;
  variant?: TreeVariant;
}) {
  return (
    <group position={position} scale={scale}>
      {/* trunk */}
      <mesh position={[0, 0.3, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.07, 0.6, 6]} />
        <meshStandardMaterial color="#4a3728" roughness={0.9} />
      </mesh>
      {variant === "conifer" && (
        <>
          <mesh position={[0, 0.78, 0]} castShadow>
            <coneGeometry args={[0.32, 0.7, 8]} />
            <meshStandardMaterial color="#065f46" emissive="#10b981" emissiveIntensity={0.18} roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.55, 0]} castShadow>
            <coneGeometry args={[0.38, 0.5, 8]} />
            <meshStandardMaterial color="#064e3b" emissive="#10b981" emissiveIntensity={0.12} roughness={0.85} />
          </mesh>
        </>
      )}
      {variant === "broadleaf" && (
        <mesh position={[0, 0.82, 0]} castShadow>
          <icosahedronGeometry args={[0.34, 1]} />
          <meshStandardMaterial color="#0e6e3e" emissive="#22c55e" emissiveIntensity={0.14} roughness={0.8} flatShading />
        </mesh>
      )}
      {variant === "shade" && (
        <>
          <mesh position={[0, 0.72, 0]} castShadow>
            <icosahedronGeometry args={[0.42, 1]} />
            <meshStandardMaterial color="#0b5a34" emissive="#16a34a" emissiveIntensity={0.12} roughness={0.85} flatShading />
          </mesh>
          <mesh position={[0.2, 0.92, 0.06]} castShadow>
            <icosahedronGeometry args={[0.26, 1]} />
            <meshStandardMaterial color="#0e6e3e" emissive="#22c55e" emissiveIntensity={0.14} roughness={0.8} flatShading />
          </mesh>
        </>
      )}
    </group>
  );
}

function Bush({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.12, 0]} castShadow>
        <icosahedronGeometry args={[0.18, 1]} />
        <meshStandardMaterial color="#0b5a34" emissive="#16a34a" emissiveIntensity={0.12} roughness={0.85} flatShading />
      </mesh>
      <mesh position={[0.14, 0.1, 0.06]} castShadow>
        <icosahedronGeometry args={[0.12, 1]} />
        <meshStandardMaterial color="#0e6e3e" emissive="#22c55e" emissiveIntensity={0.14} roughness={0.85} flatShading />
      </mesh>
    </group>
  );
}

function Rock({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <mesh position={position} scale={scale} rotation={[0.3, 0.5, 0.2]} castShadow>
      <dodecahedronGeometry args={[0.16, 0]} />
      <meshStandardMaterial color="#3f4757" roughness={0.9} metalness={0.1} />
    </mesh>
  );
}

function FlowerBed({ position }: { position: [number, number, number] }) {
  const colors = ["#f472b6", "#fbbf24", "#a78bfa", "#fb7185", "#fde68a"];
  const spots: [number, number, string][] = [
    [0, 0, colors[0]], [0.18, 0.05, colors[1]], [-0.16, 0.08, colors[2]],
    [0.08, -0.18, colors[3]], [-0.12, -0.1, colors[4]], [0.2, -0.12, colors[0]],
  ];
  return (
    <group position={position}>
      {spots.map((s, i) => (
        <mesh key={i} position={[s[0], 0.08, s[1]]}>
          <sphereGeometry args={[0.035, 6, 6]} />
          <meshStandardMaterial color={s[2]} emissive={s[2]} emissiveIntensity={1.4} />
        </mesh>
      ))}
    </group>
  );
}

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

function Park() {
  const [px, pz] = PARK_POS;
  const hedgeY = Y.grass + 0.07;
  const half = 3.6; // Central Park half-extent (the lake sits at its center)

  // Tree allée ringing the lawn (x, z, variant) — all well outside the lake
  const ringTrees: [number, number, TreeVariant][] = [
    [-3.1, -3.1, "shade"], [-1.55, -3.1, "broadleaf"], [0, -3.1, "conifer"], [1.55, -3.1, "broadleaf"], [3.1, -3.1, "shade"],
    [-3.1, 3.1, "conifer"], [-1.55, 3.1, "shade"], [0, 3.1, "broadleaf"], [1.55, 3.1, "conifer"], [3.1, 3.1, "broadleaf"],
    [-3.1, -1.55, "broadleaf"], [-3.1, 1.55, "conifer"],
    [3.1, -1.55, "conifer"], [3.1, 1.55, "shade"],
  ];
  const hedge: [number, number, number, number][] = [
    [0, half, half * 2, 0.16], [0, -half, half * 2, 0.16], [half, 0, 0.16, half * 2], [-half, 0, 0.16, half * 2],
  ];
  const pathMat = <meshStandardMaterial color="#8a817c" roughness={0.95} />;

  return (
    <group position={[px, 0, pz]}>
      {/* Lawn — a huge Central Park rectangle */}
      <mesh position={[0, Y.grass, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[half * 2, half * 2]} />
        <meshStandardMaterial color="#0e5a37" emissive="#10b981" emissiveIntensity={0.12} roughness={0.9} />
      </mesh>
      {/* Hedge border */}
      {hedge.map((b, i) => (
        <mesh key={i} position={[b[0], hedgeY, b[1]]} castShadow>
          <boxGeometry args={[b[2], 0.16, b[3]]} />
          <meshStandardMaterial color="#065f46" emissive="#10b981" emissiveIntensity={0.22} roughness={0.85} />
        </mesh>
      ))}

      {/* Perimeter loop path — a square ring kept outside the lake */}
      <mesh position={[0, 0.055, -2.9]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5.5, 0.34]} />
        {pathMat}
      </mesh>
      <mesh position={[0, 0.055, 2.9]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5.5, 0.34]} />
        {pathMat}
      </mesh>
      <mesh position={[-2.9, 0.055, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.34, 5.5]} />
        {pathMat}
      </mesh>
      <mesh position={[2.9, 0.055, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.34, 5.5]} />
        {pathMat}
      </mesh>

      {/* Tree allée around the perimeter */}
      {ringTrees.map(([x, z, v], i) => (
        <Tree key={i} position={[x, 0, z]} scale={1.0 + (i % 3) * 0.08} variant={v} />
      ))}

      {/* Bethesda-style fountain on the SE lawn */}
      <group position={[2.2, 0, 2.2]}>
        <Fountain />
      </group>

      {/* Bushes, rocks, flower beds in the open quadrants */}
      <Bush position={[-1.9, 0, -1.9]} scale={1.1} />
      <Bush position={[1.9, 0, -1.9]} scale={0.9} />
      <Bush position={[-1.9, 0, 1.9]} scale={0.95} />
      <Rock position={[1.4, 0.05, 1.4]} scale={1.0} />
      <FlowerBed position={[-2.5, 0, 0]} />
      <FlowerBed position={[2.5, 0, 0]} />

      {/* Benches along the loop */}
      {[-1.4, 1.4].map((x) => (
        <mesh key={`bn-${x}`} position={[x, 0.14, -2.65]}>
          <boxGeometry args={[0.5, 0.1, 0.18]} />
          <meshStandardMaterial color="#78716c" roughness={0.8} />
        </mesh>
      ))}
      {[-1.4, 1.4].map((x) => (
        <mesh key={`bs-${x}`} position={[x, 0.14, 2.65]}>
          <boxGeometry args={[0.5, 0.1, 0.18]} />
          <meshStandardMaterial color="#78716c" roughness={0.8} />
        </mesh>
      ))}

      {/* Park lamps at the loop corners */}
      {(
        [
          [2.9, 2.9], [-2.9, 2.9], [2.9, -2.9], [-2.9, -2.9],
        ] as [number, number][]
      ).map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.6, 0]}>
            <cylinderGeometry args={[0.02, 0.03, 1.2, 6]} />
            <meshStandardMaterial color="#6b7280" metalness={0.7} roughness={0.3} />
          </mesh>
          <mesh position={[0, 1.22, 0]}>
            <sphereGeometry args={[0.06, 8, 8]} />
            <meshBasicMaterial color="#fef08a" />
          </mesh>
        </group>
      ))}

      {/* Fireflies over the lawn */}
      <Sparkles count={40} scale={[7, 2.5, 7]} position={[0, 1.2, 0]} size={2.5} speed={0.4} color="#fbbf24" />
    </group>
  );
}

// ─── Street Lights ────────────────────────────────────────────────
function StreetLights() {
  const positions: [number, number, number][] = [];
  // Along every vertical road, lamps on both sides
  for (const x of V_STREETS) {
    for (let z = -12; z <= 12; z += 4) {
      positions.push([x - 0.95, 0, z], [x + 0.95, 0, z]);
    }
  }
  // Along every horizontal road, lamps on both sides (skip spots already on a vertical road)
  for (const z of H_STREETS) {
    for (let x = -12; x <= 12; x += 4) {
      if (V_STREETS.includes(x)) continue;
      positions.push([x, 0, z - 0.95], [x, 0, z + 0.95]);
    }
  }

  return (
    <group>
      {positions.map((pos, i) => (
        <group key={i} position={pos}>
          <mesh position={[0, 0.8, 0]}>
            <cylinderGeometry args={[0.015, 0.025, 1.6, 5]} />
            <meshStandardMaterial color="#4b5563" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0.15, 1.55, 0]} rotation={[0, 0, -Math.PI / 4]}>
            <cylinderGeometry args={[0.01, 0.01, 0.4, 4]} />
            <meshStandardMaterial color="#4b5563" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0.28, 1.6, 0]}>
            <sphereGeometry args={[0.05, 8, 8]} />
            <meshBasicMaterial color="#fde68a" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ─── Birds ────────────────────────────────────────────────────────
function Bird({ wingPhase }: { wingPhase: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.rotation.z = Math.sin(clock.getElapsedTime() * 6 + wingPhase) * 0.35;
  });
  return (
    <group ref={ref}>
      <mesh>
        <sphereGeometry args={[0.04, 6, 6]} />
        <meshBasicMaterial color="#1f2937" />
      </mesh>
      <mesh position={[-0.08, 0, 0]} rotation={[0, 0, 0.3]}>
        <boxGeometry args={[0.14, 0.008, 0.04]} />
        <meshBasicMaterial color="#374151" />
      </mesh>
      <mesh position={[0.08, 0, 0]} rotation={[0, 0, -0.3]}>
        <boxGeometry args={[0.14, 0.008, 0.04]} />
        <meshBasicMaterial color="#374151" />
      </mesh>
    </group>
  );
}

function BirdFlock({ offset, radius, speed, height }: {
  offset: number; radius: number; speed: number; height: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const count = 5;

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.getElapsedTime() * speed + offset;
    const angle = t * 0.2;
    groupRef.current.position.set(
      Math.cos(angle) * radius,
      height + Math.sin(t * 0.35) * 1.5,
      Math.sin(angle) * radius,
    );
    groupRef.current.rotation.y = -angle + Math.PI / 2;
  });

  return (
    <group ref={groupRef}>
      {Array.from({ length: count }, (_, i) => {
        const zOff = (i - Math.floor(count / 2)) * 0.4;
        const xOff = Math.abs(i - Math.floor(count / 2)) * 0.25;
        return (
          <group key={i} position={[xOff, 0, zOff]}>
            <Bird wingPhase={i * 1.3} />
          </group>
        );
      })}
    </group>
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
    groupRef.current.rotation.y = -angle + Math.PI / 2;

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

      {/* Navigation lights (steady): green starboard, red port, white tail */}
      {nav("#22c55e", [0.7, 0, -0.05])}
      {nav("#ef4444", [-0.7, 0, -0.05])}
      {nav("#f8fafc", [0, 0.17, -0.5])}

      {/* Red anti-collision beacon (top of fuselage) */}
      <mesh ref={beaconRef} position={[0, 0.09, 0]}>
        <sphereGeometry args={[0.08, 8, 8]} />
        <meshBasicMaterial color="#ff2d2d" toneMapped={false} />
      </mesh>
      {/* White wingtip strobes (double flash) */}
      <mesh ref={strobeRRef} position={[0.7, 0.05, -0.05]}>
        <sphereGeometry args={[0.08, 8, 8]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </mesh>
      <mesh ref={strobeLRef} position={[-0.7, 0.05, -0.05]}>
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
export default function Environment() {
  return (
    <group>
      <Streets />
      <Park />
      <Canal />
      <StreetLights />
      <BirdFlock offset={0} radius={18} speed={1} height={11} />
      <BirdFlock offset={4} radius={22} speed={0.7} height={13} />
      <BirdFlock offset={8} radius={15} speed={1.3} height={9} />
      <Airplane />
    </group>
  );
}
