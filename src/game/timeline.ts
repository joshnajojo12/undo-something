import * as THREE from 'three';
import { RestorationSectionDef } from './types';

/**
 * Deterministic timeline evaluator for a damaged architectural section.
 * Maps normalized timeline progress `0` (fallen ground debris) -> `1` (intact monument socket),
 * mirroring the exact parabolic fall trajectory from DestructionCutscene in reverse.
 * Values > 1 represent slight overshoot past the anchor before temporal recoil.
 * Returns uniform scale factor without allocating vectors.
 */
export function evaluateSectionTimeline(
  sec: RestorationSectionDef,
  progress: number,
  elapsedSec: number,
  outPos: THREE.Vector3,
  outRot: THREE.Euler,
): number {
  const clamped = Math.max(0, Math.min(1, progress));
  const overshoot = Math.max(0, progress - 1);
  // fallProgress: 1 = landed on ground debris, 0 = locked in monument slot
  const fall = 1 - clamped;

  const arcY = Math.sin(fall * Math.PI) * 2.5;
  const px =
    THREE.MathUtils.lerp(sec.slotPosition[0], sec.debrisPosition[0], fall) +
    overshoot * 0.45;
  const pz =
    THREE.MathUtils.lerp(sec.slotPosition[2], sec.debrisPosition[2], fall) -
    overshoot * 0.55;
  const py =
    THREE.MathUtils.lerp(sec.slotPosition[1], sec.debrisPosition[1], fall * fall) +
    arcY * (1 - fall * 0.5) +
    overshoot * 1.1;

  // Temporal turbulence / wind drift mid-flight (dies smoothly to 0 as piece seats)
  const midEnvelope = Math.sin(clamped * Math.PI);
  const driftX = sec.oscillationAmp > 0 ? Math.sin(elapsedSec * 3.1) * sec.oscillationAmp * midEnvelope : 0;
  const driftZ = sec.oscillationAmp > 0 ? Math.cos(elapsedSec * 2.5) * sec.oscillationAmp * 0.65 * midEnvelope : 0;

  outPos.set(px + driftX, py, pz + driftZ);

  const extraSpin = sec.spinTurns * Math.PI * 2 * fall;
  outRot.set(
    THREE.MathUtils.lerp(sec.targetTilt, 0.18, fall) + overshoot * 0.22,
    THREE.MathUtils.lerp(sec.targetYaw, sec.debrisYaw, fall) + extraSpin + overshoot * 0.35,
    THREE.MathUtils.lerp(0, 0.14, fall) - overshoot * 0.18,
  );

  return THREE.MathUtils.lerp(1.0, 0.72, fall) + overshoot * 0.06;
}
