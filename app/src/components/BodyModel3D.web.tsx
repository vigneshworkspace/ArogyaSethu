// Web (DOM / react-dom WebGLRenderer) variant of the 3D Pain Area body model.
// This file is what Metro picks on `platform === 'web'` (the preview target),
// so it deliberately imports the default @react-three/fiber + @react-three/drei
// (DOM) entry points rather than the /native (expo-gl) ones. The native variant
// lives in BodyModel3D.tsx. Shared raycast/region/colour logic lives in
// BodyModel3D.shared.ts.
import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Canvas, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import * as THREE from 'three';

import {
  buildPointFromHit,
  CAMERA_POSITION,
  CAMERA_TARGET,
  CLICK_MOVE_THRESHOLD,
  MARKER_RADIUS,
  MARKER_RING_INNER,
  MARKER_RING_OUTER,
  markerColorForLevel,
  prepareModel,
  resolveModelUri,
  type BodyModel3DProps,
  type PainPoint,
} from './BodyModel3D.shared';

// The body mesh. A click (not a drag) raycasts to the exact surface point and
// hands it up via onPlace with the model's bounding box for region labelling.
// The fit transform lives on the wrapper <group>, never on the loaded scene —
// see prepareModel() for why a skinned model must not be cloned or scaled.
function Model({
  url,
  level,
  onPlace,
}: {
  url: string;
  level: number;
  onPlace: (p: PainPoint) => void;
}) {
  const { scene } = useGLTF(url);
  const { scale, position, bounds } = useMemo(() => prepareModel(scene), [scene]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > CLICK_MOVE_THRESHOLD) return; // it was a rotate-drag
    e.stopPropagation();
    onPlace(
      buildPointFromHit({ point: e.point, face: e.face, object: e.object, bounds, level }),
    );
  };

  return (
    <group scale={scale} position={position}>
      <primitive object={scene} onClick={handleClick} />
    </group>
  );
}

// A single placed marker: a sphere + a ring lying flat on the surface (oriented
// to the stored world normal). Tapping it removes the point.
function Marker({
  p,
  onRemove,
  onInteract,
}: {
  p: PainPoint;
  onRemove: (id: string) => void;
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
    if (e.delta > CLICK_MOVE_THRESHOLD) return;
    e.stopPropagation();
    onRemove(p.id);
    onInteract();
  };

  return (
    <group
      position={[p.point.x, p.point.y, p.point.z]}
      quaternion={quaternion}
      onClick={handleClick}
    >
      <mesh>
        <sphereGeometry args={[MARKER_RADIUS, 20, 20]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.4} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0, 0.001]}>
        <ringGeometry args={[MARKER_RING_INNER, MARKER_RING_OUTER, 28]} />
        <meshBasicMaterial color={color} transparent opacity={0.55} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

export default function BodyModel3D({ level, points, onAddPoint, onRemovePoint }: BodyModel3DProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [spin, setSpin] = useState(true);
  const resumeRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let alive = true;
    resolveModelUri()
      .then((u) => {
        if (alive) setUrl(u);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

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
    onAddPoint(p);
    pauseSpin();
  };

  if (!url) {
    return (
      <View style={styles.fill}>
        <ActivityIndicator color="rgba(255,255,255,0.85)" />
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      <Canvas
        style={CANVAS_STYLE}
        camera={{ position: CAMERA_POSITION, fov: 42 }}
        gl={{ alpha: true, antialias: true }}
        dpr={[1, 2]}
        onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      >
        <ambientLight intensity={0.9} />
        <hemisphereLight args={[0xffffff, 0x244a8f, 0.75]} />
        <directionalLight position={[3, 5, 4]} intensity={1.15} />
        <directionalLight position={[-4, 2, -4]} intensity={0.45} />
        <Suspense fallback={null}>
          <Model url={url} level={level} onPlace={handlePlace} />
        </Suspense>
        {points.map((p) => (
          <Marker key={p.id} p={p} onRemove={onRemovePoint} onInteract={pauseSpin} />
        ))}
        <OrbitControls
          makeDefault
          target={CAMERA_TARGET}
          enablePan={false}
          enableZoom={false}
          enableDamping
          autoRotate={spin}
          autoRotateSpeed={0.9}
          minPolarAngle={Math.PI / 2 - 0.55}
          maxPolarAngle={Math.PI / 2 + 0.35}
        />
      </Canvas>
    </View>
  );
}

// Plain CSS object — the web <Canvas> expects React.CSSProperties, not an RN style.
const CANVAS_STYLE = { width: '100%', height: '100%' } as const;

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
