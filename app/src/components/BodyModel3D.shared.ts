// Shared, platform-agnostic helpers for the 3D "Pain Area" body model.
// Kept free of any react-three-fiber import so both the web (DOM renderer) and
// native (expo-gl) variants of <BodyModel3D> can reuse it. Only pure logic lives
// here: asset resolution, model fitting, raycast->pain-point conversion, region
// heuristics, severity colouring, and the compact doctor payload builder.
// See BodyModel3D.web.tsx and BodyModel3D.tsx for the R3F rendering.
import { Asset } from 'expo-asset';
import * as THREE from 'three';

import { chipFor, type UrgencyKey } from '@/theme/urgency';

// The 8.9MB glTF binary lives at APP/assets/models/human-body.glb. Metro resolves
// this require to a bundled asset URI because metro.config.js registers `glb` in
// resolver.assetExts.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const MODEL_MODULE = require('@/assets/models/human-body.glb');

// World-space size we scale the longest model axis to, so the framing/camera math
// is independent of the raw model units baked into the .glb.
export const MODEL_TARGET_SIZE = 1.4;

// Framing. At z 3.4 with fov 42 the camera shows 2 * 3.4 * tan(21°) ≈ 2.61 world
// units of height. The Pain Area bottom sheet covers the lower ~40% of the
// screen, so the eye line sits BELOW the origin: that hangs the body — which
// prepareModel centres on the origin — in the upper ~58%, where every part of it
// is reachable by a tap. Orbiting about the same point keeps the body on the
// azimuth axis, so spinning it doesn't swing it out of frame.
export const CAMERA_POSITION: [number, number, number] = [0, -0.5, 3.4];
export const CAMERA_TARGET: [number, number, number] = [0, -0.5, 0];

// Marker geometry, in the same world units — sized against MODEL_TARGET_SIZE so
// a dot stays about a palm wide on the body. Bigger and it straddles two
// regions; smaller and it is hard to hit again to remove.
export const MARKER_RADIUS = MODEL_TARGET_SIZE * 0.023;
export const MARKER_RING_INNER = MARKER_RADIUS * 1.2;
export const MARKER_RING_OUTER = MARKER_RADIUS * 1.76;

// Pointer travel (px) between down and up above which a gesture counts as a
// rotate-drag, not a pinpoint tap. Keeps taps from fighting OrbitControls.
export const CLICK_MOVE_THRESHOLD = 6;

// Severity label per pain level (1..5). Also drives the bottom-sheet caption.
export const PAIN_LABELS = ['Mild level', 'Mild-moderate', 'Moderate level', 'Severe level', 'Worst pain'];

export function levelLabelFor(level: number): string {
  return PAIN_LABELS[Math.min(Math.max(level, 1), 5) - 1];
}

// ---- Pain point model ------------------------------------------------------

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Internal point: carries the surface normal so a marker can lie flat on the mesh. */
export interface PainPoint {
  id: string;
  region: string;
  level: number; // 1..5
  levelLabel: string;
  point: Vec3;
  normal?: Vec3;
}

/** Props shared by the web + native <BodyModel3D> variants. */
export interface BodyModel3DProps {
  /** Currently selected pain level (1..5) applied to the next tap. */
  level: number;
  /** All placed pain points (owned by the parent screen). */
  points: PainPoint[];
  /** Tap on the mesh -> new point at the exact hit. */
  onAddPoint: (point: PainPoint) => void;
  /** Tap on an existing marker -> remove it (toggle). */
  onRemovePoint: (id: string) => void;
}

// ---- Severity colour (single source of truth: @/theme/urgency) -------------

export function urgencyKeyForLevel(level: number): UrgencyKey {
  if (level >= 4) return 'RED'; // 4-5 severe
  if (level === 3) return 'YELLOW'; // 3 moderate
  return 'GREEN'; // 1-2 mild
}

/** Vivid, on-body marker colour derived from the shared urgency palette. */
export function markerColorForLevel(level: number): string {
  return chipFor(urgencyKeyForLevel(level)).fg;
}

// ---- Model loading + fitting ----------------------------------------------

// Resolve the GLB to a loadable URI. On web this is a Metro-served URL; on native
// downloadAsync() populates a file:// localUri. Both are consumable by GLTFLoader.
export async function resolveModelUri(): Promise<string> {
  const asset = Asset.fromModule(MODEL_MODULE);
  if (!asset.downloaded) {
    try {
      await asset.downloadAsync();
    } catch {
      // Fall through to whatever uri we have — on web the uri is already valid.
    }
  }
  return asset.localUri ?? asset.uri;
}

// Center the object on the origin and uniformly scale it so its longest axis
// equals `target`. Mutates the object in place.
/** What <BodyModel3D> needs after loading the .glb: how to frame it, and the
 *  world-space box the region heuristic measures hits against. */
export interface PreparedModel {
  /** Uniform scale for the wrapper <group>. */
  scale: number;
  /** Wrapper <group> position that centres the body on the origin. */
  position: [number, number, number];
  /** World-space bounds of the *posed* body (centred on the origin). */
  bounds: THREE.Box3;
}

