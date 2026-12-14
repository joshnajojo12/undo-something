import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { GARDEN_RELICS, PieceId, RESTORATION_SECTIONS } from './types';
import { getWorldTextures } from './textures';
import { ArchitecturalPieceMesh } from './ArchitecturalPieces';

interface TajMahalWorldProps {
  intactSections: Record<PieceId, boolean>;
  visibleDebris: Record<PieceId, boolean>;
  collectedRelics: Record<string, boolean>;
  activeSlotId: PieceId | null;
  nearbyTarget: { type: 'debris' | 'beacon'; id: PieceId } | null;
  showMissionMarkers: boolean;
  isSoftwareGl?: boolean;
  rewindingSections?: Partial<Record<PieceId, number>>;
  onInteractDebris?: (id: PieceId) => void;
  onInteractBeacon?: (id: PieceId) => void;
}

/**
 * Helper to create a wall face with an authentic recessed pointed Mughal ogee arch opening
 * and normalized masonry UV scale so marble courses & normal maps never micro-tile.
 */
function createPointedArchWallGeometry(
  width: number,
  height: number,
  archWidth: number,
  archSpringY: number,
  archPeakY: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const ahw = archWidth / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(-ahw, 0);
  shape.lineTo(-ahw, archSpringY);
  shape.bezierCurveTo(-ahw, archSpringY + 1.5, -ahw * 0.45, archPeakY - 0.8, 0, archPeakY);
  shape.bezierCurveTo(ahw * 0.45, archPeakY - 0.8, ahw, archSpringY + 1.5, ahw, archSpringY);
  shape.lineTo(ahw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, height);
  shape.lineTo(-hw, height);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 20,
  });
  geo.translate(0, 0, -depth / 2);
  const uv = geo.attributes.uv;
  if (uv) {
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * 0.085, uv.getY(i) * 0.085);
    }
    uv.needsUpdate = true;
  }
  geo.computeVertexNormals();
  return geo;
}

const REWIND_DURATION_MS = 1350;

const RewindingSectionVisual: React.FC<{ pieceId: PieceId; startMs: number }> = ({
  pieceId,
  startMs,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame(() => {
    const elapsed = Math.max(0, performance.now() - startMs);
    const raw = Math.min(1, elapsed / REWIND_DURATION_MS);
    const ease = 1 - Math.pow(1 - raw, 3);
    const inv = 1 - ease;

    if (groupRef.current) {
      groupRef.current.position.set(
        Math.sin(raw * Math.PI * 1.2) * 0.45 * inv + 0.65 * inv,
        1.55 * inv + Math.sin(raw * Math.PI) * 0.35 * inv,
        1.25 * inv,
      );
      groupRef.current.rotation.set(0.24 * inv, 0.55 * inv, -0.18 * inv);
      const s = THREE.MathUtils.lerp(0.84, 1.0, ease);
      groupRef.current.scale.set(s, s, s);
    }
    if (ringRef.current && ringMatRef.current) {
      const rScale = 1.65 - ease * 0.85;
      ringRef.current.scale.set(rScale, rScale, rScale);
      ringRef.current.rotation.z = raw * Math.PI * 2;
      ringMatRef.current.opacity = Math.sin(raw * Math.PI) * 0.85;
    }
  });

  return (
    <group>
      <group ref={groupRef}>
        <ArchitecturalPieceMesh pieceId={pieceId} mode="solid" />
      </group>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.5, 0]}>
        <torusGeometry args={[1.9, 0.07, 10, 32]} />
        <meshBasicMaterial
          ref={ringMatRef}
          color="#fbbf24"
          transparent
          opacity={0.7}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
};

