import { useEffect, useLayoutEffect, useRef, type ComponentRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Stars, Grid } from "@react-three/drei";
import * as THREE from "three";
import City, { layoutCity } from "./City";
import Environment from "./Environment";
import Filler from "./Filler";
import { LANDMARK_HEIGHT } from "./Landmark";
import { LANDMARK_PLOT } from "../data/cityLayout";
import type { SiteData, StudioSummary } from "../data/mockData";
import type { HoverTarget, Selection } from "./selection";

type OrbitControlsHandle = ComponentRef<typeof OrbitControls>;

interface SceneProps {
  sites: SiteData[];
  studio: StudioSummary;
  categoryFilter: string | null;
  /** What the detail panel is showing, if anything. */
  selected: Selection | null;
  onHover: (h: HoverTarget | null) => void;
  /** A tower was clicked — or, with null, the empty canvas. */
  onClick: (s: SiteData | null) => void;
  onSelectLandmark: () => void;
  /** What to fly the camera to. Pass a fresh object to re-fire the flight. */
  focusRequest: Selection | null;
}

const DEFAULT_CAMERA: [number, number, number] = [20, 17, 26];
const DEFAULT_TARGET = new THREE.Vector3(0, 2, 0);
const FOCUS_DISTANCE = 15;
/** The landmark is half again as tall as any tower, so it is framed from further off. */
const LANDMARK_FOCUS_DISTANCE = 21;
/**
 * When focusing, the tower is aimed this far left of screen centre so it sits
 * in the clear space beside the detail panel rather than underneath it.
 */
const FOCUS_SIDE_OFFSET = 2.2;

/**
 * Procedural night-sky environment for PBR reflections. This replaces drei's
 * `<Environment preset="night">`, which downloaded an HDR from a third-party
 * CDN on every open: whenever that request failed or stalled (offline, CDN
 * blocked) the whole canvas stayed blank, and parsing the HDR froze the main
 * thread. A tiny equirect gradient baked here keeps the soft sheen on metal
 * and water with zero network requests and no parse cost.
 */
function NightEnvironment() {
  const { scene } = useThree();

  // Layout effect, not a plain effect: it runs before the first frame is
  // rendered, so materials compile with the environment already in place
  // instead of recompiling every shader a frame later.
  useLayoutEffect(() => {
    const W = 64, H = 32;
    const data = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) {
      const elev = ((y + 0.5) / H - 0.5) * 2; // -1 nadir … 0 horizon … 1 zenith
      const band = Math.exp(-((elev - 0.1) ** 2) / 0.03); // glow hugging the horizon
      const sky = Math.max(0, elev); // zenith a touch lighter than the horizon
      for (let x = 0; x < W; x++) {
        const u = (x + 0.5) / W;
        // One warm glow on the far side of the city (azimuth ≈ 0.1), wrap-aware
        const du = Math.abs(u - 0.1);
        const glow = Math.max(0, 1 - Math.min(du, 1 - du) * 2.2) * band;
        const i = (y * W + x) * 4;
        data[i] = 5 + 10 * sky + 112 * glow;
        data[i + 1] = 7 + 12 * sky + 84 * glow;
        data[i + 2] = 16 + 26 * sky + 52 * glow;
        data[i + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    scene.environment = tex;
    return () => {
      scene.environment = null;
      tex.dispose();
    };
  }, [scene]);

  return null;
}

/**
 * Nothing that casts a shadow moves on its own — the sun is fixed, the
 * scenery is static, and a tower only breathes while it is hovered — so the
 * shadow map is rendered on demand instead of every frame. `needsUpdate` is
 * raised when the towers change, for a few frames while everything first
 * mounts, and by Building for the duration of its hover animation.
 */
function StaticShadows({ sites }: { sites: SiteData[] }) {
  const gl = useThree((s) => s.gl);
  const settling = useRef(0);

  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    settling.current = 4; // first frames: scenery and towers are still mounting
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
  }, [gl, sites]);

  useFrame(() => {
    if (settling.current > 0) {
      settling.current--;
      gl.shadowMap.needsUpdate = true;
    }
  });

  return null;
}

/**
 * Flies the camera to the tower named by `focusRequest` — the landmark
 * included — or back to the overview when the request is cleared. The flight
 * is eased in useFrame and OrbitControls stays live throughout, so a drag
 * simply takes over mid-way.
 */