/**
 * Object-space bounding box of the geometry as it is actually *posed*.
 *
 * `Box3.setFromObject` cannot be used here: it reads `geometry.boundingBox`,
 * which for a skinned mesh is the bind pose (this model's spans x ±0.843, arms
 * out) and not the arms-down silhouette on screen. `getVertexPosition` runs the
 * bone transform per vertex, so sampling it gives the real box.
 * ponytail: samples ≤ 4000 vertices — plenty for a bounding box, and it keeps a
 * 20k-vertex mesh from blocking a frame on a low-end phone.
 */
function posedBox(root: THREE.Object3D): THREE.Box3 {
  root.updateWorldMatrix(true, true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;
    const positions = mesh.geometry.attributes.position;
    const step = Math.max(1, Math.floor(positions.count / 4000));
    for (let i = 0; i < positions.count; i += step) {
      mesh.getVertexPosition(i, v); // SkinnedMesh applies the bone transform
      box.expandByPoint(v.applyMatrix4(mesh.matrixWorld));
    }
  });
  return box;
}

/**
 * Make a freshly loaded GLTF scene usable, and return its framing + bounds.
 *
 * Two properties of this particular .glb drive everything here:
 *
 *  1. It is a SKINNED Sketchfab export, so it must NOT be `Object3D.clone()`d.
 *     `clone()` copies the meshes but shares the source `Skeleton`, so the copy
 *     is still driven by the ORIGINAL bones and silently ignores any scale or
 *     position set on the copy's root — the body renders at raw size with its
 *     feet at the origin (head above the viewport) no matter what the fit math
 *     says. So we use the loaded scene as-is and put the fit transform on a
 *     wrapper <group>, which the bones are children of and therefore do follow.
 *  2. It ships a 3.19 × 3.19 `Floor_Floor_0` ground plane alongside the body.
 *     Left in, it dominates the bounding box (making every region label
 *     meaningless) and is raycastable (tapping the ground places a pain point).
 *     Anything without a skeleton is scenery here, so it goes.
 *
 * Mutates `scene` (drops the floor) — safe to call repeatedly, because useGLTF
 * caches one scene per url and the second call finds nothing left to remove.
 */
export function prepareModel(
  scene: THREE.Object3D,
  target: number = MODEL_TARGET_SIZE,
): PreparedModel {
  const scenery: THREE.Object3D[] = [];
  scene.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh) scenery.push(mesh);
  });
  for (const mesh of scenery) mesh.removeFromParent();

  const box = posedBox(scene);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const scale = target / maxDim;

  // The group centres the body, so its world bounds are just the scaled size
  // laid symmetrically around the origin.
  const half = size.multiplyScalar(scale / 2);
  return {
    scale,
    position: [-center.x * scale, -center.y * scale, -center.z * scale],
    bounds: new THREE.Box3(half.clone().negate(), half),
  };
}

// ---- Raycast hit -> pain point --------------------------------------------

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const round = (v: number): number => Math.round(v * 1000) / 1000;

let pointSeq = 0;
function nextId(): string {
  pointSeq += 1;
  return `pp-${Date.now().toString(36)}-${pointSeq}`;
}

/**
 * Coarse body-region label from a world-space hit and the model's bounding box.
 * Normalizes the hit within [min,max] on each axis and buckets it. Front is +Z
 * (the side facing the camera); anything behind the mid-plane is "Back".
 */
export function regionForHit(point: Vec3, bounds: THREE.Box3): string {
  const { min, max } = bounds;
  const ty = clamp01((point.y - min.y) / ((max.y - min.y) || 1)); // 0 feet -> 1 head
  const tx = clamp01((point.x - min.x) / ((max.x - min.x) || 1)); // 0..1 across
  const midX = (min.x + max.x) / 2;
  const midZ = (min.z + max.z) / 2;
  const side = point.x < midX ? 'Left' : 'Right';
  const back = point.z < midZ;
  const offCenter = Math.abs(tx - 0.5) > 0.3;

  if (ty >= 0.88) return 'Head';
  if (ty >= 0.8) return back ? 'Nape' : 'Neck/Shoulder';
  if (ty < 0.3) return `${side} Leg`;
  if (offCenter) return `${side} Arm`;
  if (back) return ty >= 0.55 ? 'Upper Back' : 'Lower Back';
  if (ty >= 0.62) return 'Chest';
  if (ty >= 0.45) return 'Abdomen';
  return 'Pelvis';
}

/** Convert a face normal (mesh-local) to a world-space unit vector. */
function worldNormal(
  face: { normal: THREE.Vector3 } | null | undefined,
  object: THREE.Object3D,
): Vec3 | undefined {
  if (!face) return undefined;
  const n = face.normal
    .clone()
    .applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(object.matrixWorld))
    .normalize();
  return { x: round(n.x), y: round(n.y), z: round(n.z) };
}

/** Build a PainPoint from an R3F intersection (point/face/object) + selected level. */
export function buildPointFromHit(args: {
  point: THREE.Vector3;
  face: { normal: THREE.Vector3 } | null | undefined;
  object: THREE.Object3D;
  bounds: THREE.Box3;
  level: number;
}): PainPoint {
  const { point, face, object, bounds, level } = args;
  const p: Vec3 = { x: round(point.x), y: round(point.y), z: round(point.z) };
  return {
    id: nextId(),
    region: regionForHit(p, bounds),
    level,
    levelLabel: levelLabelFor(level),
    point: p,
    normal: worldNormal(face, object),
  };
}
