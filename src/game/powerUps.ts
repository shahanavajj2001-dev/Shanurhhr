import * as THREE from 'three';
import { PowerUpKind } from './types';

export interface PowerUpMeta {
  label: string;
  duration: number;
  colorHex: number;
}

export const POWER_UP_META: Record<PowerUpKind, PowerUpMeta> = {
  emerald: { label: 'Emerald Speed', duration: 10, colorHex: 0x10b981 },
  double_jump: { label: 'Extra Jump', duration: 14, colorHex: 0x22d3ee },
  shield: { label: 'EarnOS Shield', duration: 16, colorHex: 0x34d399 },
  magnet: { label: 'Coin Magnet', duration: 12, colorHex: 0xfbbf24 },
  reward_boost: { label: 'Reward ×2', duration: 12, colorHex: 0xfde047 },
};

export interface PowerUpVisual {
  group: THREE.Group;
  spinGroup: THREE.Group;
  ringMesh?: THREE.Mesh;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Builds a unique, high-contrast glowing 3D collectible mesh for each EarnOS Power-Up.
 */
export function createPowerUpMesh(kind: PowerUpKind): PowerUpVisual {
  const group = new THREE.Group();
  const spinGroup = new THREE.Group();
  group.add(spinGroup);
  const disposables: Array<{ dispose: () => void }> = [];
  let ringMesh: THREE.Mesh | undefined;

  if (kind === 'emerald') {
    const coreGeo = new THREE.OctahedronGeometry(0.42, 0);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.9,
      roughness: 0.1,
      metalness: 0.35,
      clearcoat: 1.0,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.scale.set(0.85, 1.32, 0.85);
    spinGroup.add(core);

    const ringGeo = new THREE.TorusGeometry(0.58, 0.055, 10, 28);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x6ee7b7 });
    ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 3;
    spinGroup.add(ringMesh);
    disposables.push(coreGeo, coreMat, ringGeo, ringMat);
  } else if (kind === 'double_jump') {
    const orbGeo = new THREE.SphereGeometry(0.28, 14, 12);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.85,
      roughness: 0.15,
      metalness: 0.5,
    });
    const orb = new THREE.Mesh(orbGeo, orbMat);
    spinGroup.add(orb);

    const wingGeo = new THREE.ConeGeometry(0.22, 0.54, 4);
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xa7f3d0,
      emissive: 0x10b981,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.65,
    });
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(wingGeo, wingMat);
      w.position.set(sx * 0.44, 0.14, 0);
      w.rotation.z = sx * -0.92;
      spinGroup.add(w);
    }

    const chevGeo = new THREE.TorusGeometry(0.52, 0.045, 8, 24);
    const chevMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    ringMesh = new THREE.Mesh(chevGeo, chevMat);
    spinGroup.add(ringMesh);
    disposables.push(orbGeo, orbMat, wingGeo, wingMat, chevGeo, chevMat);
  } else if (kind === 'shield') {
    const domeGeo = new THREE.IcosahedronGeometry(0.46, 0);
    const domeMat = new THREE.MeshPhysicalMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.72,
      roughness: 0.12,
      metalness: 0.4,
      transparent: true,
      opacity: 0.78,
      clearcoat: 1.0,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    spinGroup.add(dome);

    const wireGeo = new THREE.TorusGeometry(0.56, 0.05, 8, 28);
    const wireMat = new THREE.MeshBasicMaterial({ color: 0x6ee7b7 });
    ringMesh = new THREE.Mesh(wireGeo, wireMat);
    spinGroup.add(ringMesh);

    const coreGeo = new THREE.OctahedronGeometry(0.22, 0);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    spinGroup.add(new THREE.Mesh(coreGeo, coreMat));
    disposables.push(domeGeo, domeMat, wireGeo, wireMat, coreGeo, coreMat);
  } else if (kind === 'magnet') {
    const archGeo = new THREE.TorusGeometry(0.32, 0.11, 10, 20, Math.PI);
    const archMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.68,
      roughness: 0.22,
      metalness: 0.8,
    });
    const arch = new THREE.Mesh(archGeo, archMat);
    arch.rotation.z = Math.PI;
    arch.position.y = 0.08;
    spinGroup.add(arch);

    const tipGeo = new THREE.BoxGeometry(0.22, 0.24, 0.22);
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.72,
      roughness: 0.2,
      metalness: 0.9,
    });
    for (const sx of [-1, 1]) {
      const tip = new THREE.Mesh(tipGeo, tipMat);
      tip.position.set(sx * 0.32, 0.2, 0);
      spinGroup.add(tip);
    }

    const haloGeo = new THREE.TorusGeometry(0.56, 0.04, 8, 24);
    const haloMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    ringMesh = new THREE.Mesh(haloGeo, haloMat);
    ringMesh.rotation.x = Math.PI / 2.4;
    spinGroup.add(ringMesh);
    disposables.push(archGeo, archMat, tipGeo, tipMat, haloGeo, haloMat);
  } else {
    // reward_boost: glowing gold & emerald star trophy prism
    const starGeo = new THREE.OctahedronGeometry(0.4, 0);
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xd97706,
      emissiveIntensity: 0.78,
      roughness: 0.16,
      metalness: 0.9,
    });
    const s1 = new THREE.Mesh(starGeo, starMat);
    const s2 = new THREE.Mesh(starGeo, starMat);
    s2.rotation.y = Math.PI / 4;
    s2.rotation.x = Math.PI / 4;
    spinGroup.add(s1, s2);

    const ringGeo = new THREE.TorusGeometry(0.56, 0.05, 8, 28);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    ringMesh = new THREE.Mesh(ringGeo, ringMat);
    spinGroup.add(ringMesh);
    disposables.push(starGeo, starMat, ringGeo, ringMat);
  }

  return { group, spinGroup, ringMesh, disposables };
}
