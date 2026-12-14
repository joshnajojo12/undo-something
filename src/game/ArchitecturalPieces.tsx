import React, { useMemo } from 'react';
import * as THREE from 'three';
import { PieceId } from './types';
import { getWorldTextures } from './textures';

interface ArchitecturalPieceMeshProps {
  pieceId: PieceId;
  mode?: 'solid' | 'ghost' | 'carried';
}

/**
 * Shared sculpted architectural 3D models for all 5 restorable Taj Mahal sections.
 * Built with beveled ExtrudeGeometry ogee arches, LatheGeometry turned columns/domes/finials,
 * and calibrated PBR marble + gilded bronze materials.
 */
export const ArchitecturalPieceMesh: React.FC<ArchitecturalPieceMeshProps> = ({
  pieceId,
  mode = 'solid',
}) => {
  const textures = useMemo(() => getWorldTextures(), []);

  const materials = useMemo(() => {
    if (mode === 'ghost') {
      return {
        marble: new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          emissive: '#0284c7',
          emissiveIntensity: 0.7,
          transparent: true,
          opacity: 0.36,
          roughness: 0.4,
          depthWrite: false,
        }),
        inlay: new THREE.MeshStandardMaterial({
          color: '#7dd3fc',
          emissive: '#0ea5e9',
          emissiveIntensity: 0.55,
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
        }),
        gold: new THREE.MeshStandardMaterial({
          color: '#fbbf24',
          emissive: '#d97706',
          emissiveIntensity: 0.65,
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
        }),
        jali: new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
        }),
      };
    }

    return {
      marble: new THREE.MeshPhysicalMaterial({
        map: textures.marble,
        normalMap: textures.marbleNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: textures.marbleRoughness,
        color: '#faf4ea',
        roughness: 0.3,
        metalness: 0.03,
        clearcoat: 0.22,
        clearcoatRoughness: 0.35,
      }),
      inlay: new THREE.MeshPhysicalMaterial({
        map: textures.marbleInlay,
        normalMap: textures.marbleNormal,
        normalScale: new THREE.Vector2(0.35, 0.35),
        color: '#f4ece0',
        roughness: 0.28,
        metalness: 0.06,
        clearcoat: 0.25,
      }),
      gold: new THREE.MeshStandardMaterial({
        color: '#e0b34c',
        roughness: 0.2,
        metalness: 0.9,
      }),
      jali: new THREE.MeshStandardMaterial({
        map: textures.jali,
        alphaMap: textures.jaliAlpha,
        alphaTest: 0.35,
        color: '#f2eadc',
        roughness: 0.45,
        side: THREE.DoubleSide,
      }),
    };
  }, [mode, textures]);

  // Pointed Mughal Ogee Arch Spandrel (ExtrudeGeometry) for Pishtaq Crown
  const pishtaqArchGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-4.1, -0.7);
    shape.lineTo(-2.75, -0.7);
    // Right-to-left pointed Mughal ogee curve
    shape.bezierCurveTo(-2.75, 0.55, -1.35, 0.95, 0, 1.45);
    shape.bezierCurveTo(1.35, 0.95, 2.75, 0.55, 2.75, -0.7);
    shape.lineTo(4.1, -0.7);
    shape.lineTo(4.1, 2.35);
    shape.lineTo(-4.1, 2.35);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.78,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2,
      curveSegments: 18,
    });
    geo.translate(0, 0, -0.39);
    const uv = geo.attributes.uv;
    if (uv) {
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * 0.12, uv.getY(i) * 0.12);
      }
      uv.needsUpdate = true;
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  // Turned Mughal Baluster Column (LatheGeometry)
  const columnGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.2, 0.0),
      new THREE.Vector2(0.2, 0.14),
      new THREE.Vector2(0.14, 0.24),
      new THREE.Vector2(0.12, 1.45),
      new THREE.Vector2(0.17, 1.62),
      new THREE.Vector2(0.21, 1.72),
      new THREE.Vector2(0.0, 1.75),
    ];
    return new THREE.LatheGeometry(pts, 14);
  }, []);

  // Curved Chhajja Eave Canopy (LatheGeometry)
  const chhajjaGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(1.15, 0.24),
      new THREE.Vector2(1.48, 0.22),
      new THREE.Vector2(1.96, 0.0),
      new THREE.Vector2(1.92, -0.07),
      new THREE.Vector2(1.42, 0.14),
      new THREE.Vector2(1.15, 0.14),
    ];
    return new THREE.LatheGeometry(pts, 8);
  }, []);

  // Lotus-collar Onion Dome (LatheGeometry)
  const onionDomeGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(1.36, 0.06),
      new THREE.Vector2(1.56, 0.56),
      new THREE.Vector2(1.42, 1.15),
      new THREE.Vector2(0.92, 1.72),
      new THREE.Vector2(0.32, 2.08),
      new THREE.Vector2(0.0, 2.26),
    ];
    return new THREE.LatheGeometry(pts, 28);
  }, []);

  // Turned Lotus Newel Post Finial
  const postFinialGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.14, 0.02),
      new THREE.Vector2(0.18, 0.12),
      new THREE.Vector2(0.13, 0.24),
      new THREE.Vector2(0.05, 0.34),
      new THREE.Vector2(0.0, 0.42),
    ];
    return new THREE.LatheGeometry(pts, 14);
  }, []);

  // Ornate Kalash & Crescent Finial
  const finialGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.88, 0.1),
      new THREE.Vector2(0.42, 0.52),
      new THREE.Vector2(0.58, 0.94),
      new THREE.Vector2(0.2, 1.32),
      new THREE.Vector2(0.45, 1.78),
      new THREE.Vector2(0.16, 2.22),
      new THREE.Vector2(0.34, 2.74),
      new THREE.Vector2(0.09, 3.24),
      new THREE.Vector2(0.055, 4.45),
      new THREE.Vector2(0.0, 4.92),
    ];
    return new THREE.LatheGeometry(pts, 24);
  }, []);

  // Inverted Lotus-Petal Cap beneath finials
  const lotusCapGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(1.48, 0.02),
      new THREE.Vector2(1.22, 0.18),
      new THREE.Vector2(0.84, 0.34),
      new THREE.Vector2(0.0, 0.38),
    ];
    return new THREE.LatheGeometry(pts, 16);
  }, []);

  if (pieceId === 'plinth-balustrade') {
    return (
      <group>
        {/* Molded marble base & coping rails */}
        <mesh position={[0, 0.12, 0]} material={materials.marble} castShadow receiveShadow>
          <boxGeometry args={[4.45, 0.24, 0.38]} />
        </mesh>
        <mesh position={[0, 1.08, 0]} material={materials.marble} castShadow receiveShadow>
          <boxGeometry args={[4.55, 0.16, 0.42]} />
        </mesh>
        {/* Pierced marble Jali lattice panels */}
        <mesh position={[-1.02, 0.62, 0]} material={materials.jali} castShadow receiveShadow>
          <boxGeometry args={[1.76, 0.78, 0.12]} />
        </mesh>
        <mesh position={[1.02, 0.62, 0]} material={materials.jali} castShadow receiveShadow>
          <boxGeometry args={[1.76, 0.78, 0.12]} />
        </mesh>
        {/* Three carved lotus posts */}
        {[-2.05, 0, 2.05].map((px, i) => (
          <group key={i} position={[px, 0, 0]}>
            <mesh position={[0, 0.65, 0]} material={materials.inlay} castShadow>
              <boxGeometry args={[0.36, 1.3, 0.4]} />
            </mesh>
            <mesh position={[0, 1.3, 0]} geometry={postFinialGeo} material={materials.marble} castShadow />
          </group>
        ))}
      </group>
    );
  }

  if (pieceId === 'front-pishtaq-arch') {
    return (
      <group>
        {/* Sculpted Pointed Ogee Arch Spandrel */}
        <mesh position={[0, 0.1, 0]} geometry={pishtaqArchGeo} material={materials.inlay} castShadow receiveShadow />
        {/* Beveled upper calligraphic cornice */}
        <mesh position={[0, 2.62, 0]} material={materials.marble} castShadow>
          <boxGeometry args={[8.75, 0.34, 1.05]} />
        </mesh>
        {/* Carved lotus merlon crenellations */}
        {[-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6].map((mx, i) => (
          <mesh
            key={i}
            position={[mx, 2.8, 0.1]}
            geometry={postFinialGeo}
            material={materials.marble}
            scale={[1.15, 1.15, 1.15]}
            castShadow
          />
        ))}
        {/* Flanking Guldasta slender pinnacles */}
        {[-4.2, 4.2].map((gx, i) => (
          <group key={i} position={[gx, 0.4, 0.15]}>
            <mesh position={[0, 1.35, 0]} material={materials.marble} castShadow>
              <cylinderGeometry args={[0.18, 0.24, 3.9, 10]} />
            </mesh>
            <mesh position={[0, 3.3, 0]} geometry={postFinialGeo} material={materials.gold} scale={[1.3, 1.3, 1.3]} castShadow />
          </group>
        ))}
        {/* Central apex floral keystone */}
        <mesh position={[0, 1.52, 0.42]} material={materials.gold} castShadow>
          <octahedronGeometry args={[0.32, 1]} />
        </mesh>
      </group>
    );
  }

  if (pieceId === 'ne-minaret-cupola') {
    const colAngles = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i * Math.PI) / 4);
    return (
      <group>
        <mesh position={[0, 0.16, 0]} material={materials.marble} castShadow receiveShadow>
          <cylinderGeometry args={[1.65, 1.78, 0.32, 8]} />
        </mesh>
        {colAngles.map((ang, i) => (
          <mesh
            key={i}
            position={[Math.cos(ang) * 1.24, 0.3, Math.sin(ang) * 1.24]}
            geometry={columnGeo}
            material={materials.marble}
            scale={[0.85, 1.0, 0.85]}
            castShadow
          />
        ))}
        <mesh position={[0, 2.02, 0]} geometry={chhajjaGeo} material={materials.inlay} castShadow />
        <mesh position={[0, 2.24, 0]} material={materials.inlay} castShadow>
          <cylinderGeometry args={[1.32, 1.48, 0.32, 8]} />
        </mesh>
        <mesh
          position={[0, 2.38, 0]}
          geometry={onionDomeGeo}
          material={materials.marble}
          scale={[0.86, 0.84, 0.86]}
          castShadow
        />
        <mesh position={[0, 4.24, 0]} geometry={postFinialGeo} material={materials.gold} scale={[1.3, 2.1, 1.3]} castShadow />
      </group>
    );
  }

  if (pieceId === 'sw-chhatri-dome') {
    const colAngles = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i * Math.PI) / 4);
    return (
      <group>
        <mesh position={[0, 0.2, 0]} material={materials.marble} castShadow receiveShadow>
          <cylinderGeometry args={[2.18, 2.35, 0.4, 8]} />
        </mesh>
        {colAngles.map((ang, i) => (
          <mesh
            key={i}
            position={[Math.cos(ang) * 1.7, 0.38, Math.sin(ang) * 1.7]}
            geometry={columnGeo}
            material={materials.marble}
            scale={[1.05, 1.38, 1.05]}
            castShadow
          />
        ))}
        <mesh position={[0, 2.74, 0]} geometry={chhajjaGeo} material={materials.inlay} scale={[1.32, 1.2, 1.32]} castShadow />
        <mesh position={[0, 3.02, 0]} material={materials.inlay} castShadow>
          <cylinderGeometry args={[1.76, 1.98, 0.36, 8]} />
        </mesh>
        <mesh
          position={[0, 3.18, 0]}
          geometry={onionDomeGeo}
          material={materials.marble}
          scale={[1.18, 1.16, 1.18]}
          castShadow
        />
        <mesh position={[0, 5.75, 0]} geometry={postFinialGeo} material={materials.gold} scale={[1.5, 2.4, 1.5]} castShadow />
      </group>
    );
  }

  // 'main-finial'
  return (
    <group>
      <mesh position={[0, 0.14, 0]} geometry={lotusCapGeo} material={materials.inlay} castShadow />
      <mesh position={[0, 0.38, 0]} material={materials.marble} castShadow>
        <cylinderGeometry args={[0.92, 1.18, 0.34, 24]} />
      </mesh>
      <mesh position={[0, 0.6, 0]} material={materials.inlay} castShadow>
        <cylinderGeometry args={[0.78, 0.96, 0.24, 24]} />
      </mesh>
      <mesh position={[0, 0.72, 0]} geometry={finialGeo} material={materials.gold} castShadow />
      <mesh position={[0, 4.76, 0]} rotation={[0, 0, Math.PI]} material={materials.gold} castShadow>
        <torusGeometry args={[0.42, 0.08, 12, 24, Math.PI * 1.25]} />
      </mesh>
    </group>
  );
};