function CameraRig({ sites, focusRequest }: { sites: SiteData[]; focusRequest: Selection | null }) {
  const controls = useRef<OrbitControlsHandle>(null);
  const { camera } = useThree();
  const goal = useRef<{ target: THREE.Vector3; position: THREE.Vector3 } | null>(null);
  const flewAway = useRef(false);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    if (focusRequest) {
      // Aim at the middle of the tower, from far enough away to frame it whole.
      let center: THREE.Vector3;
      let distance: number;
      if (focusRequest.kind === "landmark") {
        center = new THREE.Vector3(LANDMARK_PLOT[0], LANDMARK_HEIGHT * 0.5, LANDMARK_PLOT[1]);
        distance = LANDMARK_FOCUS_DISTANCE;
      } else {
        const placed = layoutCity(sites).get(focusRequest.site.id);
        if (!placed) return;
        center = new THREE.Vector3(placed.position[0], placed.height * 0.55, placed.position[2]);
        distance = FOCUS_DISTANCE;
      }
      // Shift the aim point to the camera's right: the tower then renders
      // left of centre, clear of the detail panel, without changing the angle.
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const target = center.add(right.multiplyScalar(FOCUS_SIDE_OFFSET));
      // Keep the user's current viewing angle, just move in closer.
      const dir = camera.position.clone().sub(c.target).normalize();
      goal.current = { target, position: target.clone().add(dir.multiplyScalar(distance)) };
      flewAway.current = true;
    } else if (flewAway.current) {
      goal.current = { target: DEFAULT_TARGET.clone(), position: new THREE.Vector3(...DEFAULT_CAMERA) };
      flewAway.current = false;
    }
  }, [focusRequest, sites, camera]);

  useFrame((_, dt) => {
    const g = goal.current;
    const c = controls.current;
    if (!g || !c) return;
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 4.5); // frame-rate independent easing
    c.target.lerp(g.target, k);
    camera.position.lerp(g.position, k);
    if (c.target.distanceTo(g.target) < 0.01 && camera.position.distanceTo(g.position) < 0.01) {
      goal.current = null;
    }
  });

  return (
    <OrbitControls
      ref={controls}
      enablePan={false}
      minDistance={8}
      maxDistance={60}
      minPolarAngle={Math.PI / 6}
      maxPolarAngle={Math.PI / 2.15}
      target={[0, 2, 0]}
    />
  );
}

function Ground() {
  return (
    <group>
      {/* Ground sits slightly below y=0 so nothing above it can z-fight */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} receiveShadow>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#05060d" metalness={0.9} roughness={0.35} />
      </mesh>
      <Grid
        position={[0, 0.005, 0]}
        args={[80, 80]}
        cellSize={1}
        cellThickness={0.3}
        cellColor="#1e1b4b"
        sectionSize={5}
        sectionThickness={0.6}
        sectionColor="#4338ca"
        fadeDistance={55}
        fadeStrength={1.2}
        infiniteGrid
      />
    </group>
  );
}

export default function Scene({
  sites,
  studio,
  categoryFilter,
  selected,
  onHover,
  onClick,
  onSelectLandmark,
  focusRequest,
}: SceneProps) {
  return (
    <Canvas
      // "percentage" is what three actually uses now; the default ("soft") is
      // deprecated and logs a console warning the first time a shadow pass runs.
      shadows="percentage"
      camera={{ position: DEFAULT_CAMERA, fov: 48, near: 0.5, far: 160 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
      onPointerMissed={() => onClick(null)}
    >
      <color attach="background" args={["#05060a"]} />
      <fog attach="fog" args={["#05060a", 36, 120]} />

      <ambientLight intensity={0.26} color="#8b9bd4" />
      <directionalLight
        position={[10, 20, 8]}
        intensity={0.7}
        color="#c7d2fe"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-far={60}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
      />
      {/* Colored rim lights */}
      <pointLight position={[-15, 10, -15]} intensity={20} color="#ec4899" distance={40} />
      <pointLight position={[15, 10, -15]} intensity={20} color="#22d3ee" distance={40} />
      <pointLight position={[0, 15, 15]} intensity={12} color="#a78bfa" distance={35} />

      <Stars radius={120} depth={50} count={3000} factor={4} saturation={0} fade speed={0.5} />
      <NightEnvironment />

      <Ground />

      <Environment />
      <StaticShadows sites={sites} />
      <City
        sites={sites}
        studio={studio}
        categoryFilter={categoryFilter}
        selected={selected}
        onHover={onHover}
        onClick={onClick}
        onSelectLandmark={onSelectLandmark}
      />
      <Filler />

      <CameraRig sites={sites} focusRequest={focusRequest} />
    </Canvas>
  );
}
