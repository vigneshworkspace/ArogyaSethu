// Shared logic for the 3D "Pain Locator" body model (ported from the Expo
// app's BodyModel3D.shared.ts). Pure logic only: model fitting, raycast ->
// pain-point conversion, region heuristics, severity colouring, and the
// compact doctor payload builder. Rendering lives in BodyModel3D.tsx.
import * as THREE from 'three';

// The glTF binary is a static asset served by Vite from public/.
// ONLY the compact coordinate payload ever leaves the browser — never the GLB.
export const MODEL_URL = '/models/human-body.glb';

// World-space size we scale the longest model axis to, so the framing/camera
// math is independent of the raw model units baked into the .glb.
export const MODEL_TARGET_SIZE = 2.2;

// Pointer travel (px) between down and up above which a gesture counts as a
// rotate-drag, not a pinpoint tap. Keeps taps from fighting OrbitControls.
export const CLICK_MOVE_THRESHOLD = 6;

// Severity label per pain level (1..5).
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

/** Compact shape actually sent to the doctor (no normal, no GLB). */
export interface DoctorPainPoint {
    id: string;
    region: string;
    level: number;
    levelLabel: string;
    point: Vec3;
}

// ---- Severity colour --------------------------------------------------------

/** Vivid, on-body marker colour per severity (hex — THREE materials can't read CSS vars). */
export function markerColorForLevel(level: number): string {
    if (level >= 4) return '#e11d48'; // severe — rose
    if (level === 3) return '#f59e0b'; // moderate — amber
    return '#10b981'; // mild — green
}

// ---- Model fitting ----------------------------------------------------------

// Center the object on the origin and uniformly scale it so its longest axis
// equals `target`. Mutates the object in place.
export function fitObject(object: THREE.Object3D, target: number = MODEL_TARGET_SIZE): void {
    const box = new THREE.Box3().setFromObject(object);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scale = target / maxDim;
    object.scale.setScalar(scale);
    object.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
}

// ---- Raycast hit -> pain point ----------------------------------------------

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

/** Strip internal fields down to the compact payload the doctor receives. */
export function toDoctorPayload(points: PainPoint[]): DoctorPainPoint[] {
    return points.map(({ id, region, level, levelLabel, point }) => ({
        id,
        region,
        level,
        levelLabel,
        point,
    }));
}
