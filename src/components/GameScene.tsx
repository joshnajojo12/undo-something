import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Clock,
  Compass,
  Flame,
  History,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  GARDEN_RELICS,
  GamePhase,
  PieceId,
  RESTORATION_SECTIONS,
  RewindFocusState,
  ScoreBreakdown,
  SectionResult,
} from '../game/types';
import { SceneRig } from '../game/SceneRig';
import { TajMahalWorld } from '../game/TajMahalWorld';
import { PlayerController } from '../game/PlayerController';
import { DestructionCutscene } from '../game/DestructionCutscene';
import { RewindLiveData, RewindStage } from '../game/RewindStage';
import { calculateFinalScore, computeRewindAccuracy } from '../game/Scoring';
import { soundEngine } from '../game/audio';

function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createInitialIntact(): Record<PieceId, boolean> {
  return {
    'plinth-balustrade': true,
    'front-pishtaq-arch': true,
    'ne-minaret-cupola': true,
    'sw-chhatri-dome': true,
    'main-finial': true,
  };
}

function createInitialDebris(): Record<PieceId, boolean> {
  return {
    'plinth-balustrade': false,
    'front-pishtaq-arch': false,
    'ne-minaret-cupola': false,
    'sw-chhatri-dome': false,
    'main-finial': false,
  };
}

