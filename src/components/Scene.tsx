import { Canvas } from "@react-three/fiber";
import { OrbitControls, Stars, Grid, Environment as DreiEnv } from "@react-three/drei";
import * as THREE from "three";
import City from "./City";
import Environment from "./Environment";
import Filler from "./Filler";
import type { SiteData } from "../data/mockData";

interface SceneProps {
  sites: SiteData[];
  categoryFilter: string | null;
  selectedSite: SiteData | null;
  onHover: (s: SiteData | null) => void;
  onClick: (s: SiteData | null) => void;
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
  categoryFilter,
  selectedSite,
  onHover,
  onClick,
}: SceneProps) {
  return (
    <Canvas
      shadows
      camera={{ position: [20, 17, 26], fov: 48, near: 0.5, far: 160 }}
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
      <DreiEnv preset="night" />

      <Ground />

      <Environment />
      <City
        sites={sites}
        categoryFilter={categoryFilter}
        selectedSite={selectedSite}
        onHover={onHover}
        onClick={(s) => onClick(s)}
      />
      <Filler />

      <OrbitControls
        enablePan={false}
        minDistance={8}
        maxDistance={60}
        minPolarAngle={Math.PI / 6}
        maxPolarAngle={Math.PI / 2.15}
        target={[0, 2, 0]}
      />
    </Canvas>
  );
}
