import * as THREE from 'three';
import {
  LevelDef,
  LevelTheme,
  MissionPortalDef,
  RewardChestDef,
  StableTokenDef,
  VerificationGateDef,
  VerificationKeyDef,
} from './types';
import { drawEarnOSEmblem, EarnOSTextureSet } from './textures';
import { createEarnOSCoinMesh, EarnOSCoinResources } from './earnosAssets';
import { CastleVisual } from './worldProps';

export interface MissionPortalVisual {
  group: THREE.Group;
  ring: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  signMat: THREE.MeshStandardMaterial;
  disposables: Array<{ dispose: () => void }>;
}

export interface VerificationKeyVisual {
  group: THREE.Group;
  spinGroup: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
}

export interface VerificationGateVisual {
  group: THREE.Group;
  shieldMesh: THREE.Mesh;
  shieldMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  openProgress: number;
  disposables: Array<{ dispose: () => void }>;
}

export interface RewardChestVisual {
  group: THREE.Group;
  lidGroup: THREE.Group;
  glowMat: THREE.MeshBasicMaterial;
  openProgress: number;
  disposables: Array<{ dispose: () => void }>;
}

export interface StableTokenVisual {
  group: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
}

function makeTextBannerTexture(
  text: string,
  bgHex: string,
  accentHex: string,
  includeEmblem = false,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, 500, 116);

  if (includeEmblem) {
    ctx.save();
    ctx.translate(22, 18);
    drawEarnOSEmblem(ctx, 92, { color: '#ffffff', scale: 0.85 });
    ctx.restore();
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 44px Outfit, sans-serif';
  ctx.textAlign = includeEmblem ? 'left' : 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, includeEmblem ? 128 : 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Interactive EarnOS Brand Mission Portal placed over the gameplay lane.
 * Grounded cleanly at local y = 0.
 */
export function createBrandMissionPortal(
  def: MissionPortalDef,
  castShadow: boolean,
): MissionPortalVisual {
  const group = new THREE.Group();
  group.position.set(def.x, def.groundY, 0);
  const disposables: Array<{ dispose: () => void }> = [];

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.35,
    metalness: 0.72,
  });
  const accentColor = new THREE.Color(def.colorHex);
  const accentHexStr = `#${accentColor.getHexString()}`;
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.65,
    roughness: 0.25,
    metalness: 0.45,
  });

  // Back-and-side portal columns (wide open center so player runs smoothly through!)
  const colGeo = new THREE.CylinderGeometry(0.18, 0.22, 3.6, 12);
  for (const sx of [-1.45, 1.45]) {
    const col = new THREE.Mesh(colGeo, frameMat);
    col.position.set(sx, 1.8, -0.85);
    col.castShadow = castShadow;
    group.add(col);
  }

  const archGeo = new THREE.TorusGeometry(1.45, 0.16, 10, 28, Math.PI);
  const arch = new THREE.Mesh(archGeo, accentMat);
  arch.position.set(0, 2.25, -0.85);
  group.add(arch);

  // Inner spinning holographic mission ring
  const ringGeo = new THREE.TorusGeometry(1.12, 0.06, 8, 28);
  const ring = new THREE.Mesh(ringGeo, accentMat);
  ring.position.set(0, 2.05, -0.85);
  group.add(ring);

  // Soft translucent mission field glow
  const coreGeo = new THREE.CircleGeometry(1.08, 24);
  const coreMat = new THREE.MeshBasicMaterial({
    color: def.colorHex,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.set(0, 2.05, -0.86);
  group.add(core);

  // Crisp glowing overhead Brand Mission Sign Banner
  const signTex = makeTextBannerTexture(def.label, '#09111f', accentHexStr, true);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: accentColor,
    emissiveMap: signTex,
    emissiveIntensity: 0.42,
    roughness: 0.3,
  });
  const signGeo = new THREE.BoxGeometry(3.4, 0.85, 0.18);
  const sign = new THREE.Mesh(signGeo, signMat);
  sign.position.set(0, 4.15, -0.85);
  group.add(sign);

  disposables.push(frameMat, accentMat, colGeo, archGeo, ringGeo, coreGeo, coreMat, signTex, signMat, signGeo);
  return { group, ring, coreMat, signMat, disposables };
}

