import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GamePhase } from './types';

interface SceneRigProps {
  phase: GamePhase;
  isSoftwareGl: boolean;
}

const _menuCamPos = new THREE.Vector3();
const _menuLookAt = new THREE.Vector3(0, 11.5, -24);
const _completeCamPos = new THREE.Vector3();
const _completeLookAt = new THREE.Vector3(0, 15, -28);

export const SceneRig: React.FC<SceneRigProps> = ({ phase, isSoftwareGl }) => {
  const { gl, scene, camera } = useThree();
  const angleRef = useRef(0.32);
  const completeAngleRef = useRef(0);

  // Procedural Atmospheric Sky Dome (Golden Agra morning gradient + sun halo)
  const skyMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uSunDir: { value: new THREE.Vector3(38, 48, 34).normalize() },
          uTopColor: { value: new THREE.Color('#3c6ca3') },
          uMidColor: { value: new THREE.Color('#95b7d4') },
          uHorizonColor: { value: new THREE.Color('#eed8c2') },
          uSunColor: { value: new THREE.Color('#fff1cf') },
        },
        vertexShader: `
          varying vec3 vWorldDir;
          void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldDir = normalize(worldPos.xyz);
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          varying vec3 vWorldDir;
          uniform vec3 uSunDir;
          uniform vec3 uTopColor;
          uniform vec3 uMidColor;
          uniform vec3 uHorizonColor;
          uniform vec3 uSunColor;
          void main() {
            float h = clamp(vWorldDir.y, 0.0, 1.0);
            vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
            sky = mix(sky, uTopColor, smoothstep(0.22, 0.85, h));
            float sunDot = max(dot(normalize(vWorldDir), uSunDir), 0.0);
            sky += uSunColor * pow(sunDot, 24.0) * 0.45;
            sky += uSunColor * pow(sunDot, 220.0) * 0.85;
            gl_FragColor = vec4(sky, 1.0);
          }
        `,
      }),
    [],
  );

  useEffect(() => {
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.04;

    const pmrem = new THREE.PMREMGenerator(gl);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    scene.background = new THREE.Color('#edd7c1');
    scene.fog = new THREE.FogExp2('#edd7c1', 0.0052);

    return () => {
      envTex.dispose();
    };
  }, [gl, scene]);

  // Reset completion orbit angle when entering completing phase
  useEffect(() => {
    if (phase === 'completing') {
      completeAngleRef.current = 0.25;
    }
  }, [phase]);

  // Menu, Victory & Completion Cinematic camera sweeps
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    if (phase === 'menu' || phase === 'victory') {
      angleRef.current += dt * 0.12;
      const radius = phase === 'victory' ? 44 : 50;
      _menuCamPos.set(
        Math.sin(angleRef.current) * radius * 0.68,
        phase === 'victory' ? 16.5 : 12.5,
        -2 + Math.cos(angleRef.current) * radius * 0.72,
      );
      camera.position.lerp(_menuCamPos, Math.min(1, dt * 2.5));
      camera.lookAt(_menuLookAt);
    } else if (phase === 'completing') {
      completeAngleRef.current += dt * 0.42;
      const a = completeAngleRef.current;
      _completeCamPos.set(
        Math.sin(a) * 26,
        9.5 + Math.sin(a * 1.5) * 4.5,
        14 + Math.cos(a) * 16,
      );
      camera.position.lerp(_completeCamPos, Math.min(1, dt * 2.8));
      camera.lookAt(_completeLookAt);
    }
  });

  return (
    <>
      {/* Atmospheric Sky Dome */}
      <mesh material={skyMaterial}>
        <sphereGeometry args={[215, 28, 18]} />
      </mesh>

      {/* Warm/Cool Three-Point Outdoor Daylight Rig */}
      <hemisphereLight args={['#a9d2ff', '#a87d56', 0.78]} />
      <directionalLight
        position={[42, 56, 38]}
        intensity={2.25}
        color="#fff0d4"
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={isSoftwareGl ? 512 : 2048}
        shadow-mapSize-height={isSoftwareGl ? 512 : 2048}
        shadow-camera-near={6}
        shadow-camera-far={165}
        shadow-camera-left={-54}
        shadow-camera-right={54}
        shadow-camera-top={54}
        shadow-camera-bottom={-54}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
      />
      <directionalLight position={[-36, 26, -44]} intensity={0.62} color="#bfd9ff" />
    </>
  );
};
