// 3D "Pain Locator" body model (web port of the Expo app's BodyModel3D.web.tsx).
// Tap the mesh to place a pain marker at the exact surface point; tap a marker
// to remove it. `readOnly` renders submitted points for the doctor viewer.
import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, useGLTF, useProgress } from '@react-three/drei';
import * as THREE from 'three';
// The GLB is a rigged/skinned model (1 skin, 105 bones). THREE's own
// Object3D.clone() does NOT rebind a SkinnedMesh to the cloned skeleton, so the
// copy collapses to a point and the render throws — which used to take the whole
// screen down with it. SkeletonUtils.clone does the rebinding.
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

import {
    buildPointFromHit,
    CLICK_MOVE_THRESHOLD,
    fitObject,
    markerColorForLevel,
    MODEL_TARGET_SIZE,
    MODEL_URL,
    type PainPoint,
} from './painShared';

interface BodyModel3DProps {
    /** Currently selected pain level (1..5) applied to the next tap. */
    level?: number;
    /** All placed pain points (owned by the parent screen). */
    points: PainPoint[];
    onAddPoint?: (point: PainPoint) => void;
    onRemovePoint?: (id: string) => void;
    /** Doctor viewer: show points, ignore taps. */
    readOnly?: boolean;
}

// The body mesh. A click (not a drag) raycasts to the exact surface point.
function Model({
    level,
    onPlace,
}: {
    level: number;
    onPlace?: (p: PainPoint) => void;
}) {
    const { scene } = useGLTF(MODEL_URL);
    const { object, bounds } = useMemo(() => {
        const clone = cloneSkinned(scene);
        // The GLB ships a ground plane ("Floor_Floor_0") that would otherwise
        // sit across the body and swallow taps.
        clone.traverse((o) => {
            if (/floor/i.test(o.name)) o.visible = false;
        });
        fitObject(clone, MODEL_TARGET_SIZE);
        clone.updateWorldMatrix(true, true);
        const box = new THREE.Box3().setFromObject(clone);
        return { object: clone, bounds: box };
    }, [scene]);

    const handleClick = (e: ThreeEvent<MouseEvent>) => {
        if (!onPlace) return;
        if (e.delta > CLICK_MOVE_THRESHOLD) return; // it was a rotate-drag
        e.stopPropagation();
        onPlace(buildPointFromHit({ point: e.point, face: e.face, object: e.object, bounds, level }));
    };

    return <primitive object={object} onClick={handleClick} />;
}

// A placed marker: a sphere + a ring lying flat on the surface (oriented to
// the stored world normal). Tapping it removes the point (unless readOnly).
function Marker({
    p,
    onRemove,
    onInteract,
}: {
    p: PainPoint;
    onRemove?: (id: string) => void;
    onInteract: () => void;
}) {
    const color = markerColorForLevel(p.level);
    const quaternion = useMemo(() => {
        if (!p.normal) return undefined;
        return new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 0, 1),
            new THREE.Vector3(p.normal.x, p.normal.y, p.normal.z).normalize(),
        );
    }, [p.normal]);

    const handleClick = (e: ThreeEvent<MouseEvent>) => {
        if (!onRemove) return;
        if (e.delta > CLICK_MOVE_THRESHOLD) return;
        e.stopPropagation();
        onRemove(p.id);
        onInteract();
    };

    return (
        <group position={[p.point.x, p.point.y, p.point.z]} quaternion={quaternion} onClick={handleClick}>
            <mesh>
                <sphereGeometry args={[0.05, 20, 20]} />
                <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.4} roughness={0.35} />
            </mesh>
            <mesh position={[0, 0, 0.001]}>
                <ringGeometry args={[0.06, 0.088, 28]} />
                <meshBasicMaterial color={color} transparent opacity={0.55} side={THREE.DoubleSide} />
            </mesh>
        </group>
    );
}

// A WebGL/model failure must degrade to a message, not blank the app — the
// Canvas mounts inside the patient console, so an uncaught throw here used to
// unmount every screen above it.
class CanvasBoundary extends React.Component<
    { children: React.ReactNode },
    { failed: boolean }
