import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { PieceId, RESTORATION_SECTIONS } from './types';
import { ArchitecturalPieceMesh } from './ArchitecturalPieces';
import { soundEngine } from './audio';

interface DestructionCutsceneProps {
  active: boolean;
  onPhaseBreak: (brokenIds: PieceId[]) => void;
  onCaptionChange: (caption: string) => void;
  onComplete: () => void;
}

interface ParticleState {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  scale: number;
}

const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
const _dummy = new THREE.Object3D();

const DUST_COUNT = 45;
const RUBBLE_COUNT = 28;

/**
 * Phase 2 / Section 3: Realistic Destruction Cinematic.
 * An articulated human kid enters along the Charbagh promenade chasing a ball,
 * bumps the plinth restoration brace, and triggers controlled falling of 5 sections
 * with expanding dust clouds, scattering marble rubble, camera shake, and audio.
 */
export const DestructionCutscene: React.FC<DestructionCutsceneProps> = ({
  active,
  onPhaseBreak,
  onCaptionChange,
  onComplete,
}) => {
  const { camera } = useThree();
  const elapsedRef = useRef(0);
  const kidRef = useRef<THREE.Group>(null);
  const kidTorsoRef = useRef<THREE.Group>(null);
  const kidLeftLeg = useRef<THREE.Group>(null);
  const kidRightLeg = useRef<THREE.Group>(null);
  const kidLeftArm = useRef<THREE.Group>(null);
  const kidRightArm = useRef<THREE.Group>(null);
  const ballRef = useRef<THREE.Mesh>(null);
  const shockwaveRef = useRef<THREE.Mesh>(null);
  const shockwaveMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const fallingRefs = useRef<(THREE.Group | null)[]>([]);
  const triggeredBreaksRef = useRef<Set<PieceId>>(new Set());
  const landedBreaksRef = useRef<Set<PieceId>>(new Set());
  const finishedRef = useRef(false);
  const lastCaptionRef = useRef('');

  const dustMeshRef = useRef<THREE.InstancedMesh>(null);
  const rubbleMeshRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    if (!active) return;
    elapsedRef.current = 0;
    triggeredBreaksRef.current.clear();
    landedBreaksRef.current.clear();
    finishedRef.current = false;
    lastCaptionRef.current = '';
    if (ballRef.current) ballRef.current.visible = true;
    if (shockwaveRef.current) shockwaveRef.current.visible = false;
    for (const p of dustPool.current) p.active = false;
    for (const p of rubblePool.current) p.active = false;
  }, [active]);

  const dustPool = useRef<ParticleState[]>(
    Array.from({ length: DUST_COUNT }, () => ({
      active: false, x: 0, y: -20, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1, scale: 1,
    })),
  );
  const rubblePool = useRef<ParticleState[]>(
    Array.from({ length: RUBBLE_COUNT }, () => ({
      active: false, x: 0, y: -20, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 2, scale: 0.25,
    })),
  );

  const kidMats = useMemo(
    () => ({
      kurta: new THREE.MeshStandardMaterial({ color: '#c83246', roughness: 0.68 }),
      pants: new THREE.MeshStandardMaterial({ color: '#f2ece2', roughness: 0.78 }),
      shoes: new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.7 }),
      skin: new THREE.MeshStandardMaterial({ color: '#cf916a', roughness: 0.54 }),
      hair: new THREE.MeshStandardMaterial({ color: '#211915', roughness: 0.85 }),
      ball: new THREE.MeshStandardMaterial({ color: '#d9962b', roughness: 0.28, metalness: 0.55 }),
    }),
    [],
  );

  const breakSchedule: { id: PieceId; start: number; duration: number }[] = useMemo(
    () => [
      { id: 'plinth-balustrade', start: 4.1, duration: 1.1 },
      { id: 'front-pishtaq-arch', start: 4.8, duration: 1.5 },
      { id: 'ne-minaret-cupola', start: 5.5, duration: 1.65 },
      { id: 'sw-chhatri-dome', start: 6.2, duration: 1.75 },
      { id: 'main-finial', start: 6.9, duration: 1.9 },
    ],
    [],
  );

  const spawnBurst = (cx: number, cy: number, cz: number, countDust: number, countRubble: number) => {
    let dSpawned = 0;
    for (const p of dustPool.current) {
      if (!p.active && dSpawned < countDust) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 0.6 + Math.random() * 2.2;
        p.active = true;
        p.x = cx + (Math.random() - 0.5) * 1.4;
        p.y = cy + Math.random() * 0.8;
        p.z = cz + (Math.random() - 0.5) * 1.4;
        p.vx = Math.cos(ang) * spd;
        p.vy = 0.6 + Math.random() * 1.6;
        p.vz = Math.sin(ang) * spd;
        p.age = 0;
        p.life = 1.1 + Math.random() * 0.9;
        p.scale = 0.65 + Math.random() * 0.95;
        dSpawned++;
      }
    }
    let rSpawned = 0;
    for (const p of rubblePool.current) {
      if (!p.active && rSpawned < countRubble) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 1.5 + Math.random() * 3.2;
        p.active = true;
        p.x = cx;
        p.y = cy + 0.4;
        p.z = cz;
        p.vx = Math.cos(ang) * spd;
        p.vy = 2.5 + Math.random() * 3.5;
        p.vz = Math.sin(ang) * spd;
        p.age = 0;
        p.life = 2.4;
        p.scale = 0.18 + Math.random() * 0.22;
        rSpawned++;
      }
    }
  };

  useFrame((_, rawDelta) => {
    if (!active || finishedRef.current) return;
    const dt = Math.min(rawDelta, 0.05);
    elapsedRef.current += dt;
    const t = elapsedRef.current;

    const setCap = (text: string) => {
      if (lastCaptionRef.current !== text) {
        lastCaptionRef.current = text;
        onCaptionChange(text);
      }
    };

    // Kid animation: establishing view (0..1.3s) -> runs in -> strikes brace -> recoils in shock
    if (kidRef.current && ballRef.current) {
      if (t < 1.35) {
        setCap('Agra, 1653 — The Taj Mahal stands serene and intact in the morning sun...');
        kidRef.current.position.set(3.6, 0.05, 19.5);
        kidRef.current.rotation.y = Math.PI;
        ballRef.current.position.set(3.6, 0.25, 18.0);
        if (kidLeftLeg.current) kidLeftLeg.current.rotation.x = 0;
        if (kidRightLeg.current) kidRightLeg.current.rotation.x = 0;
        if (kidLeftArm.current) kidLeftArm.current.rotation.x = 0;
        if (kidRightArm.current) kidRightArm.current.rotation.x = 0;
      } else if (t < 3.8) {
        setCap('A young visitor chases a stray brass ball toward the Taj Mahal plinth...');
        const p = (t - 1.35) / 2.45;
        const kz = THREE.MathUtils.lerp(19.5, -4.6, p);
        const kx = THREE.MathUtils.lerp(3.6, 5.4, p);
        kidRef.current.position.set(kx, p > 0.85 ? 0.6 : 0.05, kz);
        kidRef.current.rotation.y = Math.PI;
        const stride = Math.sin(t * 15) * 0.62;
        if (kidLeftLeg.current) kidLeftLeg.current.rotation.x = stride;
        if (kidRightLeg.current) kidRightLeg.current.rotation.x = -stride;
        if (kidLeftArm.current) kidLeftArm.current.rotation.x = -stride * 0.8;
        if (kidRightArm.current) kidRightArm.current.rotation.x = stride * 0.8;
        if (kidTorsoRef.current) kidTorsoRef.current.rotation.x = 0.14;

        ballRef.current.position.set(
          kx + Math.sin(t * 5) * 0.22,
          (p > 0.8 ? 0.6 : 0.05) + 0.2 + Math.abs(Math.sin(t * 9)) * 0.45,
          kz - 1.4,
        );
      } else if (t < 4.3) {
        setCap('The ball strikes an old restoration brace beneath the marble balustrade!');
        kidRef.current.position.set(5.4, 0.6, -4.6);
        ballRef.current.position.set(6.1, 1.4, -10.0);
        if (kidLeftArm.current) kidLeftArm.current.rotation.x = -2.2;
        if (kidRightArm.current) kidRightArm.current.rotation.x = -2.2;
      } else {
        setCap('A chain-reaction tremor shakes loose five historic architectural sections!');
        const retreat = Math.min(1, (t - 4.3) / 2.2);
        kidRef.current.position.set(
          THREE.MathUtils.lerp(5.4, 10.2, retreat),
          0.6,
          THREE.MathUtils.lerp(-4.6, 2.5, retreat),
        );
        kidRef.current.rotation.y = retreat < 0.85 ? 0.35 : Math.PI;
        const stride = retreat < 0.9 ? Math.sin(t * 14) * 0.48 : 0;
        if (kidLeftLeg.current) kidLeftLeg.current.rotation.x = stride;
        if (kidRightLeg.current) kidRightLeg.current.rotation.x = -stride;
        if (kidLeftArm.current) kidLeftArm.current.rotation.x = retreat < 0.9 ? -1.8 : -0.35;
        if (kidRightArm.current) kidRightArm.current.rotation.x = retreat < 0.9 ? -1.8 : -0.35;
        if (kidTorsoRef.current) kidTorsoRef.current.rotation.x = 0;
        ballRef.current.visible = false;
      }
    }

    // Impact shockwave ring on plinth strike
    if (shockwaveRef.current && shockwaveMatRef.current) {
      if (t >= 4.05 && t <= 4.95) {
        const sp = (t - 4.05) / 0.9;
        shockwaveRef.current.visible = true;
        const rScale = 0.6 + sp * 5.2;
        shockwaveRef.current.scale.set(rScale, rScale, 1);
        shockwaveMatRef.current.opacity = (1 - sp) * 0.72;
      } else {
        shockwaveRef.current.visible = false;
      }
    }

    // Trigger intact sections detaching + spawn fracture dust burst
    const newlyBroken: PieceId[] = [];
    for (const item of breakSchedule) {
      if (t >= item.start && !triggeredBreaksRef.current.has(item.id)) {
        triggeredBreaksRef.current.add(item.id);
        newlyBroken.push(item.id);
        soundEngine.playCrash();
        const def = RESTORATION_SECTIONS.find((s) => s.id === item.id)!;
        spawnBurst(def.slotPosition[0], def.slotPosition[1], def.slotPosition[2], 6, 4);
      }
    }
    if (newlyBroken.length > 0) {
      onPhaseBreak(newlyBroken);
    }

    // Animate falling trajectories + impact dust clouds on landing
    breakSchedule.forEach((item, idx) => {
      const grp = fallingRefs.current[idx];
      if (!grp) return;
      if (t < item.start) {
        grp.visible = false;
        return;
      }
      grp.visible = true;
      const def = RESTORATION_SECTIONS.find((s) => s.id === item.id)!;
      const progress = Math.min(1, (t - item.start) / item.duration);
      const arcY = Math.sin(progress * Math.PI) * 2.5;
      const px = THREE.MathUtils.lerp(def.slotPosition[0], def.debrisPosition[0], progress);
      const pz = THREE.MathUtils.lerp(def.slotPosition[2], def.debrisPosition[2], progress);
      const py =
        THREE.MathUtils.lerp(def.slotPosition[1], def.debrisPosition[1], progress * progress) +
        arcY * (1 - progress * 0.5);

      grp.position.set(px, py, pz);
      grp.rotation.set(
        THREE.MathUtils.lerp(0, 0.18, progress),
        THREE.MathUtils.lerp(def.targetYaw, def.debrisYaw, progress),
        THREE.MathUtils.lerp(0, 0.14, progress),
      );
      const sc = THREE.MathUtils.lerp(1.0, 0.72, progress);
      grp.scale.set(sc, sc, sc);

      if (progress >= 1 && !landedBreaksRef.current.has(item.id)) {
        landedBreaksRef.current.add(item.id);
        spawnBurst(def.debrisPosition[0], def.debrisPosition[1] + 0.3, def.debrisPosition[2], 8, 5);
        soundEngine.playCrash();
      }
    });

    // Update dust & marble rubble InstancedMeshes
    if (dustMeshRef.current) {
      dustPool.current.forEach((p, i) => {
        if (!p.active) {
          _dummy.position.set(0, -50, 0);
          _dummy.scale.setScalar(0.001);
        } else {
          p.age += dt;
          if (p.age >= p.life) {
            p.active = false;
            _dummy.position.set(0, -50, 0);
            _dummy.scale.setScalar(0.001);
          } else {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.z += p.vz * dt;
            p.vx *= 0.96;
            p.vz *= 0.96;
            const fade = Math.sin((p.age / p.life) * Math.PI);
            _dummy.position.set(p.x, p.y, p.z);
            _dummy.scale.setScalar(p.scale * (0.6 + (p.age / p.life) * 1.4) * fade);
          }
        }
        _dummy.updateMatrix();
        dustMeshRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      dustMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (rubbleMeshRef.current) {
      rubblePool.current.forEach((p, i) => {
        if (!p.active) {
          _dummy.position.set(0, -50, 0);
          _dummy.scale.setScalar(0.001);
        } else {
          p.age += dt;
          if (p.age >= p.life) {
            p.active = false;
            _dummy.position.set(0, -50, 0);
            _dummy.scale.setScalar(0.001);
          } else {
            p.vy -= 14 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.z += p.vz * dt;
            if (p.y < 0.15) {
              p.y = 0.15;
              p.vy = -p.vy * 0.32;
              p.vx *= 0.65;
              p.vz *= 0.65;
            }
            _dummy.position.set(p.x, p.y, p.z);
            _dummy.rotation.set(p.age * 4, p.age * 3, 0);
            _dummy.scale.setScalar(p.scale);
          }
        }
        _dummy.updateMatrix();
        rubbleMeshRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      rubbleMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    // Cinematic camera sweep + controlled tremor shake
    const shake = t >= 4.1 && t <= 8.5 ? Math.sin(t * 42) * 0.16 * (1 - (t - 4.1) / 5.0) : 0;
    if (t < 1.35) {
      _camGoal.set(-5.0 + t * 2.4, 6.2, 24.0);
      _lookGoal.set(0, 12.0, -24);
    } else if (t < 4.1) {
      _camGoal.set(9.5, 4.0, 19.5);
      _lookGoal.set(3.2, 3.2, -10);
    } else if (t < 7.1) {
      _camGoal.set(18.5 + shake, 12.2 + shake, 8.5);
      _lookGoal.set(1.0, 14.0, -22);
    } else {
      _camGoal.set(-14.5 + shake, 11.5, 16.5);
      _lookGoal.set(0, 11.0, -24);
    }
    camera.position.lerp(_camGoal, Math.min(1, dt * 3.5));
    camera.lookAt(_lookGoal);

    if (t >= 9.6) {
      finishedRef.current = true;
      onComplete();
    }
  });

  if (!active) return null;

  return (
    <group>
      {/* Sculpted Articulated Kid Character */}
      <group ref={kidRef} position={[3.6, 0.05, 18]}>
        <group position={[0, 0.56, 0]}>
          <group ref={kidLeftLeg} position={[-0.085, 0, 0]}>
            <mesh position={[0, -0.24, 0]} material={kidMats.pants} castShadow>
              <capsuleGeometry args={[0.058, 0.32, 6, 8]} />
            </mesh>
            <mesh position={[0, -0.46, 0.03]} material={kidMats.shoes} castShadow>
              <capsuleGeometry args={[0.055, 0.09, 4, 8]} />
            </mesh>
          </group>
          <group ref={kidRightLeg} position={[0.085, 0, 0]}>
            <mesh position={[0, -0.24, 0]} material={kidMats.pants} castShadow>
              <capsuleGeometry args={[0.058, 0.32, 6, 8]} />
            </mesh>
            <mesh position={[0, -0.46, 0.03]} material={kidMats.shoes} castShadow>
              <capsuleGeometry args={[0.055, 0.09, 4, 8]} />
            </mesh>
          </group>

          <group ref={kidTorsoRef}>
            <mesh position={[0, 0.22, 0]} material={kidMats.kurta} castShadow>
              <capsuleGeometry args={[0.145, 0.26, 6, 10]} />
            </mesh>
            <group ref={kidLeftArm} position={[-0.19, 0.34, 0]}>
              <mesh position={[0, -0.15, 0]} material={kidMats.kurta} castShadow>
                <capsuleGeometry args={[0.048, 0.22, 6, 8]} />
              </mesh>
            </group>
            <group ref={kidRightArm} position={[0.19, 0.34, 0]}>
              <mesh position={[0, -0.15, 0]} material={kidMats.kurta} castShadow>
                <capsuleGeometry args={[0.048, 0.22, 6, 8]} />
              </mesh>
            </group>
            <mesh position={[0, 0.54, 0]} material={kidMats.skin} castShadow>
              <sphereGeometry args={[0.145, 14, 12]} />
            </mesh>
            <mesh position={[0, 0.59, -0.02]} material={kidMats.hair}>
              <sphereGeometry args={[0.15, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
            </mesh>
          </group>
        </group>
      </group>

      {/* Stray Brass Ball */}
      <mesh ref={ballRef} position={[3.6, 0.25, 16.5]} material={kidMats.ball} castShadow>
        <sphereGeometry args={[0.19, 14, 12]} />
      </mesh>

      {/* Falling Architectural Sections */}
      {breakSchedule.map((item, idx) => (
        <group
          key={item.id}
          ref={(el) => {
            fallingRefs.current[idx] = el;
          }}
          visible={false}
        >
          <ArchitecturalPieceMesh pieceId={item.id} mode="solid" />
        </group>
      ))}

      {/* Plinth Strike Shockwave Ring */}
      <mesh
        ref={shockwaveRef}
        position={[6.2, 2.48, -10.35]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <ringGeometry args={[0.7, 1.1, 32]} />
        <meshBasicMaterial
          ref={shockwaveMatRef}
          color="#f3e8d6"
          transparent
          opacity={0.7}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Dust Clouds & Marble Rubble Fragments (2 lightweight InstancedMeshes) */}
      <instancedMesh ref={dustMeshRef} args={[undefined, undefined, DUST_COUNT]} frustumCulled={false}>
        <dodecahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color="#e8dccb" transparent opacity={0.48} roughness={1} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={rubbleMeshRef} args={[undefined, undefined, RUBBLE_COUNT]} frustumCulled={false} castShadow>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#f2eadc" roughness={0.55} />
      </instancedMesh>
    </group>
  );
};
