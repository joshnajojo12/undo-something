export type GamePhase = 'menu' | 'cutscene' | 'playing' | 'paused' | 'completing' | 'victory';

export type PieceId =
  | 'plinth-balustrade'
  | 'front-pishtaq-arch'
  | 'ne-minaret-cupola'
  | 'sw-chhatri-dome'
  | 'main-finial';

export interface RestorationSectionDef {
  id: PieceId;
  name: string;
  shortName: string;
  zoneName: string;
  architecturalNote: string;
  challengeLabel: string;
  challengeHint: string;
  windSway: number;
  /** Whether Q timeline rewind is enabled for this section */
  rewindEnabled: boolean;
  /** Timeline progress per second while holding Q */
  rewindSpeed: number;
  /** Chrono-Energy consumed per second while rewinding */
  energyDrainPerSec: number;
  /** Inclusive target restoration window on timeline [0..1] */
  targetMin: number;
  targetMax: number;
  targetOptimal: number;
  /** Backward timeline drift per second when paused mid-air */
  driftPerSec: number;
  /** Mid-flight temporal oscillation amplitude (meters) */
  oscillationAmp: number;
  /** Extra full rotations during fall/rewind for rotational timing challenges */
  spinTurns: number;
  /** Curated world-space camera position & look target framing debris-to-slot arc */
  focusCamPos: [number, number, number];
  focusLookAt: [number, number, number];
  /** Exact intact world position when attached to the Taj Mahal */
  slotPosition: [number, number, number];
  /** Exact intact Y rotation (radians) */
  targetYaw: number;
  /** Exact intact X tilt (radians) */
  targetTilt: number;
  /** Where the player stands/walks to inspect & align this slot */
  beaconPosition: [number, number, number];
  /** Where the piece lands after the destruction cutscene */
  debrisPosition: [number, number, number];
  /** Resting yaw of the fallen debris */
  debrisYaw: number;
  /** Camera offset relative to slotPosition during Alignment Mode */
  alignCamOffset: [number, number, number];
  /** Scale for preview / alignment bounds */
  alignmentRadius: number;
}

export interface RelicDef {
  id: string;
  name: string;
  position: [number, number, number];
}

export interface SectionResult {
  id: PieceId;
  restored: boolean;
  accuracy: number; // 0..100
  attempts: number;
}

export interface ScoreBreakdown {
  accuracyScore: number; // max 40
  timeScore: number; // max 30
  correctnessScore: number; // max 20
  bonusScore: number; // max 10
  totalScore: number; // 0..100
  totalPoints: number; // 0..1000
  avgAccuracy: number; // 0..100
  elapsedSeconds: number;
  mistakes: number;
  relicsCollected: number;
  precisionCount: number;
  maxStreak: number;
  rank: string;
}

export type RewindStatus = 'idle' | 'rewinding' | 'early_slip' | 'overshoot' | 'locked';

export interface RewindFocusState {
  sectionId: PieceId;
  progress: number; // 0 = fallen debris, 1 = intact monument slot
  isRewinding: boolean;
  liveAccuracy: number;
  status: RewindStatus;
  feedback: string | null;
}

export interface AlignmentState {
  slotId: PieceId;
  pieceId: PieceId;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  yawDeg: number;
  tiltDeg: number;
  liveAccuracy: number;
  feedback: string | null;
  undoPulsesUsed?: number;
}