> {
    state = { failed: false };
    static getDerivedStateFromError() {
        return { failed: true };
    }
    componentDidCatch(error: unknown) {
        console.error('[PainLocator] 3D view failed to render:', error);
    }
    render() {
        if (this.state.failed) {
            return (
                <div
                    style={{
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        textAlign: 'center',
                        padding: 24,
                    }}
                >
                    <p style={{ margin: 0, fontFamily: "'League Spartan', sans-serif", fontWeight: 600, fontSize: 19, letterSpacing: '-.02em', color: '#1D1A28' }}>
                        3D view unavailable
                    </p>
                    <p style={{ margin: 0, fontSize: 13, color: '#7C7890', maxWidth: 280, lineHeight: 1.5 }}>
                        Your browser could not start WebGL. You can still describe the pain in the note below and send it.
                    </p>
                </div>
            );
        }
        return this.props.children;
    }
}

export const BodyModel3D: React.FC<BodyModel3DProps> = ({ level = 3, points, onAddPoint, onRemovePoint, readOnly = false }) => {
    const [spin, setSpin] = useState(true);
    const resumeRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    // The GLB is ~8.9 MB; without this the panel is just an empty box for
    // several seconds and reads as a broken page.
    const { active, progress } = useProgress();

    useEffect(
        () => () => {
            if (resumeRef.current) clearTimeout(resumeRef.current);
        },
        [],
    );

    // Briefly stop auto-rotate after a tap so the fresh marker is easy to see.
    const pauseSpin = () => {
        setSpin(false);
        if (resumeRef.current) clearTimeout(resumeRef.current);
        resumeRef.current = setTimeout(() => setSpin(true), 2600);
    };

    const handlePlace = (p: PainPoint) => {
        onAddPoint?.(p);
        pauseSpin();
    };

    return (
        <CanvasBoundary>
            <div style={{ position: 'relative', width: '100%', height: '100%' }}>
                <Canvas
                    style={{ width: '100%', height: '100%' }}
                    camera={{ position: [0, 0.1, 3.4], fov: 42 }}
                    gl={{ alpha: true, antialias: true }}
                    dpr={[1, 2]}
                    onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
                >
                    <ambientLight intensity={1.05} />
                    <hemisphereLight args={[0xffffff, 0xC9B8F5, 0.8]} />
                    <directionalLight position={[3, 5, 4]} intensity={1.1} />
                    <directionalLight position={[-4, 2, -4]} intensity={0.4} />
                    <Suspense fallback={null}>
                        <Model level={level} onPlace={readOnly ? undefined : handlePlace} />
                    </Suspense>
                    {points.map((p) => (
                        <Marker key={p.id} p={p} onRemove={readOnly ? undefined : onRemovePoint} onInteract={pauseSpin} />
                    ))}
                    <OrbitControls
                        makeDefault
                        enablePan={false}
                        enableZoom={false}
                        enableDamping
                        autoRotate={spin}
                        autoRotateSpeed={0.9}
                        minPolarAngle={Math.PI / 2 - 0.55}
                        maxPolarAngle={Math.PI / 2 + 0.35}
                    />
                </Canvas>

                {active && (
                    <div
                        style={{
                            position: 'absolute',
                            inset: 0,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 14,
                            pointerEvents: 'none',
                        }}
                    >
                        <span
                            style={{
                                width: 40,
                                height: 40,
                                borderRadius: '50%',
                                background: 'conic-gradient(from 210deg,#C9B8F5,#9FD4F0,#F7C0D5,#FCE1B6,#C9B8F5)',
                                boxShadow: 'inset 0 -4px 8px rgba(255,255,255,.85), inset 0 4px 8px rgba(120,110,180,.28)',
                                animation: 'orbSpin 2.2s linear infinite',
                            }}
                        />
                        <span style={{ fontSize: 12.5, color: '#7C7890' }}>
                            Loading body model… {Math.round(progress)}%
                        </span>
                    </div>
                )}
            </div>
        </CanvasBoundary>
    );
};

useGLTF.preload(MODEL_URL);
