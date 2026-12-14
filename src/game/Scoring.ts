import { AlignmentState, RESTORATION_SECTIONS, RestorationSectionDef, ScoreBreakdown, SectionResult } from './types';

/**
 * Computes real 0..100 rewind accuracy for a timeline progress stop [0..1+].
 * Inside [targetMin, targetMax] yields 65..100% peaking at targetOptimal; outside falls off steeply.
 */
export function computeRewindAccuracy(progress: number, sec: RestorationSectionDef): number {
  if (progress >= sec.targetMin && progress <= sec.targetMax) {
    const halfSpan = Math.max(
      Math.abs(sec.targetOptimal - sec.targetMin),
      Math.abs(sec.targetMax - sec.targetOptimal),
      0.01,
    );
    const dist = Math.abs(progress - sec.targetOptimal);
    const norm = Math.min(1, dist / halfSpan);
    return Math.round(100 - norm * 32);
  }
  if (progress < sec.targetMin) {
    const ratio = Math.max(0, progress / Math.max(0.01, sec.targetMin));
    return Math.round(ratio * 62);
  }
  const over = Math.min(1, (progress - sec.targetMax) / 0.1);
  return Math.round((1 - over) * 58);
}

/**
 * Computes real 0..100 alignment accuracy based on positional and angular error.
 */
export function computeAlignmentAccuracy(alignment: AlignmentState): number {
  const sec = RESTORATION_SECTIONS.find((s) => s.id === alignment.slotId);
  if (!sec) return 0;

  const distErr = Math.sqrt(
    alignment.offsetX * alignment.offsetX +
      alignment.offsetY * alignment.offsetY +
      alignment.offsetZ * alignment.offsetZ,
  );

  const targetYawDeg = (sec.targetYaw * 180) / Math.PI;
  let yawDiff = ((alignment.yawDeg - targetYawDeg + 540) % 360) - 180;
  yawDiff = Math.abs(yawDiff);

  const tiltDiff = Math.abs(alignment.tiltDeg);

  const posScore = Math.max(0, 1 - distErr / sec.alignmentRadius);
  const yawScore = Math.max(0, 1 - yawDiff / 45);
  const tiltScore = Math.max(0, 1 - tiltDiff / 22);

  const weighted = posScore * 0.5 + yawScore * 0.35 + tiltScore * 0.15;
  return Math.round(Math.max(0, Math.min(100, weighted * 100)));
}

/**
 * Phase 4 Weighted Scoring Formula:
 * - Restoration Accuracy: 40%
 * - Completion Time:      30%
 * - Correct Restoration:  20%
 * - Bonus Objectives:     10% (Garden Relics + Precision/Streak Mastery)
 */
export function calculateFinalScore(
  results: Record<string, SectionResult>,
  elapsedSeconds: number,
  mistakes: number,
  relicsCollected: number,
  maxStreak = 0,
): ScoreBreakdown {
  const entries = Object.values(results);
  const restoredEntries = entries.filter((r) => r.restored);
  const avgAccuracy =
    restoredEntries.length > 0
      ? restoredEntries.reduce((sum, r) => sum + r.accuracy, 0) / restoredEntries.length
      : 0;

  // 1. Restoration Accuracy (40% max -> 40 pts)
  const accuracyScore = Number(((avgAccuracy / 100) * 40).toFixed(1));

  // 2. Completion Time (30% max -> 30 pts). Par time = 150s -> full 30 pts; scales down cleanly to 8 pts min.
  const overtime = Math.max(0, elapsedSeconds - 150);
  const timeRatio = Math.max(0.25, Math.min(1, 1 - overtime / 300));
  const timeScore = Number((timeRatio * 30).toFixed(1));

  // 3. Correct Restoration (20% max -> 20 pts). Deduct 2.5 pts per wrong-piece/misalignment mistake.
  const correctnessScore = Number(Math.max(0, 20 - mistakes * 2.5).toFixed(1));

  // 4. Bonus Objectives (10% max -> 10 pts)
  //    - 4 pts: Collect all 3 Mughal Marble Rosettes in the gardens
  //    - 4 pts: Achieve >= 88% precision on at least 3 sections
  //    - 2 pts: Consecutive high-accuracy combo streak (>= 3 in a row)
  const precisionCount = restoredEntries.filter((r) => r.accuracy >= 88).length;
  const relicBonus = (Math.min(3, relicsCollected) / 3) * 4;
  const precisionBonus = precisionCount >= 3 ? 4 : (precisionCount / 3) * 3;
  const streakBonus = maxStreak >= 3 ? 2 : (Math.min(3, maxStreak) / 3) * 1.5;
  const bonusScore = Number(Math.min(10, relicBonus + precisionBonus + streakBonus).toFixed(1));

  const totalScore = Math.min(
    100,
    Math.round(accuracyScore + timeScore + correctnessScore + bonusScore),
  );
  const totalPoints = Math.round((accuracyScore + timeScore + correctnessScore + bonusScore) * 10);

  let rank = 'Apprentice Mason';
  if (totalScore >= 92) rank = 'Master Mughal Architect';
  else if (totalScore >= 82) rank = 'Chief Heritage Conservator';
  else if (totalScore >= 70) rank = 'Senior Stone Restorer';

  return {
    accuracyScore,
    timeScore,
    correctnessScore,
    bonusScore,
    totalScore,
    totalPoints,
    avgAccuracy: Math.round(avgAccuracy),
    elapsedSeconds: Math.round(elapsedSeconds),
    mistakes,
    relicsCollected,
    precisionCount,
    maxStreak,
    rank,
  };
}