export const RESTORATION_SECTIONS: RestorationSectionDef[] = [
  {
    id: 'plinth-balustrade',
    name: 'Marble Jali Balustrade',
    shortName: 'Jali Balustrade',
    zoneName: 'Plinth Front-Right Edge',
    architecturalNote: 'Carved Makrana marble lattice screen framing the grand staircase.',
    challengeLabel: 'Steady Rewind Anchor',
    challengeHint: 'Hold Q to lift the lattice screen back to the plinth; release inside the golden zone.',
    windSway: 0,
    rewindEnabled: true,
    rewindSpeed: 0.36,
    energyDrainPerSec: 14,
    targetMin: 0.84,
    targetMax: 0.99,
    targetOptimal: 0.93,
    driftPerSec: 0,
    oscillationAmp: 0,
    spinTurns: 0,
    focusCamPos: [4.5, 5.4, 7.2],
    focusLookAt: [0.5, 1.8, -6.5],
    slotPosition: [6.2, 2.4, -10.35],
    targetYaw: 0,
    targetTilt: 0,
    beaconPosition: [6.2, 2.4, -12.1],
    debrisPosition: [-6.4, 0.6, -2.5],
    debrisYaw: 0.72,
    alignCamOffset: [3.2, 2.6, 5.2],
    alignmentRadius: 2.2,
  },
  {
    id: 'front-pishtaq-arch',
    name: 'Central Pishtaq Crown',
    shortName: 'Pishtaq Crown',
    zoneName: 'Great Southern Iwan',
    architecturalNote: 'Calligraphic inlaid spandrel crest crowning the main entrance arch.',
    challengeLabel: 'Heavy Span Hoist',
    challengeHint: 'Heavy marble cornice — rewinds slower with higher energy draw.',
    windSway: 0,
    rewindEnabled: false,
    rewindSpeed: 0.27,
    energyDrainPerSec: 18,
    targetMin: 0.86,
    targetMax: 0.98,
    targetOptimal: 0.925,
    driftPerSec: 0.02,
    oscillationAmp: 0.14,
    spinTurns: 0,
    focusCamPos: [14.5, 10.5, 8.5],
    focusLookAt: [2.5, 8.2, -11.0],
    slotPosition: [0, 15.1, -17.25],
    targetYaw: 0,
    targetTilt: 0,
    beaconPosition: [0, 2.4, -14.2],
    debrisPosition: [7.2, 0.6, -1.2],
    debrisYaw: -0.95,
    alignCamOffset: [0, 0.8, 9.5],
    alignmentRadius: 2.8,
  },
  {
    id: 'ne-minaret-cupola',
    name: 'Southeast Minaret Cupola',
    shortName: 'Minaret Cupola',
    zoneName: 'Front-Right Minaret Crest',
    architecturalNote: 'Octagonal eight-pillared chhatri kiosk topping the 40-meter minaret.',
    challengeLabel: 'Octagonal Spin Lock',
    challengeHint: 'Watch the 360° kiosk rotation settle as it reaches the minaret shaft.',
    windSway: 0.08,
    rewindEnabled: false,
    rewindSpeed: 0.42,
    energyDrainPerSec: 16,
    targetMin: 0.88,
    targetMax: 0.975,
    targetOptimal: 0.93,
    driftPerSec: 0.03,
    oscillationAmp: 0.18,
    spinTurns: 1,
    focusCamPos: [28.0, 14.5, 9.0],
    focusLookAt: [17.5, 11.0, -9.5],
    slotPosition: [15.2, 21.4, -12.8],
    targetYaw: 0,
    targetTilt: 0,
    beaconPosition: [15.2, 2.4, -15.6],
    debrisPosition: [21.5, 0.6, -4.8],
    debrisYaw: 1.35,
    alignCamOffset: [5.5, 1.5, 6.8],
    alignmentRadius: 2.5,
  },
  {
    id: 'sw-chhatri-dome',
    name: 'Southwest Roof Chhatri',
    shortName: 'Roof Chhatri',
    zoneName: 'Mausoleum Roof Terrace',
    architecturalNote: 'Domed marble pavilion flanking the central onion dome on the upper terrace.',
    challengeLabel: 'Temporal Drift Current',
    challengeHint: 'Pausing mid-rewind lets time slip backward — commit smoothly to the anchor.',
    windSway: 0.14,
    rewindEnabled: false,
    rewindSpeed: 0.46,
    energyDrainPerSec: 17,
    targetMin: 0.89,
    targetMax: 0.97,
    targetOptimal: 0.935,
    driftPerSec: 0.09,
    oscillationAmp: 0.34,
    spinTurns: 0.5,
    focusCamPos: [-25.0, 13.0, 14.0],
    focusLookAt: [-11.5, 8.0, -10.0],
    slotPosition: [-6.2, 14.8, -21.8],
    targetYaw: 0,
    targetTilt: 0,
    beaconPosition: [-6.2, 14.8, -18.8],
    debrisPosition: [-18.0, 0.05, 5.2],
    debrisYaw: -1.65,
    alignCamOffset: [-4.5, 2.8, 6.5],
    alignmentRadius: 2.5,
  },
  {
    id: 'main-finial',
    name: 'Central Dome Kalash Finial',
    shortName: 'Dome Finial',
    zoneName: 'Main Onion Dome Apex',
    architecturalNote: 'Gilded bronze lotus & crescent kalash spire crowning the Taj Mahal.',
    challengeLabel: 'Apex Temporal Surge',
    challengeHint: 'Fast summit surge and narrowest target window — avoid overshooting the dome apex.',
    windSway: 0.18,
    rewindEnabled: false,
    rewindSpeed: 0.54,
    energyDrainPerSec: 20,
    targetMin: 0.905,
    targetMax: 0.965,
    targetOptimal: 0.935,
    driftPerSec: 0.06,
    oscillationAmp: 0.28,
    spinTurns: 1,
    focusCamPos: [25.5, 19.0, 22.0],
    focusLookAt: [6.0, 14.5, -10.0],
    slotPosition: [0, 27.1, -28],
    targetYaw: 0,
    targetTilt: 0,
    beaconPosition: [0, 14.8, -20.5],
    debrisPosition: [16.5, 0.05, 15.2],
    debrisYaw: 2.1,
    alignCamOffset: [4.8, 2.0, 8.2],
    alignmentRadius: 2.4,
  },
];

export const GARDEN_RELICS: RelicDef[] = [
  {
    id: 'relic-west-mosque',
    name: 'Red Sandstone Lotus Rosette',
    position: [-26.5, 0.6, -15.5],
  },
  {
    id: 'relic-central-tank',
    name: 'Hauz-i-Kawsar Marble Medallion',
    position: [4.2, 0.35, 9.5],
  },
  {
    id: 'relic-east-garden',
    name: 'Charbagh Pietra Dura Seal',
    position: [24.0, 0.05, 22.0],
  },
];