/**
 * Collectible glowing zkTLS Verification Key (unlocks matching futuristic Verification Gate).
 */
export function createVerificationKeyMesh(
  def: VerificationKeyDef,
): VerificationKeyVisual {
  const group = new THREE.Group();
  group.position.set(def.x, def.y, 0);
  const spinGroup = new THREE.Group();
  group.add(spinGroup);
  const disposables: Array<{ dispose: () => void }> = [];

  const keyMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.72,
    roughness: 0.18,
    metalness: 0.85,
    clearcoat: 1.0,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xd97706,
    emissiveIntensity: 0.25,
    roughness: 0.2,
    metalness: 0.88,
  });
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.38,
    side: THREE.DoubleSide,
  });

  // Key bow (diamond ring)
  const bowGeo = new THREE.TorusGeometry(0.28, 0.075, 10, 16);
  const bow = new THREE.Mesh(bowGeo, keyMat);
  bow.position.y = 0.28;
  spinGroup.add(bow);

  // Key shaft & teeth
  const shaftGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.65, 10);
  const shaft = new THREE.Mesh(shaftGeo, goldMat);
  shaft.position.y = -0.22;
  spinGroup.add(shaft);

  const toothGeo = new THREE.BoxGeometry(0.24, 0.075, 0.07);
  const t1 = new THREE.Mesh(toothGeo, goldMat);
  t1.position.set(0.14, -0.35, 0);
  const t2 = new THREE.Mesh(toothGeo, goldMat);
  t2.scale.set(0.75, 1, 1);
  t2.position.set(0.11, -0.49, 0);
  spinGroup.add(t1, t2);

  // Subtle orbital ring aura
  const haloGeo = new THREE.TorusGeometry(0.58, 0.025, 8, 24);
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.rotation.x = Math.PI * 0.35;
  spinGroup.add(halo);

  disposables.push(keyMat, goldMat, haloMat, bowGeo, shaftGeo, toothGeo, haloGeo);
  return { group, spinGroup, disposables };
}

/**
 * Futuristic zkTLS Verification Gate — solid energy barrier until unlocked with matching key!
 */
export function createVerificationGateMesh(
  def: VerificationGateDef,
  castShadow: boolean,
): VerificationGateVisual {
  const group = new THREE.Group();
  group.position.set(def.x, def.groundY, 0);
  const disposables: Array<{ dispose: () => void }> = [];

  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.32,
    metalness: 0.78,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x0891b2,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.5,
  });

  const pilGeo = new THREE.BoxGeometry(0.45, def.height + 0.6, 1.35);
  const pil = new THREE.Mesh(pilGeo, pillarMat);
  pil.position.set(0, (def.height + 0.6) / 2, -0.45);
  pil.castShadow = castShadow;
  group.add(pil);

  // Top "zkTLS GATE" holographic sign header
  const signTex = makeTextBannerTexture('zkTLS GATE', '#081726', '#22d3ee', true);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: 0x22d3ee,
    emissiveMap: signTex,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });
  const signGeo = new THREE.BoxGeometry(2.65, 0.66, 0.22);
  const sign = new THREE.Mesh(signGeo, signMat);
  sign.position.set(0, def.height + 0.92, -0.2);
  group.add(sign);

  // Translucent energy barrier shield across gameplay lane (z = 0)
  const shieldGeo = new THREE.BoxGeometry(0.28, def.height, 2.8);
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.95,
    transparent: true,
    opacity: 0.64,
    roughness: 0.12,
  });
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.position.set(0, def.height / 2, 0);
  group.add(shieldMesh);

  // Horizontal glowing lock strips
  const barGeo = new THREE.BoxGeometry(0.36, 0.12, 2.95);
  for (let i = 1; i <= 3; i++) {
    const b = new THREE.Mesh(barGeo, accentMat);
    b.position.set(0, (i / 4) * def.height, 0);
    shieldMesh.add(b);
  }

  disposables.push(pillarMat, accentMat, pilGeo, signTex, signMat, signGeo, shieldGeo, shieldMat, barGeo);
  return { group, shieldMesh, shieldMat, accentMat, openProgress: 0, disposables };
}