export const TajMahalWorld: React.FC<TajMahalWorldProps> = ({
  intactSections,
  visibleDebris,
  collectedRelics,
  activeSlotId,
  nearbyTarget,
  showMissionMarkers,
  isSoftwareGl = false,
  rewindingSections = {},
  onInteractDebris,
  onInteractBeacon,
}) => {
  const textures = useMemo(() => getWorldTextures(), []);

  // Real planar mirror Reflector for the main Charbagh reflecting pool on GPU
  const poolReflector = useMemo(() => {
    if (isSoftwareGl) return null;
    const geo = new THREE.PlaneGeometry(4.35, 38.0);
    const ref = new Reflector(geo, {
      color: 0x5c898e,
      textureWidth: 512,
      textureHeight: 512,
      clipBias: 0.003,
    });
    ref.rotation.x = -Math.PI / 2;
    ref.position.set(0, 0.095, 11.6);
    return ref;
  }, [isSoftwareGl]);

  useEffect(() => {
    return () => {
      if (poolReflector) {
        poolReflector.geometry.dispose();
        poolReflector.dispose();
      }
    };
  }, [poolReflector]);

  const materials = useMemo(
    () => ({
      marble: new THREE.MeshPhysicalMaterial({
        map: textures.marble,
        normalMap: textures.marbleNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: textures.marbleRoughness,
        color: '#f8f2e8',
        roughness: 0.3,
        metalness: 0.03,
        clearcoat: 0.22,
        clearcoatRoughness: 0.36,
      }),
      marbleBright: new THREE.MeshPhysicalMaterial({
        map: textures.marble,
        normalMap: textures.marbleNormal,
        normalScale: new THREE.Vector2(0.32, 0.32),
        color: '#fdf9f2',
        roughness: 0.25,
        metalness: 0.04,
        clearcoat: 0.3,
        clearcoatRoughness: 0.28,
      }),
      marbleInlay: new THREE.MeshPhysicalMaterial({
        map: textures.marbleInlay,
        normalMap: textures.marbleNormal,
        normalScale: new THREE.Vector2(0.35, 0.35),
        color: '#f4ece0',
        roughness: 0.28,
        metalness: 0.06,
        clearcoat: 0.24,
      }),
      marbleFrieze: new THREE.MeshPhysicalMaterial({
        map: textures.marbleFrieze,
        normalMap: textures.marbleNormal,
        normalScale: new THREE.Vector2(0.3, 0.3),
        color: '#f7f0e4',
        roughness: 0.28,
        metalness: 0.05,
        clearcoat: 0.25,
      }),
      marblePanel: new THREE.MeshPhysicalMaterial({
        map: textures.marblePanel,
        normalMap: textures.marblePanelNormal,
        normalScale: new THREE.Vector2(0.6, 0.6),
        color: '#f7f0e4',
        roughness: 0.3,
        metalness: 0.03,
        clearcoat: 0.2,
      }),
      sandstone: new THREE.MeshStandardMaterial({
        map: textures.sandstone,
        normalMap: textures.sandstoneNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        color: '#a8533f',
        roughness: 0.78,
        metalness: 0.02,
      }),
      sandstoneDark: new THREE.MeshStandardMaterial({
        map: textures.sandstone,
        normalMap: textures.sandstoneNormal,
        normalScale: new THREE.Vector2(0.95, 0.95),
        color: '#80392a',
        roughness: 0.84,
        metalness: 0.02,
      }),
      grass: new THREE.MeshStandardMaterial({
        map: textures.grass,
        color: '#4c7b40',
        roughness: 0.92,
      }),
      water: new THREE.MeshPhysicalMaterial({
        map: textures.waterColor,
        normalMap: textures.waterNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        color: '#28767f',
        roughness: 0.08,
        metalness: 0.15,
        clearcoat: 0.85,
        clearcoatRoughness: 0.1,
        transparent: !isSoftwareGl,
        opacity: isSoftwareGl ? 1.0 : 0.44,
        depthWrite: isSoftwareGl,
      }),
      river: new THREE.MeshPhysicalMaterial({
        map: textures.waterColor,
        normalMap: textures.waterNormal,
        normalScale: new THREE.Vector2(0.4, 0.4),
        color: '#346f75',
        roughness: 0.18,
        metalness: 0.12,
        clearcoat: 0.55,
      }),
      gold: new THREE.MeshStandardMaterial({
        color: '#e0b34c',
        roughness: 0.2,
        metalness: 0.9,
      }),
      archShadow: new THREE.MeshStandardMaterial({
        color: '#221b17',
        roughness: 0.92,
      }),
      damagedCore: new THREE.MeshStandardMaterial({
        map: textures.sandstone,
        color: '#8f6b56',
        roughness: 0.92,
      }),
      timber: new THREE.MeshStandardMaterial({
        color: '#734b2c',
        roughness: 0.86,
      }),
      jali: new THREE.MeshStandardMaterial({
        map: textures.jali,
        alphaMap: textures.jaliAlpha,
        alphaTest: 0.35,
        color: '#efe6d6',
        roughness: 0.45,
        side: THREE.DoubleSide,
      }),
      fountainSpray: new THREE.MeshStandardMaterial({
        color: '#d9f6fb',
        transparent: true,
        opacity: 0.55,
        roughness: 0.15,
        depthWrite: false,
      }),
    }),
    [textures],
  );

  // Chamfered Octagonal Mausoleum Main Body (ExtrudeGeometry)
  const mausoleumBodyGeo = useMemo(() => {
    const s = 10.5;
    const c = 3.2; // chamfer distance
    const shape = new THREE.Shape();
    shape.moveTo(-s + c, -s);
    shape.lineTo(s - c, -s);
    shape.lineTo(s, -s + c);
    shape.lineTo(s, s - c);
    shape.lineTo(s - c, s);
    shape.lineTo(-s + c, s);
    shape.lineTo(-s, s - c);
    shape.lineTo(-s, -s + c);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 12.4,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.1,
      bevelSegments: 2,
    });
    geo.rotateX(-Math.PI / 2);
    const uv = geo.attributes.uv;
    if (uv) {
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * 0.08, uv.getY(i) * 0.08);
      }
      uv.needsUpdate = true;
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  // Pointed Mughal Ogee Arch geometries for Taj Iwan, Side Niches, Mosque/Jawab, and Great Gate
  const mainPishtaqGeo = useMemo(
    () => createPointedArchWallGeometry(9.0, 12.4, 5.4, 7.2, 10.6, 0.95),
    [],
  );
  const sideNicheArchGeo = useMemo(
    () => createPointedArchWallGeometry(2.8, 4.3, 1.55, 2.2, 3.4, 0.42),
    [],
  );
  const mosqueCentralArchGeo = useMemo(
    () => createPointedArchWallGeometry(8.2, 9.2, 4.8, 4.8, 7.4, 1.1),
    [],
  );
  const gateCentralArchGeo = useMemo(
    () => createPointedArchWallGeometry(8.8, 11.2, 5.6, 5.6, 8.6, 5.4),
    [],
  );

  // Main Central Onion Dome LatheGeometry (smooth high-res profile)
  const mainDomeGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(5.95, 0.1),
      new THREE.Vector2(6.72, 2.25),
      new THREE.Vector2(6.55, 4.55),
      new THREE.Vector2(5.18, 6.8),
      new THREE.Vector2(2.8, 8.45),
      new THREE.Vector2(0.92, 9.35),
      new THREE.Vector2(0.0, 9.7),
    ];
    return new THREE.LatheGeometry(pts, 44);
  }, []);

  // Mosque / Jawab / Gate Dome
  const sideDomeGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(2.4, 0.05),
      new THREE.Vector2(2.72, 0.92),
      new THREE.Vector2(2.22, 1.92),
      new THREE.Vector2(1.08, 2.72),
      new THREE.Vector2(0.0, 3.12),
    ];
    return new THREE.LatheGeometry(pts, 24);
  }, []);

  // ===================== REALISTIC BOTANICAL TREES (NO CONES!) =====================
  // 1. Slender Organic Mughal Cypresses along the reflecting pool (5 layered irregular icosahedron lobes)
  const cypressTrunkRef = useRef<THREE.InstancedMesh>(null);
  const cypressCrownRefs = useRef<(THREE.InstancedMesh | null)[]>([]);

  const cypressData = useMemo(() => {
    const list: { x: number; z: number; scale: number; rot: number; tint: number }[] = [];
    for (let z = -6; z <= 33; z += 5.4) {
      if (Math.abs(z - 9.5) < 3.8) continue;
      list.push({ x: -8.3, z, scale: 0.92 + ((z * 7) % 3) * 0.08, rot: z * 0.7, tint: 0.95 });
      list.push({ x: 8.3, z, scale: 0.94 + ((z * 5) % 3) * 0.08, rot: -z * 0.6, tint: 1.02 });
    }
    return list;
  }, []);

  // 2. Spreading Organic Charbagh Shade Trees (multi-lobe natural canopy + forked bark trunk)
  const shadeTrunkRef = useRef<THREE.InstancedMesh>(null);
  const shadeCanopyRefs = useRef<(THREE.InstancedMesh | null)[]>([]);

  const shadeTreeData = useMemo(() => {
    const list: { x: number; z: number; scale: number; rot: number; tint: number }[] = [];
    // Inner quadrant corners
    const innerPts = [
      [-23, 28], [23, 28], [-32, 19], [32, 19],
      [-24, 0], [24, 0], [-42, 34], [42, 34],
      [-42, -3], [42, -3], [-19, 36], [19, 36],
    ];
    innerPts.forEach(([x, z], i) => {
      list.push({
        x,
        z,
        scale: 0.95 + (i % 3) * 0.16,
        rot: i * 1.1,
        tint: 0.88 + (i % 4) * 0.06,
      });
    });
    // Outer perimeter tree line beyond garden walls
    for (let a = 0; a < 28; a++) {
      const ang = (a / 28) * Math.PI * 2;
      const rad = 60 + (a % 3) * 6;
      list.push({
        x: Math.cos(ang) * rad,
        z: Math.sin(ang) * rad - 4,
        scale: 1.35 + (a % 3) * 0.25,
        rot: a * 0.8,
        tint: 0.78 + (a % 4) * 0.07,
      });
    }
    return list;
  }, []);

  // 3. Rounded Mughal Parterre Hedges, Flowering Shrubs & Garden Lanterns
  const hedgeRef = useRef<THREE.InstancedMesh>(null);
  const shrubFoliageRef = useRef<THREE.InstancedMesh>(null);
  const flowerBlossomRef = useRef<THREE.InstancedMesh>(null);
  const fountainJetRef = useRef<THREE.InstancedMesh>(null);
  const fountainSprayRef = useRef<THREE.InstancedMesh>(null);

  const fountainPositions = useMemo(() => {
    const pts: [number, number][] = [];
    for (let z = -4.5; z <= 3.0; z += 2.5) pts.push([0, z]);
    for (let z = 16.5; z <= 32.0; z += 2.6) pts.push([0, z]);
    return pts;
  }, []);

  const shrubPositions = useMemo(() => {
    const pts: { x: number; z: number; s: number; color: number }[] = [];
    const colors = [0xd95f43, 0xe8a838, 0xc73e5b, 0xf28b50];
    let idx = 0;
    for (let z = -5; z <= 32; z += 3.1) {
      if (Math.abs(z - 9.5) < 4.5) continue;
      pts.push({ x: -11.3, z, s: 0.78 + (idx % 3) * 0.12, color: colors[idx % colors.length] });
      pts.push({ x: 11.3, z, s: 0.8 + ((idx + 1) % 3) * 0.12, color: colors[(idx + 1) % colors.length] });
      idx++;
    }
    for (let x = -38; x <= 38; x += 4.5) {
      if (Math.abs(x) < 13) continue;
      pts.push({ x, z: 13.6, s: 0.82 + (idx % 3) * 0.1, color: colors[idx % colors.length] });
      pts.push({ x, z: 5.4, s: 0.8 + ((idx + 2) % 3) * 0.1, color: colors[(idx + 2) % colors.length] });
      idx++;
    }
    return pts;
  }, []);

  React.useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // Populate Cypresses (5 organic clustered foliage lobes per tree)
    const cypressLobes = [
      { dy: 2.0, rx: 0.78, ry: 1.15, rz: 0.78, ox: 0.04, oz: 0.0 },
      { dy: 3.1, rx: 0.68, ry: 1.15, rz: 0.66, ox: -0.05, oz: 0.04 },
      { dy: 4.2, rx: 0.54, ry: 1.05, rz: 0.56, ox: 0.03, oz: -0.04 },
      { dy: 5.2, rx: 0.38, ry: 0.92, rz: 0.38, ox: -0.02, oz: 0.02 },
      { dy: 6.0, rx: 0.22, ry: 0.68, rz: 0.22, ox: 0.0, oz: 0.0 },
    ];
    cypressData.forEach((t, idx) => {
      dummy.position.set(t.x, 1.0 * t.scale, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      cypressTrunkRef.current?.setMatrixAt(idx, dummy.matrix);

      cypressLobes.forEach((lobe, lIdx) => {
        const mesh = cypressCrownRefs.current[lIdx];
        if (!mesh) return;
        dummy.position.set(
          t.x + lobe.ox * t.scale,
          lobe.dy * t.scale,
          t.z + lobe.oz * t.scale,
        );
        dummy.rotation.set(0.1 * lIdx, t.rot + lIdx * 0.9, 0.08 * (lIdx % 2 === 0 ? 1 : -1));
        dummy.scale.set(lobe.rx * t.scale, lobe.ry * t.scale, lobe.rz * t.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);
        color.setRGB(
          (0.14 + lIdx * 0.012) * t.tint,
          (0.32 + lIdx * 0.015) * t.tint,
          (0.15 + lIdx * 0.01) * t.tint,
        );
        mesh.setColorAt(idx, color);
      });
    });
    if (cypressTrunkRef.current) {
      cypressTrunkRef.current.instanceMatrix.needsUpdate = true;
      cypressTrunkRef.current.computeBoundingSphere();
    }
    cypressCrownRefs.current.forEach((m) => {
      if (!m) return;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    });

    // Populate Spreading Shade Trees (4 clustered rounded foliage canopies)
    const canopyLobes = [
      { dx: 0, dy: 4.5, dz: 0, r: 2.3 },
      { dx: 1.35, dy: 3.9, dz: 0.7, r: 1.75 },
      { dx: -1.3, dy: 4.0, dz: 0.6, r: 1.7 },
      { dx: 0.1, dy: 3.8, dz: -1.35, r: 1.8 },
    ];
    shadeTreeData.forEach((t, idx) => {
      dummy.position.set(t.x, 1.8 * t.scale, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      shadeTrunkRef.current?.setMatrixAt(idx, dummy.matrix);

      canopyLobes.forEach((lobe, lIdx) => {
        const mesh = shadeCanopyRefs.current[lIdx];
        if (!mesh) return;
        const cos = Math.cos(t.rot);
        const sin = Math.sin(t.rot);
        const rx = lobe.dx * cos - lobe.dz * sin;
        const rz = lobe.dx * sin + lobe.dz * cos;
        dummy.position.set(t.x + rx * t.scale, lobe.dy * t.scale, t.z + rz * t.scale);
        dummy.rotation.set(lIdx * 0.4, t.rot + lIdx, 0);
        dummy.scale.set(lobe.r * t.scale, lobe.r * 0.78 * t.scale, lobe.r * t.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);
        color.setRGB(
          (0.18 + lIdx * 0.015) * t.tint,
          (0.39 + lIdx * 0.02) * t.tint,
          (0.16 + lIdx * 0.01) * t.tint,
        );
        mesh.setColorAt(idx, color);
      });
    });
    if (shadeTrunkRef.current) {
      shadeTrunkRef.current.instanceMatrix.needsUpdate = true;
      shadeTrunkRef.current.computeBoundingSphere();
    }
    shadeCanopyRefs.current.forEach((m) => {
      if (!m) return;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    });

    // Rounded Parterre Hedges
    const hedgeSlots: [number, number, number, number, number][] = [
      [-12.6, 22.5, 0.52, 21.0, 0],
      [12.6, 22.5, 0.52, 21.0, 0],
      [-12.6, 0, 0.52, 13.0, 0],
      [12.6, 0, 0.52, 13.0, 0],
      [-28, 12.6, 0.52, 23.0, Math.PI / 2],
      [28, 12.6, 0.52, 23.0, Math.PI / 2],
      [-28, 6.4, 0.52, 23.0, Math.PI / 2],
      [28, 6.4, 0.52, 23.0, Math.PI / 2],
    ];
    hedgeSlots.forEach(([hx, hz, rad, len, rotY], i) => {
      dummy.position.set(hx, 0.25, hz);
      dummy.rotation.set(Math.PI / 2, 0, rotY);
      dummy.scale.set(rad, len / 2, rad * 0.85);
      dummy.updateMatrix();
      hedgeRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (hedgeRef.current) {
      hedgeRef.current.instanceMatrix.needsUpdate = true;
      hedgeRef.current.computeBoundingSphere();
    }

    // Organic Flowering Shrubs & Blossoms
    shrubPositions.forEach((sp, i) => {
      dummy.position.set(sp.x, 0.22 * sp.s, sp.z);
      dummy.rotation.set(0.2 * i, i * 0.8, 0);
      dummy.scale.set(0.55 * sp.s, 0.36 * sp.s, 0.55 * sp.s);
      dummy.updateMatrix();
      shrubFoliageRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(sp.x, 0.38 * sp.s, sp.z);
      dummy.rotation.set(i * 0.5, i * 1.1, 0);
      dummy.scale.set(0.32 * sp.s, 0.24 * sp.s, 0.32 * sp.s);
      dummy.updateMatrix();
      flowerBlossomRef.current?.setMatrixAt(i, dummy.matrix);
      color.setHex(sp.color);
      flowerBlossomRef.current?.setColorAt(i, color);
    });
    if (shrubFoliageRef.current) {
      shrubFoliageRef.current.instanceMatrix.needsUpdate = true;
      shrubFoliageRef.current.computeBoundingSphere();
    }
    if (flowerBlossomRef.current) {
      flowerBlossomRef.current.instanceMatrix.needsUpdate = true;
      if (flowerBlossomRef.current.instanceColor) flowerBlossomRef.current.instanceColor.needsUpdate = true;
      flowerBlossomRef.current.computeBoundingSphere();
    }

    // Reflecting Pool Fountain Nozzles
    fountainPositions.forEach(([fx, fz], i) => {
      dummy.position.set(fx, 0.16, fz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      fountainJetRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (fountainJetRef.current) {
      fountainJetRef.current.instanceMatrix.needsUpdate = true;
      fountainJetRef.current.computeBoundingSphere();
    }
  }, [cypressData, shadeTreeData, fountainPositions, shrubPositions]);

  // Animate water ripples, fountain sprays, beacons & garden relics
  const relicGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const beaconRefs = useRef<(THREE.Mesh | null)[]>([]);
  const dummyObj = useMemo(() => new THREE.Object3D(), []);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.getElapsedTime();

    // Subtle shimmering water ripple drift
    textures.waterNormal.offset.y = (textures.waterNormal.offset.y + dt * 0.08) % 1;
    textures.waterNormal.offset.x = Math.sin(t * 0.3) * 0.04;

    // Gentle fountain water spray pulse
    if (fountainSprayRef.current) {
      fountainPositions.forEach(([fx, fz], i) => {
        const pulse = 0.85 + Math.sin(t * 5.2 + i * 0.9) * 0.22;
        dummyObj.position.set(fx, 0.24 + 0.35 * pulse, fz);
        dummyObj.scale.set(0.9, pulse, 0.9);
        dummyObj.updateMatrix();
        fountainSprayRef.current!.setMatrixAt(i, dummyObj.matrix);
      });
      fountainSprayRef.current.instanceMatrix.needsUpdate = true;
    }

    relicGroupRefs.current.forEach((grp, idx) => {
      if (grp) {
        grp.rotation.y = t * 1.4 + idx;
        grp.position.y = GARDEN_RELICS[idx].position[1] + 0.95 + Math.sin(t * 2.4 + idx) * 0.12;
      }
    });
    beaconRefs.current.forEach((mesh, idx) => {
      if (mesh) {
        mesh.rotation.y = t * 1.1 + idx;
        const s = 1 + Math.sin(t * 3 + idx) * 0.08;
        mesh.scale.set(s, 1, s);
      }
    });
  });

  const minarets: { pos: [number, number, number]; hasIntactCupola: boolean }[] = [
    { pos: [15.2, 2.4, -12.8], hasIntactCupola: intactSections['ne-minaret-cupola'] },
    { pos: [-15.2, 2.4, -12.8], hasIntactCupola: true },
    { pos: [15.2, 2.4, -43.2], hasIntactCupola: true },
    { pos: [-15.2, 2.4, -43.2], hasIntactCupola: true },
  ];

  const roofChhatris: { pos: [number, number, number]; intact: boolean }[] = [
    { pos: [6.2, 14.8, -21.8], intact: true },
    { pos: [-6.2, 14.8, -21.8], intact: intactSections['sw-chhatri-dome'] },
    { pos: [6.2, 14.8, -34.2], intact: true },
    { pos: [-6.2, 14.8, -34.2], intact: true },
  ];

  return (
    <group>
      {/* ===================== TERRAIN, YAMUNA RIVER & CHARBAGH GARDENS ===================== */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[360, 360]} />
        <meshStandardMaterial color="#8a7459" roughness={0.95} />
      </mesh>

      {/* Yamuna River & Northern Agra Embankment behind the Taj Mahal */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -118]} material={materials.river}>
        <planeGeometry args={[360, 120]} />
      </mesh>
      <mesh position={[0, 0.25, -57.2]} material={materials.sandstoneDark} receiveShadow>
        <boxGeometry args={[124, 0.7, 3.2]} />
      </mesh>

      {/* Main Charbagh Garden Lawn */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -3]} material={materials.grass} receiveShadow>
        <planeGeometry args={[106, 100]} />
      </mesh>

      {/* North-South & East-West Red Sandstone Garden Walkways */}
      <mesh position={[0, 0.025, 14.5]} material={materials.sandstone} receiveShadow>
        <boxGeometry args={[13.8, 0.05, 50]} />
      </mesh>
      <mesh position={[0, 0.025, 9.5]} material={materials.sandstone} receiveShadow>
        <boxGeometry args={[98, 0.05, 4.8]} />
      </mesh>

      {/* Planar Mirror Reflector for Charbagh Reflecting Pools (GPU) */}
      {poolReflector && <primitive object={poolReflector} />}

      {/* Reflecting Pool Basins & Shimmering Water */}
      <mesh position={[0, 0.055, -0.8]} material={materials.marble} receiveShadow>
        <boxGeometry args={[5.4, 0.08, 10.6]} />
      </mesh>
      <mesh position={[0, 0.072, -0.8]} material={materials.water} receiveShadow>
        <boxGeometry args={[4.4, 0.07, 9.8]} />
      </mesh>

      <mesh position={[0, 0.055, 24.5]} material={materials.marble} receiveShadow>
        <boxGeometry args={[5.4, 0.08, 19.0]} />
      </mesh>
      <mesh position={[0, 0.072, 24.5]} material={materials.water} receiveShadow>
        <boxGeometry args={[4.4, 0.07, 18.2]} />
      </mesh>

      {/* Fountain Nozzles & Rising Water Jets */}
      <instancedMesh ref={fountainJetRef} args={[undefined, undefined, fountainPositions.length]} material={materials.marbleBright}>
        <cylinderGeometry args={[0.12, 0.22, 0.24, 10]} />
      </instancedMesh>
      <instancedMesh ref={fountainSprayRef} args={[undefined, undefined, fountainPositions.length]} material={materials.fountainSpray}>
        <cylinderGeometry args={[0.04, 0.18, 0.72, 10]} />
      </instancedMesh>

      {/* Central Hauz-i-Kawsar Marble Lotus Tank */}
      <group position={[0, 0, 9.5]}>
        <mesh position={[0, 0.175, 0]} material={materials.marbleBright} receiveShadow castShadow>
          <boxGeometry args={[11.2, 0.35, 11.0]} />
        </mesh>
        <mesh position={[0, 0.27, 0]} material={materials.water} receiveShadow>
          <boxGeometry args={[5.6, 0.22, 5.6]} />
        </mesh>
        <mesh position={[0, 0.55, 0]} material={materials.marbleBright} castShadow>
          <cylinderGeometry args={[0.42, 0.78, 0.65, 14]} />
        </mesh>
        <mesh position={[0, 0.96, 0]} material={materials.gold} castShadow>
          <sphereGeometry args={[0.26, 12, 10]} />
        </mesh>
      </group>

      {/* Sandstone Garden Benches & Mughal Lantern Bollards along Promenade */}
      {[-3.8, 3.8].map((bx, bi) =>
        [1.5, 17.5, 27.5].map((bz, bzi) => (
          <group key={`bench-${bi}-${bzi}`} position={[bx, 0.05, bz]}>
            <mesh position={[0, 0.28, 0]} material={materials.marbleBright} castShadow receiveShadow>
              <boxGeometry args={[0.62, 0.12, 1.85]} />
            </mesh>
            <mesh position={[0, 0.12, -0.7]} material={materials.sandstoneDark} castShadow>
              <boxGeometry args={[0.52, 0.24, 0.18]} />
            </mesh>
            <mesh position={[0, 0.12, 0.7]} material={materials.sandstoneDark} castShadow>
              <boxGeometry args={[0.52, 0.24, 0.18]} />
            </mesh>
          </group>
        )),
      )}

      {/* ===================== RED SANDSTONE FORECOURT ===================== */}
      <mesh position={[0, 0.3, -29.2]} material={materials.sandstone} receiveShadow castShadow>
        <boxGeometry args={[92, 0.6, 37.5]} />
      </mesh>
      <mesh position={[0, 0.15, -9.8]} material={materials.sandstoneDark} receiveShadow>
        <boxGeometry args={[14.4, 0.3, 1.5]} />
      </mesh>

      {/* ===================== WHITE MARBLE PLINTH & GRAND STAIRCASE ===================== */}
      <group>
        <mesh position={[0, 1.5, -28]} material={materials.marble} receiveShadow castShadow>
          <boxGeometry args={[36, 1.8, 36]} />
        </mesh>
        <mesh position={[0, 2.38, -28]} material={materials.marbleInlay} receiveShadow>
          <boxGeometry args={[36.4, 0.14, 36.4]} />
        </mesh>

        {/* Grand Front Staircase */}
        {Array.from({ length: 10 }).map((_, idx) => {
          const t = idx / 9;
          const stepY = 0.65 + t * 1.65;
          const stepZ = -5.4 - t * 4.5;
          return (
            <mesh
              key={idx}
              position={[0, stepY / 2 + 0.3, stepZ]}
              material={materials.marbleBright}
              receiveShadow
              castShadow
            >
              <boxGeometry args={[8.4, stepY - 0.3, 0.62]} />
            </mesh>
          );
        })}
        <mesh position={[-4.5, 1.45, -7.7]} material={materials.marble} castShadow receiveShadow>
          <boxGeometry args={[0.6, 1.9, 5.1]} />
        </mesh>
        <mesh position={[4.5, 1.45, -7.7]} material={materials.marble} castShadow receiveShadow>
          <boxGeometry args={[0.6, 1.9, 5.1]} />
        </mesh>

        {/* Front-Left Intact Jali Balustrade */}
        <group position={[-6.2, 2.4, -10.35]}>
          <ArchitecturalPieceMesh pieceId="plinth-balustrade" mode="solid" />
        </group>

        {/* Front-Right Restorable Jali Balustrade */}
        {rewindingSections['plinth-balustrade'] ? (
          <group position={[6.2, 2.4, -10.35]}>
            <RewindingSectionVisual
              pieceId="plinth-balustrade"
              startMs={rewindingSections['plinth-balustrade']!}
            />
          </group>
        ) : intactSections['plinth-balustrade'] ? (
          <group position={[6.2, 2.4, -10.35]}>
            <ArchitecturalPieceMesh pieceId="plinth-balustrade" mode="solid" />
          </group>
        ) : (
          <group position={[6.2, 2.4, -10.35]}>
            {/* Visible chipped/fractured masonry scar */}
            <mesh position={[-1.4, 0.14, 0]} material={materials.damagedCore}>
              <boxGeometry args={[1.1, 0.28, 0.32]} />
            </mesh>
            <mesh position={[1.2, 0.18, 0.05]} rotation={[0.1, 0.2, 0.15]} material={materials.damagedCore}>
              <dodecahedronGeometry args={[0.25, 0]} />
            </mesh>
            {activeSlotId !== 'plinth-balustrade' && (
              <ArchitecturalPieceMesh pieceId="plinth-balustrade" mode="ghost" />
            )}
          </group>
        )}
      </group>

      {/* ===================== MAIN CHAMFERED OCTAGONAL MAUSOLEUM ===================== */}
      <group position={[0, 2.4, -28]}>
        {/* Sculpted Chamfered Octagonal Marble Core */}
        <mesh geometry={mausoleumBodyGeo} material={materials.marble} castShadow receiveShadow />

        {/* Carved Dado Relief Band & Pietra Dura Cornice around Plinth Base */}
        <mesh position={[0, 1.05, 0]} material={materials.marblePanel} receiveShadow>
          <boxGeometry args={[21.18, 1.9, 21.18]} />
        </mesh>
        <mesh position={[0, 0.35, 0]} material={materials.marbleFrieze} receiveShadow>
          <boxGeometry args={[21.35, 0.55, 21.35]} />
        </mesh>

        {/* 4 Great Pishtaq Iwans with True Pointed Mughal Ogee Arches */}
        {[
          { pos: [0, 0, 10.65] as [number, number, number], rotY: 0, isFront: true },
          { pos: [0, 0, -10.65] as [number, number, number], rotY: Math.PI, isFront: false },
          { pos: [10.65, 0, 0] as [number, number, number], rotY: Math.PI / 2, isFront: false },
          { pos: [-10.65, 0, 0] as [number, number, number], rotY: -Math.PI / 2, isFront: false },
        ].map((iwan, idx) => (
          <group key={idx} position={iwan.pos} rotation={[0, iwan.rotY, 0]}>
            {/* Sculpted Pointed Ogee Arch Wall */}
            <mesh geometry={mainPishtaqGeo} material={materials.marbleBright} castShadow receiveShadow />
            {/* Deep Vaulted Sanctuary Alcove behind the Arch */}
            <mesh position={[0, 5.4, -0.58]} material={materials.archShadow}>
              <boxGeometry args={[5.7, 10.7, 0.35]} />
            </mesh>
            {/* Inner Sanctuary Pierced Jali Doorway */}
            <mesh position={[0, 2.2, -0.35]} material={materials.jali}>
              <boxGeometry args={[2.5, 4.4, 0.18]} />
            </mesh>
            {/* Flanking Slender Guldasta Pinnacles */}
            {[-4.6, 4.6].map((gx, gi) => (
              <group key={gi} position={[gx, 0, 0.3]}>
                <mesh position={[0, 6.2, 0]} material={materials.marbleBright} castShadow>
                  <cylinderGeometry args={[0.16, 0.22, 12.6, 10]} />
                </mesh>
                <mesh position={[0, 12.7, 0]} material={materials.gold} castShadow>
                  <octahedronGeometry args={[0.24, 1]} />
                </mesh>
              </group>
            ))}

            {/* Crown Section (Front is restorable with UNDO rewind support!) */}
            {iwan.isFront && rewindingSections['front-pishtaq-arch'] ? (
              <group position={[0, 12.7, 0.1]}>
                <RewindingSectionVisual
                  pieceId="front-pishtaq-arch"
                  startMs={rewindingSections['front-pishtaq-arch']!}
                />
              </group>
            ) : (!iwan.isFront || intactSections['front-pishtaq-arch']) ? (
              <group position={[0, 12.7, 0.1]}>
                <ArchitecturalPieceMesh pieceId="front-pishtaq-arch" mode="solid" />
              </group>
            ) : (
              <group position={[0, 12.7, 0.1]}>
                {/* Visible damaged masonry scar on top of front Pishtaq */}
                <mesh position={[-1.8, -0.15, -0.1]} material={materials.damagedCore}>
                  <boxGeometry args={[3.2, 0.5, 0.7]} />
                </mesh>
                <mesh position={[1.9, -0.2, -0.1]} material={materials.damagedCore}>
                  <boxGeometry args={[2.8, 0.45, 0.65]} />
                </mesh>
                {activeSlotId !== 'front-pishtaq-arch' && (
                  <ArchitecturalPieceMesh pieceId="front-pishtaq-arch" mode="ghost" />
                )}
              </group>
            )}
          </group>
        ))}

        {/* 4 Chamfered Corner Double-Stacked Pointed Arch Niches + Corner Guldastas */}
        {[
          { pos: [8.95, 0, 8.95] as [number, number, number], rotY: Math.PI / 4 },
          { pos: [-8.95, 0, 8.95] as [number, number, number], rotY: -Math.PI / 4 },
          { pos: [8.95, 0, -8.95] as [number, number, number], rotY: (3 * Math.PI) / 4 },
          { pos: [-8.95, 0, -8.95] as [number, number, number], rotY: (-3 * Math.PI) / 4 },
        ].map((corner, cIdx) => (
          <group key={`corner-${cIdx}`} position={corner.pos} rotation={[0, corner.rotY, 0]}>
            <mesh position={[0, 1.2, 0]} geometry={sideNicheArchGeo} material={materials.marble} castShadow />
            <mesh position={[0, 3.0, -0.24]} material={materials.archShadow}>
              <boxGeometry args={[1.6, 3.5, 0.2]} />
            </mesh>
            <mesh position={[0, 6.5, 0]} geometry={sideNicheArchGeo} material={materials.marble} castShadow />
            <mesh position={[0, 8.3, -0.24]} material={materials.archShadow}>
              <boxGeometry args={[1.6, 3.5, 0.2]} />
            </mesh>
            <mesh position={[0, 13.1, 0.1]} material={materials.marbleBright} castShadow>
              <cylinderGeometry args={[0.14, 0.18, 1.5, 8]} />
            </mesh>
            <mesh position={[0, 14.0, 0.1]} material={materials.gold} castShadow>
              <sphereGeometry args={[0.16, 10, 8]} />
            </mesh>
          </group>
        ))}

        {/* Double-Stacked Pointed Mughal Arch Niches on Front, Back & Side Flanks */}
        {[
          { pos: [0, 0, 10.52] as [number, number, number], rotY: 0 },
          { pos: [0, 0, -10.52] as [number, number, number], rotY: Math.PI },
          { pos: [10.52, 0, 0] as [number, number, number], rotY: Math.PI / 2 },
          { pos: [-10.52, 0, 0] as [number, number, number], rotY: -Math.PI / 2 },
        ].map((side, sIdx) => (
          <group key={sIdx} position={side.pos} rotation={[0, side.rotY, 0]}>
            {[-6.4, 6.4].map((nx, i) => (
              <group key={i} position={[nx, 0, 0]}>
                {/* Lower recessed niche */}
                <mesh position={[0, 1.2, 0]} geometry={sideNicheArchGeo} material={materials.marble} castShadow />
                <mesh position={[0, 3.0, -0.24]} material={materials.archShadow}>
                  <boxGeometry args={[1.6, 3.5, 0.2]} />
                </mesh>
                {/* Upper recessed niche */}
                <mesh position={[0, 6.5, 0]} geometry={sideNicheArchGeo} material={materials.marble} castShadow />
                <mesh position={[0, 8.3, -0.24]} material={materials.archShadow}>
                  <boxGeometry args={[1.6, 3.5, 0.2]} />
                </mesh>
              </group>
            ))}
          </group>
        ))}

        {/* Roof Terrace Coping Parapet */}
        <mesh position={[0, 12.65, 10.3]} material={materials.marbleBright} castShadow>
          <boxGeometry args={[20.8, 0.5, 0.45]} />
        </mesh>
        <mesh position={[0, 12.65, -10.3]} material={materials.marbleBright} castShadow>
          <boxGeometry args={[20.8, 0.5, 0.45]} />
        </mesh>
        <mesh position={[-10.3, 12.65, 0]} material={materials.marbleBright} castShadow>
          <boxGeometry args={[0.45, 0.5, 20.8]} />
        </mesh>

        {/* Central Dome Drum + Calligraphic Pietra Dura Frieze Band */}
        <mesh position={[0, 14.1, 0]} material={materials.marblePanel} castShadow receiveShadow>
          <cylinderGeometry args={[6.12, 6.38, 3.6, 36]} />
        </mesh>
        <mesh position={[0, 15.6, 0]} material={materials.marbleFrieze} castShadow>
          <cylinderGeometry args={[6.28, 6.22, 0.55, 36]} />
        </mesh>

        {/* Luminous Great Onion Dome */}
        <mesh position={[0, 15.75, 0]} geometry={mainDomeGeo} material={materials.marbleBright} castShadow receiveShadow />

        {/* Central Dome Kalash Finial (Intact, Rewinding UNDO, or Fractured Apex Scar) */}
        {rewindingSections['main-finial'] ? (
          <group position={[0, 24.7, 0]}>
            <RewindingSectionVisual
              pieceId="main-finial"
              startMs={rewindingSections['main-finial']!}
            />
          </group>
        ) : intactSections['main-finial'] ? (
          <group position={[0, 24.7, 0]}>
            <ArchitecturalPieceMesh pieceId="main-finial" mode="solid" />
          </group>
        ) : (
          <group position={[0, 24.7, 0]}>
            <mesh position={[0, 0.15, 0]} material={materials.damagedCore}>
              <cylinderGeometry args={[0.85, 1.15, 0.35, 12]} />
            </mesh>
            {activeSlotId !== 'main-finial' && (
              <ArchitecturalPieceMesh pieceId="main-finial" mode="ghost" />
            )}
          </group>
        )}
      </group>

      {/* ===================== 4 ROOF CHHATRI PAVILIONS ===================== */}
      {roofChhatris.map((ch, idx) => {
        const isSw = idx === 1;
        return (
          <group key={idx} position={ch.pos}>
            {isSw && rewindingSections['sw-chhatri-dome'] ? (
              <RewindingSectionVisual
                pieceId="sw-chhatri-dome"
                startMs={rewindingSections['sw-chhatri-dome']!}
              />
            ) : ch.intact ? (
              <ArchitecturalPieceMesh pieceId="sw-chhatri-dome" mode="solid" />
            ) : (
              <>
                <mesh position={[0, 0.16, 0]} material={materials.damagedCore}>
                  <cylinderGeometry args={[2.0, 2.25, 0.32, 8]} />
                </mesh>
                {activeSlotId !== 'sw-chhatri-dome' && (
                  <ArchitecturalPieceMesh pieceId="sw-chhatri-dome" mode="ghost" />
                )}
              </>
            )}
          </group>
        );
      })}

      {/* ===================== 4 TAPERING OCTAGONAL MINARETS ===================== */}
      {minarets.map((m, idx) => (
        <group key={idx} position={m.pos}>
          <mesh position={[0, 0.5, 0]} material={materials.marbleFrieze} castShadow receiveShadow>
            <cylinderGeometry args={[2.12, 2.38, 1.0, 8]} />
          </mesh>
          <mesh position={[0, 4.1, 0]} material={materials.marble} castShadow receiveShadow>
            <cylinderGeometry args={[1.66, 1.92, 6.4, 8]} />
          </mesh>
          {/* Corbelled Balcony 1 */}
          <mesh position={[0, 7.15, 0]} material={materials.marbleFrieze} castShadow>
            <cylinderGeometry args={[2.05, 1.66, 0.45, 8]} />
          </mesh>
          <mesh position={[0, 7.55, 0]} material={materials.jali} castShadow>
            <cylinderGeometry args={[2.02, 2.02, 0.42, 8, 1, true]} />
          </mesh>
          <mesh position={[0, 10.6, 0]} material={materials.marble} castShadow receiveShadow>
            <cylinderGeometry args={[1.44, 1.64, 6.2, 8]} />
          </mesh>
          {/* Corbelled Balcony 2 */}
          <mesh position={[0, 13.55, 0]} material={materials.marbleFrieze} castShadow>
            <cylinderGeometry args={[1.86, 1.44, 0.45, 8]} />
          </mesh>
          <mesh position={[0, 13.95, 0]} material={materials.jali} castShadow>
            <cylinderGeometry args={[1.84, 1.84, 0.4, 8, 1, true]} />
          </mesh>
          <mesh position={[0, 16.4, 0]} material={materials.marbleBright} castShadow receiveShadow>
            <cylinderGeometry args={[1.3, 1.42, 5.0, 8]} />
          </mesh>
          {/* Top Cupola, UNDO Rewind, or Damaged Minaret Crown */}
          {idx === 0 && rewindingSections['ne-minaret-cupola'] ? (
            <group position={[0, 19.0, 0]}>
              <RewindingSectionVisual
                pieceId="ne-minaret-cupola"
                startMs={rewindingSections['ne-minaret-cupola']!}
              />
            </group>
          ) : m.hasIntactCupola ? (
            <group position={[0, 19.0, 0]}>
              <ArchitecturalPieceMesh pieceId="ne-minaret-cupola" mode="solid" />
            </group>
          ) : (
            <group position={[0, 19.0, 0]}>
              <mesh position={[0, 0.14, 0]} material={materials.damagedCore}>
                <cylinderGeometry args={[1.45, 1.65, 0.28, 8]} />
              </mesh>
              {activeSlotId !== 'ne-minaret-cupola' && (
                <ArchitecturalPieceMesh pieceId="ne-minaret-cupola" mode="ghost" />
              )}
            </group>
          )}
        </group>
      ))}

      {/* ===================== RESTORATION TIMBER SCAFFOLDING STAIRWAY ===================== */}
      <group>
        <mesh
          position={[12.8, 5.45, -22.5]}
          rotation={[Math.atan2(6.2, 12.0), 0, 0]}
          material={materials.timber}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[3.2, 0.22, 13.6]} />
        </mesh>
        <mesh position={[12.7, 8.5, -30.2]} material={materials.timber} castShadow receiveShadow>
          <boxGeometry args={[3.6, 0.25, 3.6]} />
        </mesh>
        <mesh
          position={[11.4, 11.65, -24.0]}
          rotation={[-Math.atan2(6.2, 9.0), 0, 0]}
          material={materials.timber}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[2.2, 0.22, 11.0]} />
        </mesh>
        <mesh position={[10.8, 14.7, -20.2]} material={materials.timber} castShadow receiveShadow>
          <boxGeometry args={[3.2, 0.25, 3.4]} />
        </mesh>
        {[
          [14.3, -17.0],
          [14.3, -23.0],
          [14.3, -28.8],
          [14.3, -31.8],
          [11.3, -31.8],
          [11.3, -17.0],
        ].map(([sx, sz], i) => (
          <mesh key={i} position={[sx, 8.6, sz]} material={materials.timber} castShadow>
            <cylinderGeometry args={[0.14, 0.16, 12.6, 8]} />
          </mesh>
        ))}
      </group>

      {/* ===================== MOSQUE (WEST) & JAWAB (EAST) WITH POINTED ARCHES ===================== */}
      {[-38, 38].map((sx, sideIdx) => (
        <group
          key={sideIdx}
          position={[sx, 0.6, -28]}
          rotation={[0, sideIdx === 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
        >
          <mesh position={[0, 4.5, -0.6]} material={materials.sandstone} castShadow receiveShadow>
            <boxGeometry args={[22, 9, 8.4]} />
          </mesh>
          {/* Central Pointed Mughal Pishtaq Arch */}
          <mesh position={[0, 0, 4.15]} geometry={mosqueCentralArchGeo} material={materials.sandstone} castShadow receiveShadow />
          <mesh position={[0, 3.8, 3.55]} material={materials.archShadow}>
            <boxGeometry args={[5.0, 7.2, 0.3]} />
          </mesh>
          {/* Flanking Arch Bays */}
          {[-7.2, 7.2].map((fx, fi) => (
            <group key={fi} position={[fx, 0, 3.9]}>
              <mesh position={[0, 1.4, 0]} geometry={sideNicheArchGeo} material={materials.sandstone} scale={[1.8, 1.65, 1.2]} castShadow />
              <mesh position={[0, 3.2, -0.35]} material={materials.archShadow}>
                <boxGeometry args={[3.0, 5.2, 0.25]} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 9.2, 0]} material={materials.marbleBright} castShadow>
            <boxGeometry args={[22.4, 0.45, 9.8]} />
          </mesh>
          <mesh position={[0, 9.35, 0]} geometry={sideDomeGeo} material={materials.marbleBright} scale={[1.28, 1.28, 1.28]} castShadow />
          <mesh position={[-6.5, 9.35, 0]} geometry={sideDomeGeo} material={materials.marbleBright} scale={[0.85, 0.85, 0.85]} castShadow />
          <mesh position={[6.5, 9.35, 0]} geometry={sideDomeGeo} material={materials.marbleBright} scale={[0.85, 0.85, 0.85]} castShadow />
        </group>
      ))}

      {/* ===================== DARWAZA-I-RAUZA (GREAT SOUTHERN GATE) ===================== */}
      <group position={[0, 0, 42]}>
        <mesh position={[-9.2, 5.5, 0]} material={materials.sandstone} castShadow receiveShadow>
          <boxGeometry args={[9.6, 11.2, 5.8]} />
        </mesh>
        <mesh position={[9.2, 5.5, 0]} material={materials.sandstone} castShadow receiveShadow>
          <boxGeometry args={[9.6, 11.2, 5.8]} />
        </mesh>
        {/* Pointed Arch Portal Bridge */}
        <mesh position={[0, 0, 0]} geometry={gateCentralArchGeo} material={materials.sandstone} castShadow receiveShadow />
        <mesh position={[0, 11.45, 0]} material={materials.marbleBright} castShadow>
          <boxGeometry args={[28.4, 0.45, 6.2]} />
        </mesh>
        {[-7, -3.5, 0, 3.5, 7].map((cx, i) => (
          <mesh key={i} position={[cx, 11.7, 0]} geometry={sideDomeGeo} material={materials.marbleBright} scale={[0.38, 0.42, 0.38]} castShadow />
        ))}
      </group>

      {/* Perimeter Red Sandstone Garden Walls */}
      <mesh position={[-53, 2.5, -3]} material={materials.sandstoneDark} receiveShadow>
        <boxGeometry args={[2, 5, 104]} />
      </mesh>
      <mesh position={[53, 2.5, -3]} material={materials.sandstoneDark} receiveShadow>
        <boxGeometry args={[2, 5, 104]} />
      </mesh>
      <mesh position={[0, 2.5, -55]} material={materials.sandstoneDark} receiveShadow>
        <boxGeometry args={[108, 5, 2]} />
      </mesh>
      <mesh position={[-33, 2.5, 48]} material={materials.sandstoneDark} receiveShadow>
        <boxGeometry args={[42, 5, 2]} />
      </mesh>
      <mesh position={[33, 2.5, 48]} material={materials.sandstoneDark} receiveShadow>
        <boxGeometry args={[42, 5, 2]} />
      </mesh>

      {/* ===================== REALISTIC BOTANICAL TREES & HEDGES ===================== */}
      {/* Organic Mughal Cypresses (5 clustered irregular foliage lobes — zero cones!) */}
      <instancedMesh ref={cypressTrunkRef} args={[undefined, undefined, cypressData.length]} castShadow>
        <cylinderGeometry args={[0.14, 0.24, 2.0, 8]} />
        <meshStandardMaterial color="#513825" roughness={0.92} />
      </instancedMesh>
      {[0, 1, 2, 3, 4].map((lIdx) => (
        <instancedMesh
          key={`cy-${lIdx}`}
          ref={(el) => {
            cypressCrownRefs.current[lIdx] = el;
          }}
          args={[undefined, undefined, cypressData.length]}
          castShadow
          receiveShadow
        >
          <icosahedronGeometry args={[1, 1]} />
          <meshStandardMaterial roughness={0.88} />
        </instancedMesh>
      ))}

      {/* Spreading Garden & Perimeter Shade Trees */}
      <instancedMesh ref={shadeTrunkRef} args={[undefined, undefined, shadeTreeData.length]} castShadow>
        <cylinderGeometry args={[0.24, 0.42, 3.6, 8]} />
        <meshStandardMaterial color="#583c26" roughness={0.92} />
      </instancedMesh>
      {[0, 1, 2, 3].map((lIdx) => (
        <instancedMesh
          key={`sh-${lIdx}`}
          ref={(el) => {
            shadeCanopyRefs.current[lIdx] = el;
          }}
          args={[undefined, undefined, shadeTreeData.length]}
          castShadow
          receiveShadow
        >
          <dodecahedronGeometry args={[1, 1]} />
          <meshStandardMaterial roughness={0.86} />
        </instancedMesh>
      ))}

      {/* Rounded Mughal Parterre Hedges & Organic Flowering Shrubs */}
      <instancedMesh ref={hedgeRef} args={[undefined, undefined, 8]} receiveShadow castShadow>
        <capsuleGeometry args={[1, 2, 6, 10]} />
        <meshStandardMaterial color="#2f5a2b" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={shrubFoliageRef} args={[undefined, undefined, shrubPositions.length]} receiveShadow castShadow>
        <dodecahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color="#3c6e34" roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={flowerBlossomRef} args={[undefined, undefined, shrubPositions.length]} receiveShadow>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial roughness={0.82} />
      </instancedMesh>

      {/* ===================== FALLEN ARCHITECTURAL DEBRIS PIECES ===================== */}
      {showMissionMarkers &&
        RESTORATION_SECTIONS.map((sec) => {
          if (!visibleDebris[sec.id] || activeSlotId === sec.id) return null;
          const isNearby = nearbyTarget?.type === 'debris' && nearbyTarget.id === sec.id;
          return (
            <group
              key={sec.id}
              position={sec.debrisPosition}
              onClick={(e) => {
                e.stopPropagation();
                onInteractDebris?.(sec.id);
              }}
            >
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
                <ringGeometry args={[1.6, 2.05, 32]} />
                <meshBasicMaterial
                  color={isNearby ? '#fbbf24' : '#f59e0b'}
                  transparent
                  opacity={isNearby ? 0.92 : 0.55}
                  side={THREE.DoubleSide}
                />
              </mesh>
              <group rotation={[0.18, sec.debrisYaw, 0.14]} scale={[0.72, 0.72, 0.72]}>
                <ArchitecturalPieceMesh pieceId={sec.id} mode="solid" />
              </group>
            </group>
          );
        })}

      {/* ===================== RESTORATION SLOT BEACONS ===================== */}
      {showMissionMarkers &&
        RESTORATION_SECTIONS.map((sec, idx) => {
          if (intactSections[sec.id] || activeSlotId === sec.id) return null;
          const isNearby = nearbyTarget?.type === 'beacon' && nearbyTarget.id === sec.id;
          return (
            <group
              key={sec.id}
              position={sec.beaconPosition}
              onClick={(e) => {
                e.stopPropagation();
                onInteractBeacon?.(sec.id);
              }}
            >
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
                <ringGeometry args={[1.15, 1.5, 28]} />
                <meshBasicMaterial
                  color={isNearby ? '#38bdf8' : '#0ea5e9'}
                  transparent
                  opacity={isNearby ? 0.95 : 0.6}
                  side={THREE.DoubleSide}
                />
              </mesh>
              <mesh
                ref={(el) => {
                  beaconRefs.current[idx] = el;
                }}
                position={[0, 1.25, 0]}
              >
                <octahedronGeometry args={[0.38, 0]} />
                <meshStandardMaterial
                  color={isNearby ? '#7dd3fc' : '#38bdf8'}
                  emissive="#0284c7"
                  emissiveIntensity={isNearby ? 1.2 : 0.7}
                />
              </mesh>
            </group>
          );
        })}

      {/* ===================== COLLECTIBLE MUGHAL MARBLE ROSETTES ===================== */}
      {showMissionMarkers &&
        GARDEN_RELICS.map((relic, idx) => {
          if (collectedRelics[relic.id]) return null;
          return (
            <group key={relic.id}>
              <mesh
                position={[relic.position[0], relic.position[1] + 0.25, relic.position[2]]}
                material={materials.sandstoneDark}
                castShadow
              >
                <cylinderGeometry args={[0.45, 0.55, 0.5, 12]} />
              </mesh>
              <group
                ref={(el) => {
                  relicGroupRefs.current[idx] = el;
                }}
                position={[relic.position[0], relic.position[1] + 0.95, relic.position[2]]}
              >
                <mesh material={materials.gold} castShadow>
                  <octahedronGeometry args={[0.35, 0]} />
                </mesh>
                <mesh rotation={[Math.PI / 2, 0, 0]} material={materials.gold}>
                  <torusGeometry args={[0.48, 0.06, 10, 24]} />
                </mesh>
              </group>
            </group>
          );
        })}
    </group>
  );
};
