import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export interface Part {
  /** A unit geometry; consumed by the merge and not kept. */
  geometry: THREE.BufferGeometry;
  /** Where this copy sits. Defaults to the origin. */
  at?: THREE.Matrix4;
  /** Multiplies the part's texture coordinates — the same effect as a texture `repeat`. */
  uvScale?: [number, number];
}

/**
 * Composes a translate → rotate → scale matrix, in the same order React Three
 * Fiber applies its position / rotation / scale props.
 */
export function trs(
  position: [number, number, number],
  rotation: [number, number, number] = [0, 0, 0],
  scale: number | [number, number, number] = 1,
): THREE.Matrix4 {
  const s = typeof scale === "number" ? [scale, scale, scale] : scale;
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
    new THREE.Vector3(s[0], s[1], s[2]),
  );
}

/**
 * Bakes many small static parts into one geometry so the renderer draws them
 * in a single call instead of one per part.
 *
 * Each part is cloned, transformed and expanded to plain triangles: merging
 * needs every part to share one vertex layout, and indexed and non-indexed
 * inputs (a box and an icosahedron, say) cannot be mixed.
 */
export function mergeParts(parts: Part[]): THREE.BufferGeometry {
  if (parts.length === 0) throw new Error("mergeParts: nothing to merge");
  const baked = parts.map(({ geometry, at, uvScale }) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (uvScale) {
      const uv = g.getAttribute("uv") as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * uvScale[0], uv.getY(i) * uvScale[1]);
      }
    }
    if (at) g.applyMatrix4(at);
    return g;
  });
  // mergeGeometries returns null when the inputs do not share one set of
  // attributes; the typings do not say so.
  const merged = mergeGeometries(baked, false);
  for (const g of baked) g.dispose();
  if (!merged) throw new Error("mergeParts: these geometries cannot be merged — their attributes differ");
  return merged;
}
