import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { GARDEN_RELICS, PieceId, RESTORATION_SECTIONS } from './types';
import { getGroundHeight, resolveCameraObstruction, resolveWorldCollision } from './worldPhysics';
import { soundEngine } from './audio';
import { ArchitecturalPieceMesh } from './ArchitecturalPieces';

interface PlayerControllerProps {
  active: boolean;
  isAligning: boolean;
  resetSignal: number;
  carriedPiece: PieceId | null;
  intactSections: Record<PieceId, boolean>;
  visibleDebris: Record<PieceId, boolean>;
  collectedRelics: Record<string, boolean>;
  onNearbyChange: (target: { type: 'debris' | 'beacon'; id: PieceId } | null) => void;
  onCollectRelic: (relicId: string) => void;
  onInteractKey: () => void;
  onCompassUpdate?: (hint: { label: string; distance: number; dirRelDeg: number; kind: 'debris' | 'beacon' } | null) => void;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
}

const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();

export const PlayerController: React.FC<PlayerControllerProps> = ({
  active,
  isAligning,
  resetSignal,
  carriedPiece,
  intactSections,
  visibleDebris,
  collectedRelics,
  onNearbyChange,
  onCollectRelic,
  onInteractKey,
  onCompassUpdate,
  playerPosRef,
}) => {
  const { camera, gl } = useThree();

  const playerGroupRef = useRef<THREE.Group>(null);
  const hipGroupRef = useRef<THREE.Group>(null);
  const upperBodyRef = useRef<THREE.Group>(null);
  const leftThighRef = useRef<THREE.Group>(null);
  const leftShinRef = useRef<THREE.Group>(null);
  const rightThighRef = useRef<THREE.Group>(null);
  const rightShinRef = useRef<THREE.Group>(null);
  const leftShoulderRef = useRef<THREE.Group>(null);
  const leftForearmRef = useRef<THREE.Group>(null);
  const rightShoulderRef = useRef<THREE.Group>(null);
  const rightForearmRef = useRef<THREE.Group>(null);

  const keysRef = useRef<Record<string, boolean>>({});
  const stateRef = useRef({
    pos: new THREE.Vector3(0, 0.05, 31),
    velX: 0,
    velZ: 0,
    velY: 0,
    yaw: Math.PI,
    grounded: true,
    camYaw: 0,
    camPitch: 0.3,
    camDist: 7.4,
    walkCycle: 0,
    idleTime: 0,
    stepTimer: 0,
    speedBlend: 0,
    landSquash: 0,
    compassTimer: 0,
    isDragging: false,
    lastMouseX: 0,
    lastMouseY: 0,
  });

  const lastNearbyRef = useRef<string | null>(null);
  const onInteractRef = useRef(onInteractKey);
  onInteractRef.current = onInteractKey;
  const onCompassRef = useRef(onCompassUpdate);
  onCompassRef.current = onCompassUpdate;

  useEffect(() => {
    const s = stateRef.current;
    s.pos.set(0, 0.05, 31);
    s.velX = 0;
    s.velZ = 0;
    s.velY = 0;
    s.yaw = Math.PI;
    s.grounded = true;
    s.camYaw = 0;
    s.camPitch = 0.3;
    s.camDist = 7.4;
    s.speedBlend = 0;
    s.landSquash = 0;
    playerPosRef.current.copy(s.pos);
    if (playerGroupRef.current) {
      playerGroupRef.current.position.copy(s.pos);
      playerGroupRef.current.rotation.y = s.yaw;
    }
  }, [resetSignal, playerPosRef]);

  useEffect(() => {
    if (!active || isAligning) {
      keysRef.current = {};
      stateRef.current.isDragging = false;
    }
  }, [active, isAligning]);

  useEffect(() => {
    const onBlur = () => {
      keysRef.current = {};
      stateRef.current.isDragging = false;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (e.code === 'KeyE' && active && !isAligning) {
        onInteractRef.current();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };

    const dom = gl.domElement;
    const onPointerDown = (e: PointerEvent) => {
      if (!active || isAligning) return;
      stateRef.current.isDragging = true;
      stateRef.current.lastMouseX = e.clientX;
      stateRef.current.lastMouseY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!active || isAligning) return;
      if (document.pointerLockElement === dom) {
        stateRef.current.camYaw -= e.movementX * 0.0045;
        stateRef.current.camPitch = THREE.MathUtils.clamp(
          stateRef.current.camPitch + e.movementY * 0.0038,
          0.08,
          1.1,
        );
      } else if (stateRef.current.isDragging) {
        const dx = e.clientX - stateRef.current.lastMouseX;
        const dy = e.clientY - stateRef.current.lastMouseY;
        stateRef.current.lastMouseX = e.clientX;
        stateRef.current.lastMouseY = e.clientY;
        stateRef.current.camYaw -= dx * 0.006;
        stateRef.current.camPitch = THREE.MathUtils.clamp(
          stateRef.current.camPitch + dy * 0.005,
          0.08,
          1.1,
        );
      }
    };
    const onPointerUp = () => {
      stateRef.current.isDragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      if (!active || isAligning) return;
      stateRef.current.camDist = THREE.MathUtils.clamp(
        stateRef.current.camDist + e.deltaY * 0.005,
        4.2,
        14.0,
      );
    };

    window.addEventListener('blur', onBlur);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: true });

    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
    };
  }, [active, isAligning, gl]);

  // Sculpted anatomically tapered torso & sash geometries
  const torsoGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.18, 0.02),
      new THREE.Vector2(0.16, 0.18), // waist
      new THREE.Vector2(0.22, 0.44), // chest
      new THREE.Vector2(0.21, 0.54), // shoulders
      new THREE.Vector2(0.08, 0.58), // neck base
      new THREE.Vector2(0.0, 0.58),
    ];
    const g = new THREE.LatheGeometry(pts, 16);
    g.scale(1.12, 1.0, 0.72);
    return g;
  }, []);

  const charMats = useMemo(
    () => ({
      tunic: new THREE.MeshStandardMaterial({ color: '#24476e', roughness: 0.72 }),
      vest: new THREE.MeshStandardMaterial({ color: '#7d5030', roughness: 0.78 }),
      scarf: new THREE.MeshStandardMaterial({ color: '#b85334', roughness: 0.75 }),
      pants: new THREE.MeshStandardMaterial({ color: '#d8cbb8', roughness: 0.8 }),
      boots: new THREE.MeshStandardMaterial({ color: '#332014', roughness: 0.65 }),
      skin: new THREE.MeshStandardMaterial({ color: '#d2956e', roughness: 0.52 }),
      hair: new THREE.MeshStandardMaterial({ color: '#261c16', roughness: 0.82 }),
      hat: new THREE.MeshStandardMaterial({ color: '#b79768', roughness: 0.72 }),
      brass: new THREE.MeshStandardMaterial({ color: '#dfb24a', roughness: 0.25, metalness: 0.85 }),
    }),
    [],
  );

  useFrame((_, rawDelta) => {
    if (!active || isAligning) return;
    const dt = Math.min(rawDelta, 0.05);
    const s = stateRef.current;
    const keys = keysRef.current;
    s.idleTime += dt;

    const moveF = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
    const moveR = (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) - (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0);
    const running = !!(keys['ShiftLeft'] || keys['ShiftRight']);

    _camForward.set(-Math.sin(s.camYaw), 0, -Math.cos(s.camYaw)).normalize();
    _camRight.set(Math.cos(s.camYaw), 0, -Math.sin(s.camYaw)).normalize();

    _moveDir.set(0, 0, 0);
    _moveDir.addScaledVector(_camForward, moveF);
    _moveDir.addScaledVector(_camRight, moveR);

    const moving = _moveDir.lengthSq() > 0.001;
    const targetSpeedBlend = moving ? (running ? 1.0 : 0.55) : 0;
    s.speedBlend = THREE.MathUtils.damp(s.speedBlend, targetSpeedBlend, 10, dt);

    const speed = running ? 10.4 : 5.8;
    let targetVx = 0;
    let targetVz = 0;

    if (moving) {
      _moveDir.normalize();
      targetVx = _moveDir.x * speed;
      targetVz = _moveDir.z * speed;

      const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
      let diff = targetYaw - s.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      s.yaw += diff * Math.min(1, dt * 12);
    }

    s.velX = THREE.MathUtils.damp(s.velX, targetVx, 14, dt);
    s.velZ = THREE.MathUtils.damp(s.velZ, targetVz, 14, dt);

    const horizSpeed = Math.hypot(s.velX, s.velZ);
    if (horizSpeed > 0.08) {
      const targetX = s.pos.x + s.velX * dt;
      const targetZ = s.pos.z + s.velZ * dt;
      const resolved = resolveWorldCollision(targetX, targetZ, s.pos.y, 0.45);
      s.pos.x = resolved.x;
      s.pos.z = resolved.z;

      s.walkCycle += dt * (running ? 13.5 : 8.8) * Math.min(1.15, horizSpeed / 5.5);
      s.stepTimer += dt * (running ? 2.5 : 1.75);
      if (s.grounded && s.stepTimer >= 1) {
        s.stepTimer = 0;
        soundEngine.playStep(running);
      }
    }

    const wasGrounded = s.grounded;
    if (keys['Space'] && s.grounded) {
      s.velY = 7.5;
      s.grounded = false;
      soundEngine.playJump();
    }

    s.velY -= 20.0 * dt;
    s.pos.y += s.velY * dt;

    const groundY = getGroundHeight(s.pos.x, s.pos.z, s.pos.y);
    if (s.pos.y <= groundY) {
      s.pos.y = groundY;
      if (!wasGrounded && s.velY < -3.0) {
        s.landSquash = 1.0;
        soundEngine.playStep(false);
      }
      s.velY = 0;
      s.grounded = true;
    } else if (s.pos.y - groundY > 0.25) {
      s.grounded = false;
    }
    s.landSquash = THREE.MathUtils.damp(s.landSquash, 0, 12, dt);

    playerPosRef.current.copy(s.pos);

    if (playerGroupRef.current) {
      playerGroupRef.current.position.copy(s.pos);
      playerGroupRef.current.rotation.y = s.yaw;
    }

    // Articulated human walk / run / jump / idle breathing kinematics
    const amp = s.speedBlend;
    const phase = s.walkCycle;
    const hipSwing = s.grounded ? Math.sin(phase) * (0.65 * amp) : 0.35;
    const oppHipSwing = s.grounded ? -Math.sin(phase) * (0.65 * amp) : -0.25;

    if (leftThighRef.current) leftThighRef.current.rotation.x = hipSwing;
    if (rightThighRef.current) rightThighRef.current.rotation.x = oppHipSwing;

    // Natural knee bend (always bends backward >= 0)
    if (leftShinRef.current) {
      leftShinRef.current.rotation.x = s.grounded
        ? Math.max(0, -Math.cos(phase)) * 0.72 * amp
        : 0.45;
    }
    if (rightShinRef.current) {
      rightShinRef.current.rotation.x = s.grounded
        ? Math.max(0, Math.cos(phase)) * 0.72 * amp
        : 0.32;
    }

    // Arm counter-swing + elbow bend
    if (leftShoulderRef.current) {
      leftShoulderRef.current.rotation.x = s.grounded ? -hipSwing * 0.85 : -0.55;
      leftShoulderRef.current.rotation.z = 0.08 + (s.grounded ? 0 : 0.22);
    }
    if (rightShoulderRef.current) {
      rightShoulderRef.current.rotation.x = s.grounded ? -oppHipSwing * 0.85 : -0.45;
      rightShoulderRef.current.rotation.z = -0.08 - (s.grounded ? 0 : 0.22);
    }
    if (leftForearmRef.current) {
      leftForearmRef.current.rotation.x = -0.22 - amp * 0.45;
    }
    if (rightForearmRef.current) {
      rightForearmRef.current.rotation.x = -0.22 - amp * 0.45;
    }

    // Subtle hip bounce, breathing & forward sprint lean
    if (hipGroupRef.current) {
      const bounce = s.grounded ? Math.abs(Math.sin(phase)) * 0.045 * amp : 0;
      const squash = s.landSquash * 0.08;
      hipGroupRef.current.position.y = 0.86 + bounce - squash;
    }
    if (upperBodyRef.current) {
      const breathe = Math.sin(s.idleTime * 2.2) * 0.015;
      upperBodyRef.current.rotation.x = (running && moving ? 0.16 : 0.04 * amp) + breathe;
    }

    // Third-person follow camera WITH spring-arm wall/object obstruction clamp
    const horizDist = Math.cos(s.camPitch) * s.camDist;
    const vertDist = Math.sin(s.camPitch) * s.camDist;
    const headX = s.pos.x;
    const headY = s.pos.y + 1.5;
    const headZ = s.pos.z;

    const rawCamX = headX + Math.sin(s.camYaw) * horizDist;
    const rawCamY = headY + vertDist;
    const rawCamZ = headZ + Math.cos(s.camYaw) * horizDist;

    const clamped = resolveCameraObstruction(headX, headY, headZ, rawCamX, rawCamY, rawCamZ);
    _desiredCamPos.set(clamped.x, clamped.y, clamped.z);

    camera.position.lerp(_desiredCamPos, Math.min(1, dt * 11));
    _lookTarget.set(s.pos.x, s.pos.y + 1.38, s.pos.z);
    camera.lookAt(_lookTarget);

    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov = running && moving ? 56 : 50;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 7, dt);
        camera.updateProjectionMatrix();
      }
    }

    // Garden relic auto-pickup
    for (const relic of GARDEN_RELICS) {
      if (collectedRelics[relic.id]) continue;
      const dx = s.pos.x - relic.position[0];
      const dz = s.pos.z - relic.position[2];
      const dy = Math.abs(s.pos.y - relic.position[1]);
      if (dx * dx + dz * dz < 2.2 * 2.2 && dy < 2.2) {
        onCollectRelic(relic.id);
      }
    }

    // Nearest interactive debris or beacon
    let bestTarget: { type: 'debris' | 'beacon'; id: PieceId } | null = null;
    let bestDist = 4.2;

    for (const sec of RESTORATION_SECTIONS) {
      if (visibleDebris[sec.id]) {
        const dx = s.pos.x - sec.debrisPosition[0];
        const dy = s.pos.y - sec.debrisPosition[1];
        const dz = s.pos.z - sec.debrisPosition[2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d < bestDist) {
          bestDist = d;
          bestTarget = { type: 'debris', id: sec.id };
        }
      }
      if (!intactSections[sec.id]) {
        const dx = s.pos.x - sec.beaconPosition[0];
        const dy = s.pos.y - sec.beaconPosition[1];
        const dz = s.pos.z - sec.beaconPosition[2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d < bestDist) {
          bestDist = d;
          bestTarget = { type: 'beacon', id: sec.id };
        }
      }
    }

    const keyStr = bestTarget ? `${bestTarget.type}:${bestTarget.id}` : null;
    if (keyStr !== lastNearbyRef.current) {
      lastNearbyRef.current = keyStr;
      onNearbyChange(bestTarget);
    }

    // Throttled Explorer Waypoint Compass update (every ~0.2s)
    s.compassTimer += dt;
    if (s.compassTimer >= 0.2 && onCompassRef.current) {
      s.compassTimer = 0;
      let nearestObj: { label: string; dist: number; tx: number; tz: number; kind: 'debris' | 'beacon' } | null = null;
      const enabledRemaining = RESTORATION_SECTIONS.filter((sec) => !intactSections[sec.id] && sec.rewindEnabled);
      const candidates = enabledRemaining.length > 0
        ? enabledRemaining
        : RESTORATION_SECTIONS.filter((sec) => !intactSections[sec.id]);

      for (const sec of candidates) {
        if (visibleDebris[sec.id]) {
          const d = Math.hypot(sec.debrisPosition[0] - s.pos.x, sec.debrisPosition[2] - s.pos.z);
          if (!nearestObj || d < nearestObj.dist) {
            nearestObj = {
              label: `Rewind: ${sec.shortName}`,
              dist: d,
              tx: sec.debrisPosition[0],
              tz: sec.debrisPosition[2],
              kind: 'debris',
            };
          }
        }
        const bd = Math.hypot(sec.beaconPosition[0] - s.pos.x, sec.beaconPosition[2] - s.pos.z);
        if (!nearestObj || bd < nearestObj.dist) {
          nearestObj = {
            label: `Anchor: ${sec.shortName}`,
            dist: bd,
            tx: sec.beaconPosition[0],
            tz: sec.beaconPosition[2],
            kind: 'beacon',
          };
        }
      }
      if (nearestObj) {
        const worldAngle = Math.atan2(nearestObj.tx - s.pos.x, -(nearestObj.tz - s.pos.z));
        const camForwardAngle = -s.camYaw;
        let relDeg = ((worldAngle - camForwardAngle) * 180) / Math.PI;
        relDeg = ((relDeg + 540) % 360) - 180;
        onCompassRef.current({
          label: nearestObj.label,
          distance: Math.round(nearestObj.dist),
          dirRelDeg: relDeg,
          kind: nearestObj.kind,
        });
      } else {
        onCompassRef.current(null);
      }
    }
  });

  return (
    <group ref={playerGroupRef} position={[0, 0.05, 31]} rotation={[0, Math.PI, 0]}>
      {/* Contact shadow disc */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <circleGeometry args={[0.42, 20]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.34} depthWrite={false} />
      </mesh>

      <group ref={hipGroupRef} position={[0, 0.86, 0]}>
        {/* Pelvis / Belt */}
        <mesh position={[0, 0.02, 0]} material={charMats.pants} castShadow>
          <capsuleGeometry args={[0.16, 0.08, 6, 12]} />
        </mesh>

        {/* Left Articulated Leg (Thigh -> Knee/Shin -> Boot) */}
        <group ref={leftThighRef} position={[-0.12, 0, 0]}>
          <mesh position={[0, -0.2, 0]} material={charMats.pants} castShadow>
            <capsuleGeometry args={[0.085, 0.28, 6, 10]} />
          </mesh>
          <group ref={leftShinRef} position={[0, -0.4, 0]}>
            <mesh position={[0, -0.2, 0]} material={charMats.pants} castShadow>
              <capsuleGeometry args={[0.072, 0.28, 6, 10]} />
            </mesh>
            <mesh position={[0, -0.41, 0.05]} material={charMats.boots} castShadow>
              <capsuleGeometry args={[0.078, 0.14, 6, 10]} />
            </mesh>
          </group>
        </group>

        {/* Right Articulated Leg */}
        <group ref={rightThighRef} position={[0.12, 0, 0]}>
          <mesh position={[0, -0.2, 0]} material={charMats.pants} castShadow>
            <capsuleGeometry args={[0.085, 0.28, 6, 10]} />
          </mesh>
          <group ref={rightShinRef} position={[0, -0.4, 0]}>
            <mesh position={[0, -0.2, 0]} material={charMats.pants} castShadow>
              <capsuleGeometry args={[0.072, 0.28, 6, 10]} />
            </mesh>
            <mesh position={[0, -0.41, 0.05]} material={charMats.boots} castShadow>
              <capsuleGeometry args={[0.078, 0.14, 6, 10]} />
            </mesh>
          </group>
        </group>

        {/* Upper Body (Sculpted Tunic, Vest, Scarf, Satchel, Arms, Head) */}
        <group ref={upperBodyRef} position={[0, 0.04, 0]}>
          <mesh geometry={torsoGeo} material={charMats.tunic} castShadow />
          {/* Tailored Leather Vest */}
          <mesh position={[0, 0.27, 0]} geometry={torsoGeo} scale={[1.05, 0.72, 1.08]} material={charMats.vest} castShadow />
          {/* Heritage Scarf Collar */}
          <mesh position={[0, 0.56, 0.02]} rotation={[0.12, 0, 0]} material={charMats.scarf} castShadow>
            <torusGeometry args={[0.14, 0.045, 8, 16]} />
          </mesh>
          {/* Brass Belt Buckle */}
          <mesh position={[0, 0.06, 0.14]} material={charMats.brass}>
            <boxGeometry args={[0.12, 0.065, 0.04]} />
          </mesh>

          {/* Explorer Leather Backpack */}
          <mesh position={[0, 0.3, -0.18]} material={charMats.vest} castShadow>
            <capsuleGeometry args={[0.14, 0.22, 6, 10]} />
          </mesh>

          {/* Mini Carried Piece Preview above satchel */}
          {carriedPiece && (
            <group position={[0, 0.96, -0.14]} scale={[0.18, 0.18, 0.18]}>
              <ArchitecturalPieceMesh pieceId={carriedPiece} mode="solid" />
            </group>
          )}

          {/* Left Articulated Arm */}
          <group ref={leftShoulderRef} position={[-0.27, 0.48, 0]}>
            <mesh position={[0, -0.14, 0]} material={charMats.tunic} castShadow>
              <capsuleGeometry args={[0.065, 0.2, 6, 10]} />
            </mesh>
            <group ref={leftForearmRef} position={[0, -0.28, 0]}>
              <mesh position={[0, -0.13, 0]} material={charMats.skin} castShadow>
                <capsuleGeometry args={[0.052, 0.18, 6, 10]} />
              </mesh>
              <mesh position={[0, -0.25, 0]} material={charMats.skin}>
                <sphereGeometry args={[0.055, 8, 8]} />
              </mesh>
            </group>
          </group>

          {/* Right Articulated Arm */}
          <group ref={rightShoulderRef} position={[0.27, 0.48, 0]}>
            <mesh position={[0, -0.14, 0]} material={charMats.tunic} castShadow>
              <capsuleGeometry args={[0.065, 0.2, 6, 10]} />
            </mesh>
            <group ref={rightForearmRef} position={[0, -0.28, 0]}>
              <mesh position={[0, -0.13, 0]} material={charMats.skin} castShadow>
                <capsuleGeometry args={[0.052, 0.18, 6, 10]} />
              </mesh>
              <mesh position={[0, -0.25, 0]} material={charMats.skin}>
                <sphereGeometry args={[0.055, 8, 8]} />
              </mesh>
            </group>
          </group>

          {/* Neck, Sculpted Head, Hair & Heritage Hat */}
          <group position={[0, 0.62, 0]}>
            <mesh position={[0, 0.02, 0]} material={charMats.skin}>
              <cylinderGeometry args={[0.065, 0.078, 0.12, 10]} />
            </mesh>
            <mesh position={[0, 0.17, 0]} material={charMats.skin} castShadow>
              <sphereGeometry args={[0.165, 16, 14]} />
            </mesh>
            <mesh position={[0, 0.2, -0.02]} material={charMats.hair}>
              <sphereGeometry args={[0.17, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
            </mesh>
            {/* Hat Brim & Crown */}
            <mesh position={[0, 0.28, 0]} material={charMats.hat} castShadow>
              <cylinderGeometry args={[0.3, 0.32, 0.035, 18]} />
            </mesh>
            <mesh position={[0, 0.36, 0]} material={charMats.hat} castShadow>
              <cylinderGeometry args={[0.155, 0.18, 0.14, 18]} />
            </mesh>
            <mesh position={[0, 0.31, 0]} material={charMats.scarf}>
              <cylinderGeometry args={[0.182, 0.182, 0.03, 18]} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
};
