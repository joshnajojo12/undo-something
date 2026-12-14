import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { RestorationSectionDef, RewindStatus } from './types';
import { ArchitecturalPieceMesh } from './ArchitecturalPieces';
import { evaluateSectionTimeline } from './timeline';
import { computeRewindAccuracy } from './Scoring';
import { soundEngine } from './audio';

export interface RewindLiveData {
  progress: number;
  isRewinding: boolean;
  energy: number;
  status: RewindStatus;
}

interface RewindStageProps {
  activeSection: RestorationSectionDef | null;
  liveRef: React.MutableRefObject<RewindLiveData>;
  onSyncHud: (progress: number, liveAccuracy: number, energy: number) => void;
  onOvershoot: () => void;
  onEnergyEmpty: () => void;
}

const _camPos = new THREE.Vector3();
const _lookAt = new THREE.Vector3();
const _piecePos = new THREE.Vector3();
const _pieceRot = new THREE.Euler();

/**
 * Renders the active world-space Time Reversal focus for a damaged Taj Mahal section:
 * - Smoothly frames both the fallen debris and its elevated monument socket
 * - Draws the deterministic temporal arc connecting debris -> slot
 * - Animates the damaged piece flying backward along its destruction curve while Q is held
 */
export const RewindStage: React.FC<RewindStageProps> = ({
  activeSection,
  liveRef,
  onSyncHud,
  onOvershoot,
  onEnergyEmpty,
}) => {
  const { camera } = useThree();
  const pieceGroupRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const haloMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const guideRingRef = useRef<THREE.Mesh>(null);
  const guideRingMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const hudSyncTimerRef = useRef(0);
  const tickAudioTimerRef = useRef(0);

  // Curved temporal ribbon connecting fallen debris -> monument socket
  const trailGeo = useMemo(() => {
    if (!activeSection) return null;
    const pts: THREE.Vector3[] = [];
    const tmpPos = new THREE.Vector3();
    const tmpRot = new THREE.Euler();
    const savedOsc = activeSection.oscillationAmp;
    // Sample clean deterministic curve without time-based jitter
    const cleanSec: RestorationSectionDef = { ...activeSection, oscillationAmp: 0 };
    for (let i = 0; i <= 24; i++) {
      const p = i / 24;
      evaluateSectionTimeline(cleanSec, p, 0, tmpPos, tmpRot);
      pts.push(tmpPos.clone());
    }
    void savedOsc;
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, 32, 0.08, 6, false);
  }, [activeSection]);

  useEffect(() => {
    return () => {
      trailGeo?.dispose();
    };
  }, [trailGeo]);

  useFrame(({ clock }, rawDelta) => {
    if (!activeSection) return;
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.getElapsedTime();
    const live = liveRef.current;

    // 1. Frame fracture corridor smoothly
    _camPos.set(...activeSection.focusCamPos);
    _lookAt.set(...activeSection.focusLookAt);
    camera.position.lerp(_camPos, Math.min(1, dt * 4.8));
    camera.lookAt(_lookAt);

    // 2. Advance or drift deterministic timeline
    if (live.isRewinding && live.energy > 0) {
      live.progress += activeSection.rewindSpeed * dt;
      live.energy = Math.max(0, live.energy - activeSection.energyDrainPerSec * dt);

      tickAudioTimerRef.current += dt;
      if (tickAudioTimerRef.current >= 0.14) {
        tickAudioTimerRef.current = 0;
        soundEngine.playRewindTick(live.progress);
      }

      if (live.progress > activeSection.targetMax + 0.045) {
        onOvershoot();
      } else if (live.energy <= 0) {
        onEnergyEmpty();
      }
    } else if (
      !live.isRewinding &&
      activeSection.driftPerSec > 0 &&
      live.progress > 0.02 &&
      live.progress < activeSection.targetMin
    ) {
      live.progress = Math.max(0, live.progress - activeSection.driftPerSec * dt);
    }

    // 3. Apply deterministic reverse-destruction transform to moving piece
    const scale = evaluateSectionTimeline(activeSection, live.progress, t, _piecePos, _pieceRot);
    if (pieceGroupRef.current) {
      pieceGroupRef.current.position.copy(_piecePos);
      pieceGroupRef.current.rotation.copy(_pieceRot);
      pieceGroupRef.current.scale.setScalar(scale);
    }

    const inWindow =
      live.progress >= activeSection.targetMin && live.progress <= activeSection.targetMax;
    const isOver = live.progress > activeSection.targetMax;
    const stateColor = isOver
      ? '#f43f5e'
      : inWindow
        ? '#fbbf24'
        : live.isRewinding
          ? '#38bdf8'
          : '#d9a24b';

    if (haloRef.current && haloMatRef.current) {
      haloRef.current.position.copy(_piecePos);
      haloRef.current.rotation.z = -t * (live.isRewinding ? 4.2 : 1.1);
      haloRef.current.rotation.x = Math.PI / 2 + Math.sin(t * 2) * 0.12;
      const pulse = inWindow ? 1.12 + Math.sin(t * 7) * 0.08 : 1.0;
      haloRef.current.scale.setScalar(pulse);
      haloMatRef.current.color.set(stateColor);
      haloMatRef.current.opacity = live.isRewinding || inWindow ? 0.88 : 0.45;
    }

    if (guideRingRef.current && guideRingMatRef.current) {
      guideRingRef.current.rotation.z = t * (inWindow ? 1.8 : 0.65);
      const pulse = inWindow ? 1.06 + Math.sin(t * 6) * 0.05 : 1 + Math.sin(t * 3) * 0.03;
      guideRingRef.current.scale.set(pulse, pulse, 1);
      guideRingMatRef.current.color.set(stateColor);
      guideRingMatRef.current.opacity = inWindow ? 0.92 : 0.58;
    }

    // 4. Throttled HUD progress/energy sync (~20Hz)
    hudSyncTimerRef.current += dt;
    if (hudSyncTimerRef.current >= 0.05) {
      hudSyncTimerRef.current = 0;
      const acc = computeRewindAccuracy(live.progress, activeSection);
      onSyncHud(live.progress, acc, live.energy);
    }
  });

  if (!activeSection) return null;

  return (
    <group>
      {/* Translucent Target Socket Blueprint */}
      <group
        position={activeSection.slotPosition}
        rotation={[activeSection.targetTilt, activeSection.targetYaw, 0]}
      >
        <ArchitecturalPieceMesh pieceId={activeSection.id} mode="ghost" />
      </group>

      {/* Target Anchor Calibration Ring */}
      <mesh
        ref={guideRingRef}
        position={[
          activeSection.slotPosition[0],
          activeSection.slotPosition[1] + 0.14,
          activeSection.slotPosition[2],
        ]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry
          args={[activeSection.alignmentRadius * 0.72, activeSection.alignmentRadius * 0.84, 36]}
        />
        <meshBasicMaterial
          ref={guideRingMatRef}
          color="#38bdf8"
          transparent
          opacity={0.62}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Deterministic Temporal Path Ribbon */}
      {trailGeo && (
        <mesh geometry={trailGeo}>
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.32} depthWrite={false} />
        </mesh>
      )}

      {/* Orbiting Temporal Halo around Rewinding Fragment */}
      <mesh ref={haloRef} position={activeSection.debrisPosition}>
        <torusGeometry args={[1.55, 0.065, 8, 32]} />
        <meshBasicMaterial
          ref={haloMatRef}
          color="#38bdf8"
          transparent
          opacity={0.6}
          depthWrite={false}
        />
      </mesh>

      {/* Moving Architectural Fragment */}
      <group ref={pieceGroupRef} position={activeSection.debrisPosition}>
        <ArchitecturalPieceMesh pieceId={activeSection.id} mode="solid" />
      </group>
    </group>
  );
};