function createInitialResults(): Record<PieceId, SectionResult> {
  return {
    'plinth-balustrade': { id: 'plinth-balustrade', restored: false, accuracy: 0, attempts: 0 },
    'front-pishtaq-arch': { id: 'front-pishtaq-arch', restored: false, accuracy: 0, attempts: 0 },
    'ne-minaret-cupola': { id: 'ne-minaret-cupola', restored: false, accuracy: 0, attempts: 0 },
    'sw-chhatri-dome': { id: 'sw-chhatri-dome', restored: false, accuracy: 0, attempts: 0 },
    'main-finial': { id: 'main-finial', restored: false, accuracy: 0, attempts: 0 },
  };
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const GameScene: React.FC = () => {
  const isSoftwareGl = useMemo(() => detectSoftwareGl(), []);

  const [phase, setPhase] = useState<GamePhase>('menu');
  const [resetSignal, setResetSignal] = useState(0);
  const [muted, setMuted] = useState(false);

  // World & Mission State
  const [intactSections, setIntactSections] = useState<Record<PieceId, boolean>>(createInitialIntact);
  const [visibleDebris, setVisibleDebris] = useState<Record<PieceId, boolean>>(createInitialDebris);
  const [sectionResults, setSectionResults] = useState<Record<PieceId, SectionResult>>(createInitialResults);
  const [collectedRelics, setCollectedRelics] = useState<Record<string, boolean>>({});
  const [nearbyTarget, setNearbyTarget] = useState<{ type: 'debris' | 'beacon'; id: PieceId } | null>(null);

  // Gameplay Telemetry & Chrono-Energy
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [chronoEnergy, setChronoEnergy] = useState(100);
  const [energyFlash, setEnergyFlash] = useState<{ delta: number; label: string; key: number } | null>(null);
  const [rewindingSections, setRewindingSections] = useState<Partial<Record<PieceId, number>>>({});
  const [compassHint, setCompassHint] = useState<{
    label: string;
    distance: number;
    dirRelDeg: number;
    kind: 'debris' | 'beacon';
  } | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'success' | 'error' } | null>(null);
  const [cutsceneCaption, setCutsceneCaption] = useState(
    'Agra, 1653 — The Taj Mahal stands serene and intact in the morning sun...',
  );

  // World-Space Time Reversal Focus State
  const [rewindFocus, setRewindFocus] = useState<RewindFocusState | null>(null);
  const rewindLiveRef = useRef<RewindLiveData>({
    progress: 0,
    isRewinding: false,
    energy: 100,
    status: 'idle',
  });

  const [finalScore, setFinalScore] = useState<ScoreBreakdown | null>(null);
  const [showObjectives, setShowObjectives] = useState(true);
  const [contextLost, setContextLost] = useState(false);

  const playerPosRef = useRef(new THREE.Vector3(0, 0.05, 31));
  const toastTimerRef = useRef<number | null>(null);
  const energyFlashTimerRef = useRef<number | null>(null);
  const rewindTimersRef = useRef<number[]>([]);

  const showToast = useCallback((text: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setToast({ text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const triggerEnergyFlash = useCallback((delta: number, label: string) => {
    setEnergyFlash({ delta, label, key: Date.now() });
    if (energyFlashTimerRef.current) window.clearTimeout(energyFlashTimerRef.current);
    energyFlashTimerRef.current = window.setTimeout(() => setEnergyFlash(null), 2100);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (energyFlashTimerRef.current) window.clearTimeout(energyFlashTimerRef.current);
      rewindTimersRef.current.forEach((id) => window.clearTimeout(id));
      rewindTimersRef.current = [];
    };
  }, []);

  // Live Gameplay Timer (only ticks during active 'playing' phase)
  useEffect(() => {
    if (phase !== 'playing') return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  // Anti-softlock slow trickle regeneration when Chrono-Energy drops below 20% and not actively rewinding
  useEffect(() => {
    if (phase !== 'playing') return;
    const id = window.setInterval(() => {
      const live = rewindLiveRef.current;
      if (!live.isRewinding && live.energy < 20) {
        live.energy = Math.min(20, live.energy + 0.4);
        setChronoEnergy(Math.round(live.energy));
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [phase]);

  // Completion Cinematic auto-transition to Victory screen
  useEffect(() => {
    if (phase !== 'completing') return;
    const id = window.setTimeout(() => {
      setPhase('victory');
    }, 4500);
    return () => window.clearTimeout(id);
  }, [phase]);

  // Global Pause shortcut ('P' or 'Escape')
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyP') {
        rewindLiveRef.current.isRewinding = false;
        if (phase === 'playing') setPhase('paused');
        else if (phase === 'paused') setPhase('playing');
      } else if (e.code === 'Escape') {
        rewindLiveRef.current.isRewinding = false;
        if (rewindFocus) {
          setRewindFocus(null);
        } else if (phase === 'playing') {
          setPhase('paused');
        } else if (phase === 'paused') {
          setPhase('playing');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, rewindFocus]);

  // Derived live metrics
  const restoredCount = useMemo(
    () => Object.values(sectionResults).filter((r) => r.restored).length,
    [sectionResults],
  );
  const relicsCount = useMemo(
    () => Object.values(collectedRelics).filter(Boolean).length,
    [collectedRelics],
  );
  const liveScorePreview = useMemo(() => {
    const preview = calculateFinalScore(sectionResults, elapsedSeconds, mistakes, relicsCount, maxStreak);
    return Math.round((restoredCount / 5) * preview.totalPoints + relicsCount * 25);
  }, [sectionResults, elapsedSeconds, mistakes, relicsCount, maxStreak, restoredCount]);

  // Start Mission -> plays Phase 2 Cutscene from intact Taj Mahal
  const handleStart = () => {
    rewindTimersRef.current.forEach((id) => window.clearTimeout(id));
    rewindTimersRef.current = [];
    setIntactSections(createInitialIntact());
    setVisibleDebris(createInitialDebris());
    setSectionResults(createInitialResults());
    setCollectedRelics({});
    setRewindFocus(null);
    rewindLiveRef.current = { progress: 0, isRewinding: false, energy: 100, status: 'idle' };
    setChronoEnergy(100);
    setEnergyFlash(null);
    setFinalScore(null);
    setElapsedSeconds(0);
    setMistakes(0);
    setStreak(0);
    setMaxStreak(0);
    setRewindingSections({});
    setCompassHint(null);
    setToast(null);
    setResetSignal((n) => n + 1);
    setPhase('cutscene');
  };

  const handleRestart = () => {
    handleStart();
  };

  const handleCutsceneComplete = useCallback(() => {
    setIntactSections({
      'plinth-balustrade': false,
      'front-pishtaq-arch': false,
      'ne-minaret-cupola': false,
      'sw-chhatri-dome': false,
      'main-finial': false,
    });
    setVisibleDebris({
      'plinth-balustrade': true,
      'front-pishtaq-arch': true,
      'ne-minaret-cupola': true,
      'sw-chhatri-dome': true,
      'main-finial': true,
    });
    setPhase('playing');
    showToast('Approach the fallen Marble Jali Balustrade or its beacon (E), then hold Q to rewind time!', 'info');
  }, [showToast]);

  const handleCutsceneBreak = useCallback((brokenIds: PieceId[]) => {
    setIntactSections((prev) => {
      const next = { ...prev };
      for (const id of brokenIds) next[id] = false;
      return next;
    });
  }, []);

  // Enter World-Space Temporal Focus on any damaged section (from its fallen debris OR its slot beacon)
  const openRewindFocus = useCallback(
    (sectionId: PieceId) => {
      if (phase !== 'playing' || rewindFocus) return;
      const sec = RESTORATION_SECTIONS.find((s) => s.id === sectionId);
      if (!sec || intactSections[sectionId]) return;

      if (!sec.rewindEnabled) {
        showToast(
          `${sec.shortName} will unlock after Stage 1 verification — test the Marble Jali Balustrade rewind first!`,
          'info',
        );
        soundEngine.playCompassPing();
        return;
      }

      rewindLiveRef.current = {
        progress: 0,
        isRewinding: false,
        energy: rewindLiveRef.current.energy,
        status: 'idle',
      };
      setRewindFocus({
        sectionId,
        progress: 0,
        isRewinding: false,
        liveAccuracy: 0,
        status: 'idle',
        feedback: null,
      });
      soundEngine.playPickup();
    },
    [phase, rewindFocus, intactSections, showToast],
  );

  // Triggered by pressing 'E' near any damaged debris piece or slot beacon
  const handleInteractKey = useCallback(() => {
    if (!nearbyTarget) return;
    openRewindFocus(nearbyTarget.id);
  }, [nearbyTarget, openRewindFocus]);

  // Collect Garden Relic (Bonus Objective + +25% Chrono-Energy)
  const handleCollectRelic = useCallback(
    (relicId: string) => {
      setCollectedRelics((prev) => {
        if (prev[relicId]) return prev;
        soundEngine.playRelic();
        const nextEnergy = Math.min(100, rewindLiveRef.current.energy + 25);
        const gained = Math.round(nextEnergy - rewindLiveRef.current.energy);
        rewindLiveRef.current.energy = nextEnergy;
        setChronoEnergy(Math.round(nextEnergy));
        if (gained > 0) triggerEnergyFlash(gained, 'Garden Relic');
        const def = GARDEN_RELICS.find((r) => r.id === relicId);
        showToast(`Relic Found: ${def?.name ?? 'Marble Rosette'} (+25% Chrono-Energy)`, 'success');
        return { ...prev, [relicId]: true };
      });
    },
    [showToast, triggerEnergyFlash],
  );

  // Complete a section restoration cleanly
  const finalizeSectionRestoration = useCallback(
    (sectionId: PieceId, accuracy: number, finalEnergy: number) => {
      const sec = RESTORATION_SECTIONS.find((s) => s.id === sectionId);
      if (!sec) return;

      soundEngine.playUndoRewind();
      soundEngine.playSuccess(accuracy);

      const nextStreak = streak + 1;
      const nextMaxStreak = Math.max(maxStreak, nextStreak);
      setStreak(nextStreak);
      setMaxStreak(nextMaxStreak);

      const reward = (accuracy >= 88 ? 28 : 18) + (nextStreak >= 3 ? 8 : 0);
      const nextEnergy = Math.min(100, finalEnergy + reward);
      rewindLiveRef.current = {
        progress: 1,
        isRewinding: false,
        energy: nextEnergy,
        status: 'locked',
      };
      setChronoEnergy(Math.round(nextEnergy));
      triggerEnergyFlash(reward, accuracy >= 88 ? 'Mastery Bonus' : 'Restored');

      // Brief celebratory lock ring at the monument slot
      setRewindingSections((prev) => ({ ...prev, [sectionId]: performance.now() }));
      const timerId = window.setTimeout(() => {
        setRewindingSections((prev) => {
          const copy = { ...prev };
          delete copy[sectionId];
          return copy;
        });
      }, 1000);
      rewindTimersRef.current.push(timerId);

      const updatedResults: Record<PieceId, SectionResult> = {
        ...sectionResults,
        [sectionId]: {
          id: sectionId,
          restored: true,
          accuracy,
          attempts: sectionResults[sectionId].attempts + 1,
        },
      };

      setSectionResults(updatedResults);
      setIntactSections((prev) => ({ ...prev, [sectionId]: true }));
      setVisibleDebris((prev) => ({ ...prev, [sectionId]: false }));
      setRewindFocus(null);

      showToast(
        `${sec.shortName} restored at ${accuracy}% precision! (+${reward}% Chrono-Energy)`,
        'success',
      );

      const allRestored = RESTORATION_SECTIONS.every((s) => updatedResults[s.id].restored);
      if (allRestored) {
        const score = calculateFinalScore(
          updatedResults,
          elapsedSeconds,
          mistakes,
          relicsCount,
          nextMaxStreak,
        );
        setFinalScore(score);
        setPhase('completing');
        soundEngine.playVictory();
      }
    },
    [streak, maxStreak, sectionResults, elapsedSeconds, mistakes, relicsCount, showToast, triggerEnergyFlash],
  );

  // Start holding Q (or dock button) to rewind active object
  const startRewindHold = useCallback(() => {
    if (!rewindFocus || phase !== 'playing') return;
    if (rewindLiveRef.current.energy <= 0.5) {
      soundEngine.playError();
      setRewindFocus((prev) =>
        prev
          ? {
              ...prev,
              isRewinding: false,
              feedback: 'Chrono-Energy depleted! Wait briefly for low-energy trickle or collect Garden Relics.',
            }
          : null,
      );
      return;
    }
    rewindLiveRef.current.isRewinding = true;
    rewindLiveRef.current.status = 'rewinding';
    setRewindFocus((prev) =>
      prev ? { ...prev, isRewinding: true, status: 'rewinding', feedback: null } : null,
    );
  }, [rewindFocus, phase]);

  // Release Q (or pointer) -> evaluate exact timeline position against restoration window
  const stopRewindHold = useCallback(() => {
    if (!rewindFocus || !rewindLiveRef.current.isRewinding) return;
    rewindLiveRef.current.isRewinding = false;

    const sec = RESTORATION_SECTIONS.find((s) => s.id === rewindFocus.sectionId);
    if (!sec) return;

    const p = rewindLiveRef.current.progress;
    const energyNow = rewindLiveRef.current.energy;
    setChronoEnergy(Math.round(energyNow));

    if (p >= sec.targetMin && p <= sec.targetMax) {
      const acc = computeRewindAccuracy(p, sec);
      finalizeSectionRestoration(sec.id, acc, energyNow);
      return;
    }

    if (p < sec.targetMin) {
      if (p >= 0.14) {
        const slipped = Math.max(0, p - 0.1);
        rewindLiveRef.current.progress = slipped;
        rewindLiveRef.current.status = 'early_slip';
        setMistakes((m) => m + 1);
        setStreak(0);
        setSectionResults((prev) => ({
          ...prev,
          [sec.id]: { ...prev[sec.id], attempts: prev[sec.id].attempts + 1 },
        }));
        soundEngine.playTimingRecoil();
        setRewindFocus({
          sectionId: sec.id,
          progress: slipped,
          isRewinding: false,
          liveAccuracy: computeRewindAccuracy(slipped, sec),
          status: 'early_slip',
          feedback: `Released too early (${Math.round(p * 100)}%). Hold Q until the playhead enters the golden anchor (${Math.round(sec.targetMin * 100)}%–${Math.round(sec.targetMax * 100)}%).`,
        });
      } else {
        rewindLiveRef.current.status = 'idle';
        setRewindFocus({
          sectionId: sec.id,
          progress: p,
          isRewinding: false,
          liveAccuracy: computeRewindAccuracy(p, sec),
          status: 'idle',
          feedback: 'Hold Q continuously to lift the fragment along its temporal path.',
        });
      }
      return;
    }

    // Released slightly above targetMax
    const recoilPos = 0.62;
    rewindLiveRef.current.progress = recoilPos;
    rewindLiveRef.current.status = 'overshoot';
    setMistakes((m) => m + 1);
    setStreak(0);
    setSectionResults((prev) => ({
      ...prev,
      [sec.id]: { ...prev[sec.id], attempts: prev[sec.id].attempts + 1 },
    }));
    soundEngine.playTimingRecoil();
    setRewindFocus({
      sectionId: sec.id,
      progress: recoilPos,
      isRewinding: false,
      liveAccuracy: computeRewindAccuracy(recoilPos, sec),
      status: 'overshoot',
      feedback: 'Overshot the anchor window! Temporal recoil pulled the piece back to 62%.',
    });
  }, [rewindFocus, finalizeSectionRestoration]);

  // Called directly from RewindStage if player keeps holding Q past the overshoot ceiling
  const handleRewindOvershoot = useCallback(() => {
    if (!rewindFocus) return;
    const sec = RESTORATION_SECTIONS.find((s) => s.id === rewindFocus.sectionId);
    if (!sec) return;
    const recoilPos = 0.62;
    rewindLiveRef.current.isRewinding = false;
    rewindLiveRef.current.progress = recoilPos;
    rewindLiveRef.current.status = 'overshoot';
    setChronoEnergy(Math.round(rewindLiveRef.current.energy));
    setMistakes((m) => m + 1);
    setStreak(0);
    setSectionResults((prev) => ({
      ...prev,
      [sec.id]: { ...prev[sec.id], attempts: prev[sec.id].attempts + 1 },
    }));
    soundEngine.playTimingRecoil();
    setRewindFocus({
      sectionId: sec.id,
      progress: recoilPos,
      isRewinding: false,
      liveAccuracy: computeRewindAccuracy(recoilPos, sec),
      status: 'overshoot',
      feedback: 'Anchor overloaded! Release Q inside the golden target zone before hitting the ceiling.',
    });
  }, [rewindFocus]);

  const handleRewindEnergyEmpty = useCallback(() => {
    rewindLiveRef.current.isRewinding = false;
    setChronoEnergy(0);
    if (!rewindFocus) return;
    const sec = RESTORATION_SECTIONS.find((s) => s.id === rewindFocus.sectionId);
    if (!sec) return;
    const p = rewindLiveRef.current.progress;
    if (p >= sec.targetMin && p <= sec.targetMax) {
      finalizeSectionRestoration(sec.id, computeRewindAccuracy(p, sec), 0);
      return;
    }
    soundEngine.playError();
    setRewindFocus((prev) =>
      prev
        ? {
            ...prev,
            progress: p,
            isRewinding: false,
            liveAccuracy: computeRewindAccuracy(p, sec),
            status: 'idle',
            feedback: 'Chrono-Energy exhausted mid-rewind! Wait a moment for emergency trickle or explore for Relics.',
          }
        : null,
    );
  }, [rewindFocus, finalizeSectionRestoration]);

  // Sync progress & energy smoothly from 3D RewindStage (~20Hz)
  const handleSyncHud = useCallback((progress: number, liveAccuracy: number, energy: number) => {
    setChronoEnergy(Math.round(energy));
    setRewindFocus((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        progress,
        liveAccuracy,
        isRewinding: rewindLiveRef.current.isRewinding,
      };
    });
  }, []);

  // Keyboard Q hold-and-release listeners during Temporal Focus
  useEffect(() => {
    if (!rewindFocus || phase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyQ' && !e.repeat) {
        e.preventDefault();
        startRewindHold();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyQ') {
        e.preventDefault();
        stopRewindHold();
      }
    };
    const onBlur = () => stopRewindHold();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [rewindFocus, phase, startRewindHold, stopRewindHold]);

  const activeRewindSection = useMemo(
    () => (rewindFocus ? RESTORATION_SECTIONS.find((s) => s.id === rewindFocus.sectionId) ?? null : null),
    [rewindFocus],
  );

  const nearbyLabel = useMemo(() => {
    if (!nearbyTarget) return null;
    const sec = RESTORATION_SECTIONS.find((s) => s.id === nearbyTarget.id);
    if (!sec) return null;
    if (!sec.rewindEnabled) {
      return `${sec.shortName} · Restore Jali Balustrade first`;
    }
    return `Press E or Click to Focus & Rewind: ${sec.shortName}`;
  }, [nearbyTarget]);

  const toggleMute = () => {
    const next = !muted;
    soundEngine.muted = next;
    setMuted(next);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#120f0c]">
      {/* ===================== 3D VIEWPORT ===================== */}
      {contextLost ? (
        <div className="w-full h-full flex items-center justify-center bg-[#1b1510] text-[#f5efe6] p-8 text-center">
          <div className="max-w-md space-y-3">
            <h2 className="font-display text-3xl font-bold">3D Context Paused</h2>
            <p className="text-sm text-[#cbbba6]">
              WebGL context was temporarily interrupted. Reload or click Restart to resume your Taj Mahal restoration.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#d9a24b] text-[#17120c] font-semibold rounded-lg"
            >
              Reload Viewport
            </button>
          </div>
        </div>
      ) : (
        <Canvas
          shadows={!isSoftwareGl}
          dpr={isSoftwareGl ? 1 : [1, 1.75]}
          camera={{ position: [22, 13, 38], fov: 52, near: 0.2, far: 260 }}
          onCreated={({ gl }) => {
            const canvas = gl.domElement;
            canvas.addEventListener('webglcontextlost', (e) => {
              e.preventDefault();
              setContextLost(true);
            });
            canvas.addEventListener('webglcontextrestored', () => {
              setContextLost(false);
            });
          }}
        >
          <SceneRig phase={phase} isSoftwareGl={isSoftwareGl} />

          <TajMahalWorld
            intactSections={intactSections}
            visibleDebris={visibleDebris}
            collectedRelics={collectedRelics}
            activeSlotId={rewindFocus?.sectionId ?? null}
            nearbyTarget={nearbyTarget}
            showMissionMarkers={phase === 'playing' || phase === 'paused'}
            isSoftwareGl={isSoftwareGl}
            rewindingSections={rewindingSections}
            onInteractDebris={(id) => {
              const sec = RESTORATION_SECTIONS.find((s) => s.id === id);
              if (!sec) return;
              const d = playerPosRef.current.distanceTo(
                new THREE.Vector3(...sec.debrisPosition),
              );
              if (d <= 5.5) openRewindFocus(id);
              else showToast(`Walk closer to the ${sec.shortName} fragment to focus time rewind.`, 'info');
            }}
            onInteractBeacon={(id) => {
              const sec = RESTORATION_SECTIONS.find((s) => s.id === id);
              if (!sec) return;
              const d = playerPosRef.current.distanceTo(
                new THREE.Vector3(...sec.beaconPosition),
              );
              if (d <= 5.5) openRewindFocus(id);
              else showToast(`Walk closer to the ${sec.shortName} anchor to focus time rewind.`, 'info');
            }}
          />

          <DestructionCutscene
            active={phase === 'cutscene'}
            onPhaseBreak={handleCutsceneBreak}
            onCaptionChange={setCutsceneCaption}
            onComplete={handleCutsceneComplete}
          />

          {(phase === 'playing' || phase === 'paused') && (
            <PlayerController
              active={phase === 'playing'}
              isAligning={!!rewindFocus}
              resetSignal={resetSignal}
              carriedPiece={null}
              intactSections={intactSections}
              visibleDebris={visibleDebris}
              collectedRelics={collectedRelics}
              onNearbyChange={setNearbyTarget}
              onCollectRelic={handleCollectRelic}
              onInteractKey={handleInteractKey}
              onCompassUpdate={setCompassHint}
              playerPosRef={playerPosRef}
            />
          )}

          {phase === 'playing' && (
            <RewindStage
              activeSection={activeRewindSection}
              liveRef={rewindLiveRef}
              onSyncHud={handleSyncHud}
              onOvershoot={handleRewindOvershoot}
              onEnergyEmpty={handleRewindEnergyEmpty}
            />
          )}
        </Canvas>
      )}

      {/* ===================== MENU OVERLAY ===================== */}
      {phase === 'menu' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-gradient-to-t from-[#120e0a]/90 via-[#120e0a]/55 to-[#120e0a]/30 p-6">
          <div className="max-w-xl w-full bg-[#1a140f]/94 border border-[#d9a24b]/35 rounded-2xl p-8 shadow-2xl space-y-6">
            <div className="space-y-2">
              <p className="text-xs tracking-wider text-[#d9a24b] font-medium">
                Agra, 1653 · Architectural Preservation Mission
              </p>
              <h1 className="font-display text-5xl font-bold text-[#fbf6ee] leading-tight">
                UNDO HISTORY
              </h1>
              <p className="text-base text-[#d5c6b3]">
                Taj Mahal Time-Reversal Mission
              </p>
            </div>

            <p className="text-sm text-[#c4b49f] leading-relaxed">
              An unexpected mishap is about to fracture five historic sections of the Taj Mahal. Explore the Charbagh gardens, focus on damaged ruins, and hold Q to rewind fallen fragments back up their timeline while managing your Chrono-Energy.
            </p>

            <div className="grid grid-cols-2 gap-3 text-xs text-[#dfd3c3] bg-[#120e0a]/85 border border-white/10 rounded-xl p-4">
              <div><span className="text-[#d9a24b] font-semibold">WASD / Arrows</span> — Move</div>
              <div><span className="text-[#d9a24b] font-semibold">Drag Mouse</span> — Camera Look</div>
              <div><span className="text-[#d9a24b] font-semibold">Shift / Space</span> — Sprint / Jump</div>
              <div><span className="text-[#d9a24b] font-semibold">E / Click</span> — Focus Damaged Object</div>
              <div><span className="text-[#38bdf8] font-semibold">Hold Q</span> — Rewind Destruction</div>
              <div><span className="text-[#d9a24b] font-semibold">P / Esc</span> — Pause</div>
            </div>

            <button
              onClick={handleStart}
              className="w-full py-3.5 px-6 bg-[#d9a24b] hover:bg-[#e6b35e] text-[#17110a] font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Mission</span>
            </button>
          </div>
        </div>
      )}

      {/* ===================== CUTSCENE OVERLAY ===================== */}
      {phase === 'cutscene' && (
        <div className="absolute inset-0 z-20 pointer-events-none flex flex-col justify-between">
          <div className="h-14 bg-[#0e0b08]/95 flex items-center justify-between px-6 pointer-events-auto border-b border-white/10">
            <span className="font-display text-xl font-semibold text-[#f5efe6]">
              UNDO HISTORY · Incident Sequence
            </span>
            <button
              onClick={handleCutsceneComplete}
              className="px-4 py-1.5 text-xs font-semibold bg-[#292119] hover:bg-[#3a2e23] text-[#f5efe6] border border-[#d9a24b]/40 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Skip Cutscene
            </button>
          </div>

          <div className="h-20 bg-[#0e0b08]/95 flex items-center justify-center px-6 border-t border-white/10">
            <p className="text-sm md:text-base text-[#f5efe6] font-medium text-center">
              {cutsceneCaption}
            </p>
          </div>
        </div>
      )}

      {/* ===================== ACTIVE GAMEPLAY HUD ===================== */}
      {(phase === 'playing' || phase === 'paused') && (
        <>
          {/* Top Bar HUD */}
          <div className="absolute top-4 left-4 right-4 z-10 flex items-start justify-between gap-4 pointer-events-none">
            {/* Top-Left Telemetry */}
            <div className="pointer-events-auto bg-[#16120e]/92 border border-[#d9a24b]/30 rounded-xl px-4 py-3 flex items-center gap-5 shadow-lg">
              <div>
                <div className="text-[11px] text-[#b8a790]">Time</div>
                <div className="font-mono-tabular text-lg font-semibold text-[#fbf6ee] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#d9a24b]" />
                  <span>{formatTime(elapsedSeconds)}</span>
                </div>
              </div>
              <div className="h-8 w-px bg-white/10" />
              <div>
                <div className="text-[11px] text-[#b8a790]">Score</div>
                <div className="font-mono-tabular text-lg font-semibold text-[#d9a24b]">
                  {liveScorePreview}
                </div>
              </div>
              <div className="h-8 w-px bg-white/10" />
              <div>
                <div className="text-[11px] text-[#b8a790]">Restoration</div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-tabular text-sm font-semibold text-[#fbf6ee]">
                    {restoredCount} / 5
                  </span>
                  <div className="w-20 h-2 bg-[#2b231b] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#d9a24b] transition-all duration-300"
                      style={{ width: `${(restoredCount / 5) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
              <div className="h-8 w-px bg-white/10" />
              <div>
                <div className="text-[11px] text-[#b8a790] flex items-center gap-1">
                  <span>Chrono-Energy</span>
                  {energyFlash && (
                    <span className="text-emerald-400 font-semibold">+{energyFlash.delta}%</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Zap
                    className={`w-3.5 h-3.5 ${
                      chronoEnergy <= 20
                        ? 'text-rose-400'
                        : chronoEnergy <= 45
                          ? 'text-[#fbbf24]'
                          : 'text-[#38bdf8]'
                    }`}
                  />
                  <span className="font-mono-tabular text-sm font-semibold text-[#fbf6ee] w-10">
                    {chronoEnergy}%
                  </span>
                  <div className="w-20 h-2 bg-[#2b231b] rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${
                        chronoEnergy <= 20
                          ? 'bg-rose-400'
                          : chronoEnergy <= 45
                            ? 'bg-[#fbbf24]'
                            : 'bg-[#38bdf8]'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, chronoEnergy))}%` }}
                    />
                  </div>
                </div>
              </div>
              <div className="h-8 w-px bg-white/10 hidden md:block" />
              <div className="hidden md:block">
                <div className="text-[11px] text-[#b8a790]">Garden Relics</div>
                <div className="font-mono-tabular text-sm font-semibold text-[#7dd3fc]">
                  {relicsCount} / 3
                </div>
              </div>
              <div className="h-8 w-px bg-white/10 hidden lg:block" />
              <div className="hidden lg:block">
                <div className="text-[11px] text-[#b8a790]">Streak</div>
                <div
                  className={`font-mono-tabular text-sm font-semibold flex items-center gap-1 ${
                    streak >= 3
                      ? 'text-emerald-400'
                      : streak > 0
                        ? 'text-[#d9a24b]'
                        : 'text-[#8c7d6b]'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>{streak}x</span>
                </div>
              </div>
            </div>

            {/* Explorer Waypoint Compass */}
            {compassHint && !rewindFocus && phase === 'playing' && (
              <div className="hidden md:flex items-center gap-2.5 bg-[#16120e]/92 border border-white/15 rounded-xl px-4 py-2.5 text-xs text-[#f5efe6] shadow-lg">
                <Navigation
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    compassHint.kind === 'debris' ? 'text-[#fbbf24]' : 'text-[#38bdf8]'
                  }`}
                  style={{ transform: `rotate(${compassHint.dirRelDeg}deg)` }}
                />
                <span>{compassHint.label}</span>
                <span aria-hidden="true" className="text-[#8c7d6b]">·</span>
                <span className="font-mono-tabular text-[#d9a24b]">{compassHint.distance}m</span>
              </div>
            )}

            {/* Top-Right Controls */}
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                onClick={toggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="p-2.5 bg-[#16120e]/92 hover:bg-[#241d17] border border-white/15 rounded-xl text-[#f5efe6] transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                onClick={() => {
                  rewindLiveRef.current.isRewinding = false;
                  setPhase(phase === 'paused' ? 'playing' : 'paused');
                }}
                className="px-3.5 py-2 bg-[#16120e]/92 hover:bg-[#241d17] border border-white/15 rounded-xl text-xs font-semibold text-[#f5efe6] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </button>
              <button
                onClick={handleRestart}
                className="px-3.5 py-2 bg-[#16120e]/92 hover:bg-[#241d17] border border-white/15 rounded-xl text-xs font-semibold text-[#f5efe6] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restart</span>
              </button>
            </div>
          </div>

          {/* Compact Top-Left Objective Checklist */}
          {!rewindFocus && (
            <div className="absolute top-24 left-4 z-10 w-64 pointer-events-auto">
              <button
                onClick={() => setShowObjectives((v) => !v)}
                className="w-full px-3.5 py-2 bg-[#16120e]/92 border border-white/15 rounded-t-xl flex items-center justify-between text-xs font-semibold text-[#e6d8c5] cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-[#d9a24b]" />
                  <span>Restoration Checklist</span>
                </span>
                <span className="text-[#b8a790]">{showObjectives ? 'Hide' : 'Show'}</span>
              </button>
              {showObjectives && (
                <div className="bg-[#16120e]/92 border-x border-b border-white/15 rounded-b-xl p-3 space-y-2 text-xs">
                  {RESTORATION_SECTIONS.map((sec) => {
                    const res = sectionResults[sec.id];
                    return (
                      <div key={sec.id} className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              res.restored
                                ? 'text-emerald-400'
                                : sec.rewindEnabled
                                  ? 'text-[#38bdf8]'
                                  : 'text-[#6c5e4e]'
                            }`}
                          />
                          <span
                            className={`truncate ${
                              res.restored ? 'line-through text-[#8c7d6b]' : 'text-[#f3eadc]'
                            }`}
                          >
                            {sec.shortName}
                          </span>
                        </div>
                        <span className="font-mono-tabular text-[11px] shrink-0 text-[#b8a790]">
                          {res.restored
                            ? `${res.accuracy}%`
                            : sec.rewindEnabled
                              ? 'Rewind Ready'
                              : 'Stage 2'}
                        </span>
                      </div>
                    );
                  })}
                  <div className="pt-2 border-t border-white/10 text-[11px] text-[#b8a790] space-y-1">
                    <div>Approach debris or beacon (E) · Hold Q to Rewind</div>
                    <div>Relics (+25% Energy): {relicsCount}/3 · ≥88% Mastery</div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Toast Feedback Banner */}
          {toast && (
            <div
              className={`absolute top-22 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-xl border text-xs font-medium shadow-lg ${
                toast.tone === 'success'
                  ? 'bg-[#12261c]/95 border-emerald-500/40 text-emerald-200'
                  : toast.tone === 'error'
                    ? 'bg-[#2a1514]/95 border-rose-500/40 text-rose-200'
                    : 'bg-[#1a140f]/95 border-[#d9a24b]/40 text-[#f5efe6]'
              }`}
            >
              {toast.text}
            </div>
          )}

          {/* Proximity Interaction Prompt */}
          {nearbyLabel && !rewindFocus && phase === 'playing' && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10">
              <button
                onClick={handleInteractKey}
                className="px-5 py-2.5 bg-[#16120e]/94 hover:bg-[#251e18] border border-[#38bdf8]/60 rounded-xl text-xs font-semibold text-[#fbf6ee] shadow-xl flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Target className="w-4 h-4 text-[#38bdf8]" />
                <span>{nearbyLabel}</span>
              </button>
            </div>
          )}

          {/* ===================== TEMPORAL REWIND DOCK ===================== */}
          {rewindFocus && activeRewindSection && phase === 'playing' && (() => {
            const p = rewindFocus.progress;
            const inWindow =
              p >= activeRewindSection.targetMin && p <= activeRewindSection.targetMax;
            const isOver = p > activeRewindSection.targetMax;
            const minPct = activeRewindSection.targetMin * 100;
            const widthPct = (activeRewindSection.targetMax - activeRewindSection.targetMin) * 100;
            const optPct = activeRewindSection.targetOptimal * 100;
            const headPct = Math.min(100, Math.max(0, p * 100));

            return (
              <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 w-[min(780px,94vw)] bg-[#16120e]/96 border border-[#38bdf8]/45 rounded-2xl p-4 shadow-2xl space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-0.5">
                    <div className="text-[11px] text-[#38bdf8] font-medium">
                      {activeRewindSection.zoneName} · {activeRewindSection.challengeLabel}
                    </div>
                    <div className="text-sm font-semibold text-[#fbf6ee]">
                      Rewinding: {activeRewindSection.name}
                    </div>
                    <div className="text-[11px] text-[#b8a790]">
                      {activeRewindSection.challengeHint}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-[11px] text-[#b8a790]">
                      {inWindow ? 'Anchor Window Active' : 'Timeline Position'}
                    </div>
                    <div
                      className={`font-mono-tabular text-xl font-bold ${
                        isOver
                          ? 'text-rose-400'
                          : inWindow
                            ? 'text-[#fbbf24]'
                            : 'text-[#38bdf8]'
                      }`}
                    >
                      {Math.round(p * 100)}%
                      <span className="text-xs font-medium text-[#b8a790] ml-2">
                        ({rewindFocus.liveAccuracy}% est.)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Timeline Scrub Bar with Golden Restoration Window & Optimal Tick */}
                <div className="space-y-1">
                  <div className="relative h-4 bg-[#261f18] border border-white/10 rounded-full overflow-hidden">
                    {/* Golden Target Sweet-Spot Window */}
                    <div
                      className="absolute top-0 bottom-0 bg-[#fbbf24]/28 border-x border-[#fbbf24]/80"
                      style={{ left: `${minPct}%`, width: `${widthPct}%` }}
                    />
                    {/* Optimal Center Line */}
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-[#fef08a]"
                      style={{ left: `${optPct}%` }}
                    />
                    {/* Rewind Progress Fill */}
                    <div
                      className={`h-full transition-colors duration-100 ${
                        isOver
                          ? 'bg-rose-400/75'
                          : inWindow
                            ? 'bg-emerald-400/75'
                            : 'bg-[#38bdf8]/65'
                      }`}
                      style={{ width: `${headPct}%` }}
                    />
                    {/* Playhead Needle */}
                    <div
                      className="absolute top-0 bottom-0 w-1 bg-[#fbf6ee] shadow-sm"
                      style={{ left: `calc(${headPct}% - 2px)` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-[#9e8e79] font-mono-tabular">
                    <span>0% Ground Debris</span>
                    <span className="text-[#fbbf24]">
                      Target Anchor: {Math.round(minPct)}%–{Math.round(activeRewindSection.targetMax * 100)}%
                    </span>
                    <span>100% Socket</span>
                  </div>
                </div>

                {rewindFocus.feedback && (
                  <div className="flex items-center gap-2 text-xs text-rose-200 bg-rose-950/70 border border-rose-500/35 rounded-lg px-3 py-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                    <span>{rewindFocus.feedback}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    onClick={() => {
                      rewindLiveRef.current.isRewinding = false;
                      setRewindFocus(null);
                    }}
                    className="px-3.5 py-2 bg-[#261f18] hover:bg-[#332a20] border border-white/15 rounded-lg text-xs font-medium text-[#e6d8c5] cursor-pointer whitespace-nowrap"
                  >
                    Exit Focus (Esc)
                  </button>

                  <div className="flex items-center gap-4 text-xs text-[#cbbba6]">
                    <span className="font-mono-tabular">
                      Drain: -{activeRewindSection.energyDrainPerSec}%/s
                    </span>
                    <span className="font-mono-tabular text-[#38bdf8]">
                      Energy: {chronoEnergy}%
                    </span>
                    <button
                      onPointerDown={startRewindHold}
                      onPointerUp={stopRewindHold}
                      onPointerLeave={() => {
                        if (rewindLiveRef.current.isRewinding) stopRewindHold();
                      }}
                      className={`px-5 py-2 font-semibold text-xs rounded-lg flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                        rewindFocus.isRewinding
                          ? inWindow
                            ? 'bg-emerald-400 text-[#0f1712]'
                            : 'bg-[#38bdf8] text-[#0c1821]'
                          : 'bg-[#d9a24b] hover:bg-[#e8b45f] text-[#17110a]'
                      }`}
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>
                        {rewindFocus.isRewinding
                          ? inWindow
                            ? 'Release Q Now to Restore!'
                            : 'Rewinding Time...'
                          : 'Hold Q to Rewind'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </>
      )}

      {/* ===================== PAUSE OVERLAY ===================== */}
      {phase === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#120e0a]/80 p-6">
          <div className="max-w-sm w-full bg-[#1a140f] border border-[#d9a24b]/35 rounded-2xl p-6 shadow-2xl space-y-5 text-center">
            <h2 className="font-display text-3xl font-bold text-[#fbf6ee]">Mission Paused</h2>
            <p className="text-xs text-[#c4b49f]">
              Timer is suspended. Resume when ready or restart from the beginning.
            </p>
            <div className="space-y-2.5">
              <button
                onClick={() => setPhase('playing')}
                className="w-full py-2.5 px-4 bg-[#d9a24b] hover:bg-[#e6b35e] text-[#17110a] font-semibold text-sm rounded-xl cursor-pointer"
              >
                Resume Mission
              </button>
              <button
                onClick={handleRestart}
                className="w-full py-2.5 px-4 bg-[#261f18] hover:bg-[#332a20] text-[#f5efe6] border border-white/15 font-medium text-sm rounded-xl cursor-pointer"
              >
                Restart Level
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== COMPLETION CINEMATIC OVERLAY ===================== */}
      {phase === 'completing' && (
        <div className="absolute inset-0 z-20 pointer-events-none flex flex-col justify-between">
          <div className="h-14 bg-[#0e0b08]/92 flex items-center justify-between px-6 pointer-events-auto border-b border-[#d9a24b]/30">
            <span className="font-display text-xl font-semibold text-[#fbf6ee]">
              UNDO HISTORY · Monument Restored
            </span>
            <button
              onClick={() => setPhase('victory')}
              className="px-4 py-1.5 text-xs font-semibold bg-[#d9a24b] hover:bg-[#e6b35e] text-[#17110a] rounded-lg transition-colors cursor-pointer"
            >
              View Results
            </button>
          </div>

          <div className="h-20 bg-[#0e0b08]/92 flex items-center justify-center px-6 border-t border-[#d9a24b]/30">
            <p className="text-sm md:text-base text-[#f5efe6] font-medium text-center">
              All five historic sections have been rewound into Makrana marble and gilded bronze. Inspecting monument preservation...
            </p>
          </div>
        </div>
      )}

      {/* ===================== VICTORY SCREEN (PHASE 4 & 5 REAL RESULTS) ===================== */}
      {phase === 'victory' && finalScore && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-gradient-to-t from-[#120e0a]/92 via-[#120e0a]/70 to-[#120e0a]/45 p-6">
          <div className="max-w-xl w-full bg-[#1a140f]/95 border border-[#d9a24b]/45 rounded-2xl p-8 shadow-2xl space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs tracking-wider text-[#d9a24b] font-semibold">
                  Monument Restored · {finalScore.rank}
                </p>
                <h2 className="font-display text-4xl font-bold text-[#fbf6ee] mt-1">
                  Taj Mahal Preserved
                </h2>
              </div>
              <div className="text-right">
                <div className="text-xs text-[#b8a790]">Final Score</div>
                <div className="font-mono-tabular text-3xl font-bold text-[#d9a24b]">
                  {finalScore.totalPoints}
                  <span className="text-sm text-[#b8a790] font-normal"> / 1000</span>
                </div>
              </div>
            </div>

            <div className="space-y-3 bg-[#120e0a]/85 border border-white/10 rounded-xl p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#e6d8c5]">
                  Restoration Accuracy (40% weight · Avg {finalScore.avgAccuracy}%)
                </span>
                <span className="font-mono-tabular font-semibold text-[#fbf6ee]">
                  {finalScore.accuracyScore} / 40
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#e6d8c5]">
                  Completion Time (30% weight · {formatTime(finalScore.elapsedSeconds)})
                </span>
                <span className="font-mono-tabular font-semibold text-[#fbf6ee]">
                  {finalScore.timeScore} / 30
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#e6d8c5]">
                  Correct Restoration (20% weight · {finalScore.mistakes} timing mistakes)
                </span>
                <span className="font-mono-tabular font-semibold text-[#fbf6ee]">
                  {finalScore.correctnessScore} / 20
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#e6d8c5]">
                  Bonus Objectives (10% weight · {finalScore.relicsCollected}/3 Relics ·{' '}
                  {finalScore.precisionCount}/5 Mastery · {finalScore.maxStreak}x Streak)
                </span>
                <span className="font-mono-tabular font-semibold text-[#7dd3fc]">
                  {finalScore.bonusScore} / 10
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {RESTORATION_SECTIONS.map((sec) => {
                const res = sectionResults[sec.id];
                return (
                  <div
                    key={sec.id}
                    className="flex items-center justify-between px-3 py-2 bg-[#120e0a]/60 border border-white/10 rounded-lg"
                  >
                    <span className="text-[#dfd3c3] truncate">{sec.shortName}</span>
                    <span className="font-mono-tabular font-semibold text-emerald-400">
                      {res.accuracy}%
                    </span>
                  </div>
                );
              })}
              <div className="flex items-center justify-between px-3 py-2 bg-[#120e0a]/60 border border-white/10 rounded-lg">
                <span className="text-[#dfd3c3] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#d9a24b]" />
                  <span>Overall Rating</span>
                </span>
                <span className="font-mono-tabular font-semibold text-[#d9a24b] flex items-center gap-1">
                  <Award className="w-3.5 h-3.5" />
                  <span>{finalScore.totalScore}%</span>
                </span>
              </div>
            </div>

            <button
              onClick={handleRestart}
              className="w-full py-3.5 px-6 bg-[#d9a24b] hover:bg-[#e6b35e] text-[#17110a] font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