/**
 * Ornate EarnOS Reward Chest with hinged lid that opens smoothly when unlocked!
 */
export function createRewardChestMesh(
  def: RewardChestDef,
  castShadow: boolean,
): RewardChestVisual {
  const group = new THREE.Group();
  group.position.set(def.x, def.groundY, -0.2);
  const disposables: Array<{ dispose: () => void }> = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x111a24,
    roughness: 0.28,
    metalness: 0.72,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0x92400e,
    emissiveIntensity: 0.28,
    roughness: 0.22,
    metalness: 0.88,
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.14,
  });

  // Base box
  const baseGeo = new THREE.BoxGeometry(1.36, 0.72, 0.94);
  const base = new THREE.Mesh(baseGeo, bodyMat);
  base.position.y = 0.36;
  base.castShadow = castShadow;
  base.receiveShadow = true;
  group.add(base);

  // Gold straps & front lock clasp
  const strapGeo = new THREE.BoxGeometry(0.14, 0.76, 0.98);
  for (const sx of [-0.46, 0.46]) {
    const strap = new THREE.Mesh(strapGeo, goldMat);
    strap.position.set(sx, 0.38, 0);
    group.add(strap);
  }
  const claspGeo = new THREE.BoxGeometry(0.28, 0.28, 0.14);
  const clasp = new THREE.Mesh(claspGeo, goldMat);
  clasp.position.set(0, 0.68, 0.5);
  group.add(clasp);

  // Inner golden glow treasure core
  const glowGeo = new THREE.BoxGeometry(1.12, 0.25, 0.72);
  const glow = new THREE.Mesh(glowGeo, glowMat);
  glow.position.y = 0.68;
  group.add(glow);

  // Hinged lid pivot at rear top edge (z = -0.47, y = 0.72)
  const lidGroup = new THREE.Group();
  lidGroup.position.set(0, 0.72, -0.47);
  group.add(lidGroup);

  const lidGeo = new THREE.CylinderGeometry(0.47, 0.47, 1.38, 12, 1, false, 0, Math.PI);
  lidGeo.rotateZ(Math.PI / 2);
  const lid = new THREE.Mesh(lidGeo, bodyMat);
  lid.position.set(0, 0, 0.47);
  lid.castShadow = castShadow;
  lidGroup.add(lid);

  const lidTrimGeo = new THREE.BoxGeometry(1.42, 0.1, 0.98);
  const lidTrim = new THREE.Mesh(lidTrimGeo, goldMat);
  lidTrim.position.set(0, 0.04, 0.47);
  lidGroup.add(lidTrim);

  disposables.push(bodyMat, goldMat, glowMat, baseGeo, strapGeo, claspGeo, glowGeo, lidGeo, lidTrimGeo);
  return { group, lidGroup, glowMat, openProgress: 0, disposables };
}

/**
 * Fictional Stablecoin-Inspired in-game Reward Token (turquoise & gold hexagon!).
 */
