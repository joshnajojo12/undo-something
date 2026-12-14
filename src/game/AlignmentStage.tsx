import React, { useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { AlignmentState, RESTORATION_SECTIONS } from './types';
import { ArchitecturalPieceMesh } from './ArchitecturalPieces';

interface AlignmentStageProps {
  alignment: AlignmentState | null;
  undoPulseAt?: number;
}

const _camPos = new THREE.Vector3();
const _lookAt = new THREE.Vector3();

/**
 * Phase 3: Renders the live 3D Interactive Alignment workspace at the damaged slot.
 * Smoothly frames the camera onto the socket and renders the translucent blueprint socket,
 * a color-coded precision guide ring, golden Chrono-Undo temporal wave, and the movable 3D piece.
 */
export const AlignmentStage: React.FC<AlignmentStageProps> = ({ alignment, undoPulseAt = 0 }) => {
  const { camera } = useThree();
  const pieceGroupRef = useRef<THREE.Group>(null);
  const guideRingRef = useRef<THREE.Mesh>(null);
  const undoWaveRef = useRef<THREE.Mesh>(null);
  const undoWaveMatRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame(({ clock }, rawDelta) => {
    if (!alignment) return;
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.getElapsedTime();
    const sec = RESTORATION_SECTIONS.find((s) => s.id === alignment.slotId);
    if (!sec) return;

    const [sx, sy, sz] = sec.slotPosition;
    const [ox, oy, oz] = sec.alignCamOffset;

    _camPos.set(sx + ox, sy + oy, sz + oz);
    _lookAt.set(sx, sy + 1.2, sz);

    camera.position.lerp(_camPos, Math.min(1, dt * 6));
    camera.lookAt(_lookAt);

    // Subtle elevation wind sway for high-altitude challenges (does not alter player slider values)
    const sway = sec.windSway > 0 ? Math.sin(t * 2.1) * sec.windSway : 0;

    if (pieceGroupRef.current) {
      pieceGroupRef.current.position.set(
        sx + alignment.offsetX + sway,
        sy + alignment.offsetY,
        sz + alignment.offsetZ,
      );
      pieceGroupRef.current.rotation.set(
        THREE.MathUtils.degToRad(alignment.tiltDeg),
        THREE.MathUtils.degToRad(alignment.yawDeg),
        sway * 0.14,
      );
    }

    if (guideRingRef.current) {
      guideRingRef.current.rotation.z = t * 0.65;
      const pulse = 1 + Math.sin(t * 3.5) * 0.03;
      guideRingRef.current.scale.set(pulse, pulse, 1);
    }

    if (undoWaveRef.current && undoWaveMatRef.current) {
      const elapsed = performance.now() - undoPulseAt;
      if (undoPulseAt > 0 && elapsed < 750) {
        const p = elapsed / 750;
        undoWaveRef.current.visible = true;
        const s = 2.4 - p * 1.9;
        undoWaveRef.current.scale.set(s, s, s);
        undoWaveRef.current.rotation.z = -p * Math.PI * 2;
        undoWaveMatRef.current.opacity = Math.sin(p * Math.PI) * 0.85;
      } else {
        undoWaveRef.current.visible = false;
      }
    }
  });

  if (!alignment) return null;
  const sec = RESTORATION_SECTIONS.find((s) => s.id === alignment.slotId);
  if (!sec) return null;

  const ringColor =
    alignment.pieceId !== alignment.slotId
      ? '#f43f5e'
      : alignment.liveAccuracy >= 88
        ? '#10b981'
        : alignment.liveAccuracy >= 60
          ? '#fbbf24'
          : '#38bdf8';

  return (
    <group>
      {/* Translucent Target Socket Blueprint */}
      <group position={sec.slotPosition} rotation={[sec.targetTilt, sec.targetYaw, 0]}>
        <ArchitecturalPieceMesh pieceId={alignment.slotId} mode="ghost" />
      </group>

      {/* Live Precision Calibration Ring around Socket */}
      <mesh
        ref={guideRingRef}
        position={[sec.slotPosition[0], sec.slotPosition[1] + 0.12, sec.slotPosition[2]]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[sec.alignmentRadius * 0.72, sec.alignmentRadius * 0.8, 36]} />
        <meshBasicMaterial color={ringColor} transparent opacity={0.68} side={THREE.DoubleSide} />
      </mesh>

      {/* Temporal Chrono-Undo Wave Ring */}
      <mesh
        ref={undoWaveRef}
        position={[sec.slotPosition[0], sec.slotPosition[1] + 0.6, sec.slotPosition[2]]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <torusGeometry args={[1.6, 0.08, 8, 32]} />
        <meshBasicMaterial
          ref={undoWaveMatRef}
          color="#fbbf24"
          transparent
          opacity={0.8}
          depthWrite={false}
        />
      </mesh>

      {/* Movable & Rotatable Architectural Piece */}
      <group ref={pieceGroupRef} position={sec.slotPosition}>
        <ArchitecturalPieceMesh pieceId={alignment.pieceId} mode="solid" />
      </group>
    </group>
  );
};