export function createStableTokenMesh(def: StableTokenDef): StableTokenVisual {
  const group = new THREE.Group();
  group.position.set(def.x, def.y, 0);
  const disposables: Array<{ dispose: () => void }> = [];

  const rimMat = new THREE.MeshPhysicalMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.42,
    roughness: 0.18,
    metalness: 0.72,
    clearcoat: 1.0,
  });
  const coreMat = new THREE.MeshPhysicalMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.35,
    roughness: 0.2,
    metalness: 0.85,
  });

  const bodyGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 6);
  bodyGeo.rotateX(Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, rimMat);
  group.add(body);

  const innerGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.15, 6);
  innerGeo.rotateX(Math.PI / 2);
  const inner = new THREE.Mesh(innerGeo, coreMat);
  group.add(inner);

  const haloGeo = new THREE.TorusGeometry(0.52, 0.025, 8, 18);
  const halo = new THREE.Mesh(haloGeo, coreMat);
  group.add(halo);

  disposables.push(rimMat, coreMat, bodyGeo, innerGeo, haloGeo);
  return { group, disposables };
}

/**
 * Massive futuristic EarnOS Headquarters landmark at the end of Level 5!
 */
export function createEarnOSHeadquarters(
  theme: LevelTheme,
  textures: EarnOSTextureSet,
  coinRes: EarnOSCoinResources,
  castShadow: boolean,
): CastleVisual {
  const group = new THREE.Group();
  const flags: THREE.Mesh[] = [];
  const victoryBeams: THREE.Mesh[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const marbleMat = new THREE.MeshStandardMaterial({
    map: textures.castleWallMap,
    color: 0x141e29,
    roughness: 0.34,
    metalness: 0.68,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x052e2b,
    emissive: 0x10b981,
    emissiveIntensity: 0.62,
    roughness: 0.12,
    metalness: 0.78,
    clearcoat: 1.0,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xb45309,
    emissiveIntensity: 0.26,
    roughness: 0.2,
    metalness: 0.9,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x080e16,
    roughness: 0.38,
    metalness: 0.76,
  });
  const flagMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.72,
    side: THREE.DoubleSide,
  });

  // Podium base & crimson carpet entrance
  const podiumGeo = new THREE.BoxGeometry(11.6, 1.0, 6.2);
  const podium = new THREE.Mesh(podiumGeo, darkMat);
  podium.position.y = 0.5;
  podium.receiveShadow = true;
  group.add(podium);

  const stairGeo = new THREE.BoxGeometry(3.8, 0.26, 2.0);
  const stairMat = new THREE.MeshStandardMaterial({ map: textures.royalCarpetMap, roughness: 0.8 });
  const stair = new THREE.Mesh(stairGeo, stairMat);
  stair.position.set(0, 0.13, 3.6);
  group.add(stair);

  // Towering central glass skyscraper spire
  const centerGeo = new THREE.BoxGeometry(4.6, 11.4, 4.2);
  const center = new THREE.Mesh(centerGeo, marbleMat);
  center.position.y = 6.7;
  center.castShadow = castShadow;
  group.add(center);

  const coreGlassGeo = new THREE.BoxGeometry(3.2, 9.6, 4.32);
  const coreGlass = new THREE.Mesh(coreGlassGeo, glassMat);
  coreGlass.position.y = 6.9;
  group.add(coreGlass);

  // Flanking futuristic glass wings
  const wingGeo = new THREE.BoxGeometry(2.8, 7.6, 3.6);
  const wingCapGeo = new THREE.BoxGeometry(3.0, 0.35, 3.8);
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeo, marbleMat);
    wing.position.set(sx * 3.9, 4.8, -0.2);
    wing.castShadow = castShadow;
    group.add(wing);

    const wGlass = new THREE.Mesh(new THREE.BoxGeometry(1.9, 6.2, 3.7), glassMat);
    wGlass.position.set(sx * 3.9, 4.8, -0.2);
    group.add(wGlass);
    disposables.push(wGlass.geometry);

    const cap = new THREE.Mesh(wingCapGeo, goldMat);
    cap.position.set(sx * 3.9, 8.75, -0.2);
    group.add(cap);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8), goldMat);
    pole.position.set(sx * 3.9, 9.95, -0.2);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.72), flagMat);
    flag.position.set(sx * 3.9 + 0.75, 10.55, -0.2);
    group.add(pole, flag);
    flags.push(flag);
    disposables.push(pole.geometry, flag.geometry);
  }

  // "EarnOS HQ" illuminated rooftop billboard (neon emerald on deep obsidian)
  const hqTex = makeTextBannerTexture('EarnOS HQ', '#040a10', '#10b981', true);
  const hqMat = new THREE.MeshStandardMaterial({
    map: hqTex,
    emissive: 0x10b981,
    emissiveMap: hqTex,
    emissiveIntensity: 0.85,
    roughness: 0.18,
  });
  const hqSignGeo = new THREE.BoxGeometry(6.4, 1.56, 0.35);
  const hqSign = new THREE.Mesh(hqSignGeo, hqMat);
  hqSign.position.set(0, 12.6, 1.4);
  group.add(hqSign);

  // Crown spire & holographic orbital rings
  const ringGeo = new THREE.TorusGeometry(2.6, 0.12, 10, 32);
  const ring = new THREE.Mesh(ringGeo, goldMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 14.3;
  group.add(ring);

  // Massive official rotating EarnOS Coin Crest crowning the headquarters!
  const emblemCoin = createEarnOSCoinMesh(coinRes, castShadow);
  emblemCoin.scale.setScalar(2.45);
  emblemCoin.position.set(0, 15.2, 0.2);
  group.add(emblemCoin);

  // Grand arched glowing emerald entryway
  const doorGeo = new THREE.BoxGeometry(2.2, 2.8, 0.3);
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x041411,
    emissive: 0x10b981,
    emissiveIntensity: 0.65,
  });
  const door = new THREE.Mesh(doorGeo, doorMat);
  door.position.set(0, 2.4, 2.15);
  group.add(door);

  // Volumetric additive skyward beams (subtle ambient aura even before victory, blazing on activation!)
  const beamGeo = new THREE.CylinderGeometry(0.55, 2.2, 34, 14, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const bx of [-3.9, 0, 3.9]) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(bx, 18, -0.8);
    group.add(beam);
    victoryBeams.push(beam);
  }

  disposables.push(
    marbleMat,
    glassMat,
    goldMat,
    darkMat,
    flagMat,
    podiumGeo,
    stairGeo,
    stairMat,
    centerGeo,
    coreGlassGeo,
    wingGeo,
    wingCapGeo,
    hqTex,
    hqMat,
    hqSignGeo,
    ringGeo,
    doorGeo,
    doorMat,
    beamGeo,
    beamMat,
  );
  return { group, flags, emblemCoin, victoryBeams, disposables };
}

/**
 * Adds vibrant EarnOS Digital City skyscrapers, banners, and zkTLS prism spires
 * to the background of Brand City, Verification Valley, and EarnOS Headquarters!
 */
export function buildEarnOSCityDecor(
  level: LevelDef,
): { group: THREE.Group; disposables: Array<{ dispose: () => void }> } {
  const t = level.theme;
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  if (t.themeId === 'meadow' || t.themeId === 'rewards') {
    // Illuminated dark obsidian & neon emerald EarnOS banners flanking start & finish
    const postMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.24 });
    const banTex = makeTextBannerTexture(
      'EarnOS',
      '#040b10',
      t.themeId === 'rewards' ? '#fbbf24' : '#10b981',
      true,
    );
    const banMat = new THREE.MeshStandardMaterial({
      map: banTex,
      emissive: t.themeId === 'rewards' ? 0xf59e0b : 0x10b981,
      emissiveMap: banTex,
      emissiveIntensity: 0.72,
      roughness: 0.32,
      side: THREE.DoubleSide,
    });
    const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 4.2, 8);
    const banGeo = new THREE.PlaneGeometry(2.8, 0.78);
    for (const bx of [1.5, level.castle.x - 10]) {
      const p = new THREE.Mesh(postGeo, postMat);
      p.position.set(bx, 1.8, -3.6);
      const b = new THREE.Mesh(banGeo, banMat);
      b.position.set(bx, 3.6, -3.5);
      group.add(p, b);
    }
    disposables.push(postMat, banTex, banMat, postGeo, banGeo);
    return { group, disposables };
  }

  // Deterministic skyline builder for Brand City, Verification Valley & EarnOS HQ
  let seed = level.decorSeed * 4321 + 9871;
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
  const stripGeo = new THREE.BoxGeometry(0.2, 1, 0.14);
  const palette =
    t.themeId === 'verification'
      ? [0x09131c, 0x0e202c, 0x101c28]
      : t.themeId === 'city'
      ? [0x0b121c, 0x111a26, 0x0d1f24, 0x16202e]
      : [0x090e18, 0x0f1826, 0x111e24];

  const glowColors =
    t.themeId === 'verification'
      ? [0x10b981, 0x22d3ee, 0x34d399]
      : t.themeId === 'city'
      ? [0x10b981, 0x34d399, 0x06b6d4, 0x22c55e]
      : [0x10b981, 0xfbbf24, 0x34d399];

  const bldgMats = palette.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.34, metalness: 0.68 }),
  );
  const glowMats = glowColors.map(
    (c) =>
      new THREE.MeshBasicMaterial({
        color: c,
      }),
  );
  disposables.push(bldgGeo, stripGeo, ...bldgMats, ...glowMats);

  const totalLen = level.castle.x + 56;
  for (let x = -22; x < totalLen; x += 8.5 + rand() * 5.5) {
    const w = 4.2 + rand() * 3.8;
    const h = 14 + rand() * 20;
    const d = 4.0 + rand() * 3.0;
    const z = -19 - rand() * 14;
    const mat = bldgMats[Math.floor(rand() * bldgMats.length)];
    const gMat = glowMats[Math.floor(rand() * glowMats.length)];

    const bldg = new THREE.Mesh(bldgGeo, mat);
    bldg.scale.set(w, h, d);
    bldg.position.set(x, -9 + h / 2, z);
    group.add(bldg);

    // Glowing architectural vertical edge neon strip
    for (const sx of [-1, 1]) {
      const st = new THREE.Mesh(stripGeo, gMat);
      st.scale.set(1, h * 0.92, 1);
      st.position.set(x + sx * (w * 0.48), -9 + h / 2, z + d * 0.51);
      group.add(st);
    }

    // Glowing horizontal roof band
    const cap = new THREE.Mesh(bldgGeo, gMat);
    cap.scale.set(w * 1.03, 0.36, d * 1.03);
    cap.position.set(x, -9 + h, z);
    group.add(cap);
  }

  // Neon green illuminated "EarnOS" skyline advertising displays
  if (t.themeId === 'city' || t.themeId === 'hq' || t.themeId === 'verification') {
    const label =
      t.themeId === 'city'
        ? 'BRAND CITY'
        : t.themeId === 'verification'
        ? 'zkTLS VERIFIED'
        : 'EARNOS HQ';
    const bbTex = makeTextBannerTexture(label, '#030a0d', '#10b981', true);
    const bbMat = new THREE.MeshStandardMaterial({
      map: bbTex,
      emissive: 0x10b981,
      emissiveMap: bbTex,
      emissiveIntensity: 0.78,
      roughness: 0.25,
    });
    const bbGeo = new THREE.BoxGeometry(8.8, 2.3, 0.3);
    for (const bx of [22, 62, 98]) {
      if (bx < level.castle.x - 10) {
        const bb = new THREE.Mesh(bbGeo, bbMat);
        bb.position.set(bx, 10.6, -14.5);
        group.add(bb);
      }
    }
    disposables.push(bbTex, bbMat, bbGeo);
  }

  return { group, disposables };
}
