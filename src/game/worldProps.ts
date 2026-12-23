import * as THREE from 'three';
import {
  EnemyDef,
  HazardDef,
  LevelDef,
  LevelTheme,
  MysteryBoxDef,
  PlatformDef,
} from './types';
import { EarnOSTextureSet } from './textures';
import { createEarnOSCoinMesh, EarnOSCoinResources } from './earnosAssets';

export interface PlatformVisual {
  group: THREE.Group;
  waterfallTex?: THREE.CanvasTexture;
  mistPuffs?: THREE.Mesh[];
  disposables: Array<{ dispose: () => void }>;
}

export interface EnemyVisual {
  group: THREE.Group;
  body: THREE.Group;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  disposables: Array<{ dispose: () => void }>;
}

export interface HazardVisual {
  group: THREE.Group;
  armGroup?: THREE.Group; // For spinning firebar
  orbMesh?: THREE.Mesh; // For leaping fireball
  disposables: Array<{ dispose: () => void }>;
}

export interface CastleVisual {
  group: THREE.Group;
  flags: THREE.Mesh[];
  emblemCoin: THREE.Group;
  victoryBeams: THREE.Mesh[];
  disposables: Array<{ dispose: () => void }>;
}

export interface FloorLayerVisual {
  group: THREE.Group;
  scrollTex?: THREE.CanvasTexture;
  mesh?: THREE.Mesh;
  disposables: Array<{ dispose: () => void }>;
}

function addAOStrip(
  group: THREE.Group,
  width: number,
  depth: number,
  yTop: number,
  textures: EarnOSTextureSet,
  disposables: Array<{ dispose: () => void }>,
): void {
  const aoGeo = new THREE.PlaneGeometry(width, 0.56);
  const aoMat = new THREE.MeshBasicMaterial({
    map: textures.aoStripMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const front = new THREE.Mesh(aoGeo, aoMat);
  front.position.set(0, yTop - 0.28, depth / 2 + 0.012);
  group.add(front);
  disposables.push(aoGeo, aoMat);
}

/**
 * Builds a richly detailed, Mario-inspired 3D platform for all 5 worlds.
 * Exact top walking surface sits flush at local y = 0 (world y = def.topY).
 */
export function createStylizedPlatform(
  def: PlatformDef,
  theme: LevelTheme,
  textures: EarnOSTextureSet,
  castShadow: boolean,
): PlatformVisual {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  let waterfallTex: THREE.CanvasTexture | undefined;
  let mistPuffs: THREE.Mesh[] | undefined;

  // --- Wooden or Royal Crimson Carpet Bridge ---
  if (def.style === 'bridge' || def.style === 'royal_bridge') {
    const isRoyal = def.style === 'royal_bridge';
    const plankMat = new THREE.MeshStandardMaterial({
      map: isRoyal ? textures.royalCarpetMap : textures.woodPlankMap,
      color: isRoyal ? 0xffffff : theme.bridgeWoodColor,
      roughness: isRoyal ? 0.88 : 0.76,
      metalness: isRoyal ? 0.04 : 0.06,
    });
    const postMat = new THREE.MeshStandardMaterial({
      color: isRoyal ? 0xfbbf24 : 0x6b3e1f,
      roughness: isRoyal ? 0.26 : 0.84,
      metalness: isRoyal ? 0.78 : 0.04,
    });
    const ropeMat = new THREE.MeshStandardMaterial({
      color: isRoyal ? 0xfde047 : 0xe6c79c,
      roughness: isRoyal ? 0.35 : 0.9,
      metalness: isRoyal ? 0.55 : 0.0,
    });
    disposables.push(plankMat, postMat, ropeMat);

    const deckGeo = new THREE.BoxGeometry(def.width, def.height, def.depth);
    const deck = new THREE.Mesh(deckGeo, plankMat);
    deck.position.y = -def.height / 2;
    deck.castShadow = castShadow;
    deck.receiveShadow = true;
    group.add(deck);
    disposables.push(deckGeo);

    // Side golden trim for royal carpet bridge
    if (isRoyal) {
      const trimGeo = new THREE.BoxGeometry(def.width + 0.12, 0.16, def.depth + 0.12);
      const trim = new THREE.Mesh(trimGeo, postMat);
      trim.position.y = -def.height + 0.08;
      group.add(trim);
      disposables.push(trimGeo);
    }

    // Back-edge railing posts (never obstructing front camera view!)
    const postCount = Math.max(2, Math.floor(def.width / 2.2) + 1);
    const postGeo = new THREE.BoxGeometry(0.22, 1.05, 0.22);
    const capGeo = isRoyal
      ? new THREE.SphereGeometry(0.16, 10, 8)
      : new THREE.BoxGeometry(0.3, 0.14, 0.3);
    disposables.push(postGeo, capGeo);

    const railPts: THREE.Vector3[] = [];
    for (let i = 0; i < postCount; i++) {
      const px = -def.width / 2 + 0.35 + (i / (postCount - 1)) * (def.width - 0.7);
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, 0.48, -def.depth / 2 + 0.18);
      post.castShadow = castShadow;
      const cap = new THREE.Mesh(capGeo, postMat);
      cap.position.y = 0.56;
      post.add(cap);
      group.add(post);
      railPts.push(new THREE.Vector3(px, 0.82, -def.depth / 2 + 0.18));
      if (i < postCount - 1) {
        const nextX =
          -def.width / 2 + 0.35 + ((i + 1) / (postCount - 1)) * (def.width - 0.7);
        railPts.push(
          new THREE.Vector3((px + nextX) / 2, 0.66, -def.depth / 2 + 0.18),
        );
      }
    }
    const ropeCurve = new THREE.CatmullRomCurve3(railPts);
    const ropeGeo = new THREE.TubeGeometry(ropeCurve, 22, 0.06, 8, false);
    const rope = new THREE.Mesh(ropeGeo, ropeMat);
    group.add(rope);
    disposables.push(ropeGeo);

    return { group, disposables };
  }

  // --- Moving Platform (themed per world!) ---
  if (def.style === 'moving') {
    const colorMap: Record<LevelTheme['themeId'], number> = {
      meadow: 0x132620,
      city: 0x14202e,
      verification: 0x0e2a36,
      rewards: 0x261f12,
      hq: 0x111a26,
    };
    const trimColor =
      theme.themeId === 'verification'
        ? 0x22d3ee
        : theme.themeId === 'rewards'
        ? 0xfbbf24
        : 0x10b981;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: colorMap[theme.themeId],
      roughness: 0.28,
      metalness: 0.72,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map:
        theme.themeId === 'verification'
          ? textures.iceMap
          : theme.themeId === 'rewards'
          ? textures.goldTileMap
          : textures.stoneBlockMap,
      color: theme.themeId === 'rewards' ? 0xd4af37 : 0x243440,
      roughness: theme.themeId === 'verification' ? 0.16 : 0.34,
      metalness: 0.58,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: trimColor,
      emissive: trimColor,
      emissiveIntensity: 0.85,
      roughness: 0.22,
      metalness: 0.8,
    });
    disposables.push(bodyMat, topMat, goldMat);

    const topGeo = new THREE.BoxGeometry(def.width, 0.24, def.depth);
    const top = new THREE.Mesh(topGeo, topMat);
    top.position.y = -0.12;
    top.castShadow = castShadow;
    top.receiveShadow = true;
    group.add(top);

    const baseGeo = new THREE.BoxGeometry(def.width - 0.18, def.height - 0.22, def.depth - 0.18);
    const base = new THREE.Mesh(baseGeo, bodyMat);
    base.position.y = -0.22 - (def.height - 0.22) / 2;
    base.castShadow = castShadow;
    base.receiveShadow = true;
    group.add(base);

    const trimGeo = new THREE.BoxGeometry(def.width + 0.08, 0.14, def.depth + 0.08);
    const trim = new THREE.Mesh(trimGeo, goldMat);
    trim.position.y = -0.26;
    group.add(trim);

    const knobGeo = new THREE.SphereGeometry(0.14, 10, 8);
    for (const sx of [-1, 1]) {
      const knob = new THREE.Mesh(knobGeo, goldMat);
      knob.position.set(sx * (def.width / 2 - 0.42), -def.height / 2 - 0.08, def.depth / 2 - 0.02);
      group.add(knob);
    }

    disposables.push(topGeo, baseGeo, trimGeo, knobGeo);
    return { group, disposables };
  }

  // --- Glossy Translucent Ice Bridge / Slippery Platform ---
  if (def.style === 'ice') {
    const iceMap = textures.iceMap.clone();
    iceMap.needsUpdate = true;
    iceMap.repeat.set(Math.max(1, Math.round(def.width / 3.0)), 1);

    const iceMat = new THREE.MeshPhysicalMaterial({
      map: iceMap,
      color: 0x0d3b4c,
      roughness: 0.12,
      metalness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.92,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.36,
    });
    disposables.push(iceMap, iceMat);

    const slabGeo = new THREE.BoxGeometry(def.width, def.height, def.depth);
    const slab = new THREE.Mesh(slabGeo, iceMat);
    slab.position.y = -def.height / 2;
    slab.castShadow = castShadow;
    slab.receiveShadow = true;
    group.add(slab);
    disposables.push(slabGeo);

    // Neon cyan-emerald frost edge lip
    const rimGeo = new THREE.BoxGeometry(def.width + 0.14, 0.14, def.depth + 0.14);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.45,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = -0.07;
    group.add(rim);
    disposables.push(rimGeo, rimMat);

    // Delicate hanging icicles along bottom front edge
    const icicleGeo = new THREE.ConeGeometry(0.14, 0.72, 6);
    icicleGeo.rotateX(Math.PI);
    disposables.push(icicleGeo);
    const count = Math.max(3, Math.floor(def.width / 1.4));
    for (let i = 0; i < count; i++) {
      const ix = -def.width / 2 + 0.5 + (i / (count - 1)) * (def.width - 1.0);
      const ic = new THREE.Mesh(icicleGeo, iceMat);
      const s = 0.65 + ((i * 7) % 4) * 0.22;
      ic.scale.set(0.85, s, 0.85);
      ic.position.set(ix, -def.height - 0.34 * s, def.depth / 2 - 0.25);
      group.add(ic);
    }

    return { group, disposables };
  }

  // --- Floating Sky Island Platform (with optional cascading waterfall!) ---
  if (def.style === 'sky_island') {
    const sideMap = textures.cloudStoneMap.clone();
    sideMap.needsUpdate = true;
    sideMap.repeat.set(Math.max(1, Math.round(def.width / 3.4)), 1);

    const grassMap = textures.grassTopMap.clone();
    grassMap.needsUpdate = true;
    grassMap.repeat.set(Math.max(1, Math.round(def.width / 3.0)), 1);

    const bodyMat = new THREE.MeshStandardMaterial({
      map: sideMap,
      color: 0xf4eee0,
      roughness: 0.78,
    });
    const capMat = new THREE.MeshStandardMaterial({
      map: grassMap,
      color: theme.grassTopColor,
      roughness: 0.68,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.28,
      metalness: 0.72,
    });
    disposables.push(sideMap, grassMap, bodyMat, capMat, goldMat);

    // Sculpted upper platform deck strictly flush at y = 0
    const capGeo = new THREE.BoxGeometry(def.width + 0.22, 0.44, def.depth + 0.22);
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = -0.22;
    cap.castShadow = castShadow;
    cap.receiveShadow = true;
    group.add(cap);

    const deckH = Math.min(1.6, def.height);
    const deckGeo = new THREE.BoxGeometry(def.width, deckH, def.depth);
    const deck = new THREE.Mesh(deckGeo, bodyMat);
    deck.position.y = -0.42 - deckH / 2;
    deck.castShadow = castShadow;
    deck.receiveShadow = true;
    group.add(deck);

    // Gold ornamental border band
    const bandGeo = new THREE.BoxGeometry(def.width + 0.14, 0.16, def.depth + 0.14);
    const band = new THREE.Mesh(bandGeo, goldMat);
    band.position.y = -0.52;
    group.add(band);

    // Tapered floating island rock underside
    const tailH = 1.9 + Math.min(2.6, def.width * 0.26);
    const tailGeo = new THREE.ConeGeometry(Math.min(def.width * 0.46, 3.8), tailH, 7);
    tailGeo.rotateX(Math.PI);
    const tail = new THREE.Mesh(tailGeo, bodyMat);
    tail.scale.set(def.width / Math.min(def.width, 7.6), 1, def.depth / 6.2);
    tail.position.y = -0.42 - deckH - tailH * 0.48;
    group.add(tail);

    addAOStrip(group, def.width, def.depth, -0.44, textures, disposables);
    disposables.push(capGeo, deckGeo, bandGeo, tailGeo);

    // Moody moonlit dark cloud puffs cradling sky islands
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0x10222c,
      roughness: 0.92,
      emissive: 0x0d9488,
      emissiveIntensity: 0.14,
    });
    const puffGeo = new THREE.SphereGeometry(0.95, 10, 8);
    disposables.push(cloudMat, puffGeo);
    for (const sx of [-1, 1]) {
      const cp = new THREE.Mesh(puffGeo, cloudMat);
      cp.scale.set(1.5, 0.65, 1.15);
      cp.position.set(sx * (def.width * 0.36), -deckH - 0.55, -0.4);
      group.add(cp);
    }

    // Optional Animated Bioluminescent Cascading Waterfall off back-side edge!
    if (def.waterfall) {
      waterfallTex = textures.waterfallMap.clone();
      waterfallTex.needsUpdate = true;
      waterfallTex.wrapS = THREE.RepeatWrapping;
      waterfallTex.wrapT = THREE.RepeatWrapping;
      waterfallTex.repeat.set(1, 3);

      const wfMat = new THREE.MeshStandardMaterial({
        map: waterfallTex,
        color: 0x67e8f9,
        emissive: 0x10b981,
        emissiveIntensity: 0.62,
        transparent: true,
        opacity: 0.84,
        roughness: 0.12,
        side: THREE.DoubleSide,
      });
      const wfGeo = new THREE.PlaneGeometry(Math.min(2.6, def.width * 0.42), 14);
      const wfMesh = new THREE.Mesh(wfGeo, wfMat);
      wfMesh.position.set(0, -7.08, -def.depth / 2 + 0.02);
      group.add(wfMesh);

      // Pool lip crest on top back edge
      const crestGeo = new THREE.BoxGeometry(Math.min(2.6, def.width * 0.42), 0.18, 0.9);
      const crest = new THREE.Mesh(crestGeo, wfMat);
      crest.position.set(0, -0.06, -def.depth / 2 + 0.42);
      group.add(crest);

      // Floating mist spheres swirling softly at waterfall base
      mistPuffs = [];
      const mistGeo = new THREE.SphereGeometry(0.65, 8, 8);
      const mistMat = new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      for (let m = 0; m < 4; m++) {
        const mp = new THREE.Mesh(mistGeo, mistMat);
        mp.position.set((m - 1.5) * 0.65, -13.6 + (m % 2) * 0.35, -def.depth / 2 + 0.2);
        mp.scale.set(1.2, 0.72, 0.9);
        group.add(mp);
        mistPuffs.push(mp);
      }

      disposables.push(waterfallTex, wfMat, wfGeo, crestGeo, mistGeo, mistMat);
    }

    return { group, waterfallTex, mistPuffs, disposables };
  }

  // --- Standard & Themed Solid Platforms (grass, snow, stone, brick, lava_rock, gold) ---
  const isGrass = def.style === 'grass';
  const isSnow = def.style === 'snow';
  const isStone = def.style === 'stone';
  const isLavaRock = def.style === 'lava_rock';
  const isGold = def.style === 'gold';

  const sideTex = isLavaRock
    ? textures.volcanoRockMap
    : isGold
    ? textures.goldTileMap
    : isStone || isSnow
    ? textures.stoneBlockMap
    : textures.earthBrickMap;

  const sideMap = sideTex.clone();
  sideMap.needsUpdate = true;
  sideMap.wrapS = THREE.RepeatWrapping;
  sideMap.wrapT = THREE.RepeatWrapping;
  sideMap.repeat.set(
    Math.max(1, Math.round(def.width / 3.4)),
    Math.max(1, Math.round(def.height / 2.2)),
  );

  const bodyMat = new THREE.MeshStandardMaterial({
    map: sideMap,
    bumpMap: textures.earthBrickBumpMap,
    bumpScale: isGold ? 0.025 : 0.04,
    color: isLavaRock
      ? 0x2a1816
      : isGold
      ? 0xd4a428
      : isStone
      ? 0x24303c
      : isSnow
      ? 0x2c3c4c
      : theme.earthColor,
    roughness: isGold ? 0.26 : isLavaRock ? 0.72 : 0.52,
    metalness: isGold ? 0.84 : isStone ? 0.45 : isLavaRock ? 0.28 : 0.18,
    emissive: isLavaRock ? 0x451205 : 0x000000,
    emissiveIntensity: isLavaRock ? 0.42 : 0,
  });
  disposables.push(sideMap, bodyMat);

  const bodyH = isGrass || isSnow ? def.height - 0.42 : def.height;
  const bodyGeo = new THREE.BoxGeometry(def.width, bodyH, def.depth);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = isGrass || isSnow ? -0.42 - bodyH / 2 : -bodyH / 2;
  body.castShadow = castShadow;
  body.receiveShadow = true;
  group.add(body);
  disposables.push(bodyGeo);

  if (isGrass || isSnow) {
    const capSrc = isSnow ? textures.snowTopMap : textures.grassTopMap;
    const capMap = capSrc.clone();
    capMap.needsUpdate = true;
    capMap.wrapS = THREE.RepeatWrapping;
    capMap.wrapT = THREE.RepeatWrapping;
    capMap.repeat.set(Math.max(1, Math.round(def.width / 3.0)), 1);

    const capMat = new THREE.MeshStandardMaterial({
      map: capMap,
      color: isSnow ? 0x4a6678 : theme.grassTopColor,
      emissive: isSnow ? 0x0e7490 : 0x059669,
      emissiveIntensity: isSnow ? 0.18 : 0.22,
      roughness: isSnow ? 0.35 : 0.58,
      metalness: isSnow ? 0.18 : 0.08,
    });
    disposables.push(capMap, capMat);

    const capGeo = new THREE.BoxGeometry(def.width + 0.24, 0.46, def.depth + 0.24);
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = -0.23;
    cap.castShadow = castShadow;
    cap.receiveShadow = true;
    group.add(cap);
    disposables.push(capGeo);

    // Ambient occlusion overhang darkening directly beneath grass/snow lip
    addAOStrip(group, def.width, def.depth, -0.45, textures, disposables);

    // Scalloped Mario-style lip puffs along front edge
    const puffCount = Math.max(3, Math.floor(def.width / 1.45));
    const puffGeo = new THREE.SphereGeometry(0.32, 10, 8);
    disposables.push(puffGeo);
    for (let i = 0; i < puffCount; i++) {
      const px = -def.width / 2 + 0.45 + (i / (puffCount - 1)) * (def.width - 0.9);
      const puff = new THREE.Mesh(puffGeo, capMat);
      puff.scale.set(1.25, 0.62, 0.55);
      puff.position.set(px, -0.45 - (i % 2) * 0.08, def.depth / 2 + 0.04);
      group.add(puff);
    }

    // Dark enchanted grass tufts & glowing bioluminescent plants along BACK edge
    if (isGrass && def.width >= 5.5) {
      const tuftGeo = new THREE.ConeGeometry(0.13, 0.38, 5);
      const tuftMat = new THREE.MeshStandardMaterial({
        color: 0x0d5c3a,
        emissive: 0x059669,
        emissiveIntensity: 0.25,
        roughness: 0.65,
      });
      const stemGeo = new THREE.CylinderGeometry(0.03, 0.035, 0.3, 6);
      const blossomGeo = new THREE.SphereGeometry(0.12, 8, 6);
      const flowerColors = [0x34d399, 0x10b981, 0x22d3ee, 0xfde047];
      const flowerMats = flowerColors.map(
        (c) =>
          new THREE.MeshStandardMaterial({
            color: c,
            emissive: c,
            emissiveIntensity: 0.95,
            roughness: 0.28,
          }),
      );
      disposables.push(tuftGeo, tuftMat, stemGeo, blossomGeo, ...flowerMats);

      const tufts = Math.floor(def.width / 2.8);
      for (let t = 0; t < tufts; t++) {
        const tx = -def.width / 2 + 1.1 + t * 2.55;
        if (tx >= def.width / 2 - 0.9) continue;
        const bz = -def.depth / 2 + 0.48;
        const tuft = new THREE.Mesh(tuftGeo, tuftMat);
        tuft.position.set(tx, 0.16, bz);
        tuft.rotation.z = (t % 2 === 0 ? 1 : -1) * 0.12;
        group.add(tuft);

        if (t % 2 === 0) {
          const stem = new THREE.Mesh(stemGeo, tuftMat);
          stem.position.set(tx + 0.35, 0.14, bz + 0.08);
          const blossom = new THREE.Mesh(blossomGeo, flowerMats[t % flowerMats.length]);
          blossom.position.set(tx + 0.35, 0.3, bz + 0.08);
          blossom.scale.set(1.15, 0.72, 1.15);
          group.add(stem, blossom);
        }
      }
    }

    // Small decorative crystal ice spikes along back edge of snow platforms
    if (isSnow && def.width >= 6.5) {
      const cryGeo = new THREE.ConeGeometry(0.16, 0.62, 5);
      const cryMat = new THREE.MeshPhysicalMaterial({
        color: 0xbaf2ff,
        roughness: 0.14,
        clearcoat: 0.9,
        transparent: true,
        opacity: 0.85,
      });
      disposables.push(cryGeo, cryMat);
      for (const sx of [-def.width * 0.32, def.width * 0.34]) {
        const c1 = new THREE.Mesh(cryGeo, cryMat);
        c1.position.set(sx, 0.28, -def.depth / 2 + 0.48);
        c1.rotation.z = sx < 0 ? 0.18 : -0.18;
        group.add(c1);
      }
    }
  } else {
    // Crisp dark metallic beveled lip with glowing emerald/theme neon edge trim!
    const trimGeo = new THREE.BoxGeometry(def.width + 0.16, 0.18, def.depth + 0.16);
    const lipAccent = isLavaRock
      ? 0xff5500
      : isGold
      ? 0xfbbf24
      : theme.themeId === 'verification'
      ? 0x22d3ee
      : 0x10b981;
    const trimMat = new THREE.MeshStandardMaterial({
      color: isGold ? 0xfde047 : isStone ? 0x182630 : lipAccent,
      emissive: lipAccent,
      emissiveIntensity: isLavaRock ? 0.82 : isGold ? 0.32 : 0.62,
      roughness: isGold ? 0.22 : 0.34,
      metalness: isGold ? 0.88 : 0.62,
    });
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.y = -0.1;
    trim.receiveShadow = true;
    group.add(trim);
    addAOStrip(group, def.width, def.depth, -0.2, textures, disposables);
    disposables.push(trimGeo, trimMat);
  }

  // Optional Ornate Golden Treasure Archway on back edge (World 5 EarnOS Castle treasure rooms!)
  if (def.treasureArch) {
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.24,
      metalness: 0.82,
    });
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0x0c8df5,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.15,
      metalness: 0.2,
    });
    const pilGeo = new THREE.CylinderGeometry(0.24, 0.3, 3.6, 12);
    const archGeo = new THREE.TorusGeometry(Math.min(def.width * 0.32, 2.2), 0.24, 10, 24, Math.PI);
    const gemGeo = new THREE.OctahedronGeometry(0.32, 0);
    const span = Math.min(def.width * 0.32, 2.2);
    const bz = -def.depth / 2 + 0.55;

    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(pilGeo, pillarMat);
      p.position.set(sx * span, 1.8, bz);
      group.add(p);
    }
    const arch = new THREE.Mesh(archGeo, pillarMat);
    arch.position.set(0, 3.6, bz);
    group.add(arch);

    const gem = new THREE.Mesh(gemGeo, gemMat);
    gem.position.set(0, 3.6 + span, bz + 0.08);
    group.add(gem);

    disposables.push(pillarMat, gemMat, pilGeo, archGeo, gemGeo);
  }

  return { group, waterfallTex, mistPuffs, disposables };
}

/**
 * Builds an iconic golden "?" Mystery Block (or subtle hidden bonus block).
 */
export function createMysteryBoxMesh(
  def: MysteryBoxDef,
  textures: EarnOSTextureSet,
  castShadow: boolean,
): {
  group: THREE.Group;
  mesh: THREE.Mesh;
  activeMat: THREE.MeshPhysicalMaterial;
  usedMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  group.position.set(def.x, def.y, 0);

  const geo = new THREE.BoxGeometry(1.18, 1.18, 1.18);
  const activeMat = new THREE.MeshPhysicalMaterial({
    map: textures.mysteryBoxMap,
    color: def.hidden ? 0xffe066 : 0xffffff,
    emissive: new THREE.Color(def.hidden ? 0x38bdf8 : 0xf59e0b),
    emissiveIntensity: def.hidden ? 0.15 : 0.18,
    roughness: 0.3,
    metalness: 0.28,
    clearcoat: 0.45,
    transparent: Boolean(def.hidden),
    opacity: def.hidden ? 0.18 : 1.0,
  });

  const usedMat = new THREE.MeshStandardMaterial({
    map: textures.usedBoxMap,
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.35,
  });

  const mesh = new THREE.Mesh(geo, activeMat);
  mesh.castShadow = !def.hidden && castShadow;
  mesh.receiveShadow = !def.hidden;
  group.add(mesh);

  return { group, mesh, activeMat, usedMat };
}

/**
 * Builds a charming original Mario-style 3D patrolling enemy grounded at local y = 0.
 */
export function createEnemyMesh(
  def: EnemyDef,
  theme: LevelTheme,
  castShadow: boolean,
): EnemyVisual {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const disposables: Array<{ dispose: () => void }> = [];

  const capMat = new THREE.MeshPhysicalMaterial({
    color: def.kind === 'beetle' ? 0x2b364a : theme.enemyCapColor,
    roughness: def.kind === 'beetle' ? 0.22 : 0.42,
    metalness: def.kind === 'beetle' ? 0.45 : 0.05,
    clearcoat: def.kind === 'beetle' ? 0.9 : 0.3,
  });
  const bodyMat = new THREE.MeshStandardMaterial({
    color: theme.enemyBodyColor,
    roughness: 0.65,
  });
  const footMat = new THREE.MeshStandardMaterial({
    color: 0x3e2723,
    roughness: 0.75,
  });
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0a0d12 });
  const browMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.8 });
  const spotMat = new THREE.MeshStandardMaterial({ color: 0xfff8dc, roughness: 0.55 });
  disposables.push(capMat, bodyMat, footMat, eyeWhiteMat, pupilMat, browMat, spotMat);

  const footGeo = new THREE.SphereGeometry(0.22, 12, 10);
  const leftFoot = new THREE.Mesh(footGeo, footMat);
  leftFoot.scale.set(1.05, 0.7, 1.35);
  leftFoot.position.set(-0.24, 0.15, 0.04);
  leftFoot.castShadow = castShadow;

  const rightFoot = new THREE.Mesh(footGeo, footMat);
  rightFoot.scale.set(1.05, 0.7, 1.35);
  rightFoot.position.set(0.24, 0.15, 0.04);
  rightFoot.castShadow = castShadow;
  group.add(leftFoot, rightFoot);
  disposables.push(footGeo);

  if (def.kind === 'shroom') {
    const stalkGeo = new THREE.CylinderGeometry(0.32, 0.38, 0.42, 14);
    const stalk = new THREE.Mesh(stalkGeo, bodyMat);
    stalk.position.y = 0.4;
    stalk.castShadow = castShadow;
    body.add(stalk);

    const capGeo = new THREE.SphereGeometry(0.58, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.scale.set(1.05, 0.9, 1.0);
    cap.position.y = 0.54;
    cap.castShadow = castShadow;
    body.add(cap);

    const spotGeo = new THREE.SphereGeometry(0.12, 8, 6);
    const spotPositions = [
      [0, 1.03, 0.16],
      [-0.36, 0.84, 0.25],
      [0.36, 0.84, 0.25],
      [0.12, 0.82, -0.4],
    ];
    spotPositions.forEach(([sx, sy, sz]) => {
      const sp = new THREE.Mesh(spotGeo, spotMat);
      sp.scale.set(1, 0.55, 1);
      sp.position.set(sx, sy, sz);
      body.add(sp);
    });
    disposables.push(stalkGeo, capGeo, spotGeo);
  } else {
    const shellGeo = new THREE.SphereGeometry(0.52, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6);
    const shell = new THREE.Mesh(shellGeo, capMat);
    shell.scale.set(1.12, 0.95, 1.04);
    shell.position.y = 0.26;
    shell.castShadow = castShadow;
    body.add(shell);

    const rimGeo = new THREE.TorusGeometry(0.52, 0.08, 8, 18);
    rimGeo.rotateX(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, spotMat);
    rim.position.y = 0.28;
    body.add(rim);

    const faceGeo = new THREE.SphereGeometry(0.32, 12, 10);
    const face = new THREE.Mesh(faceGeo, bodyMat);
    face.scale.set(1.05, 0.85, 0.8);
    face.position.set(0, 0.36, 0.34);
    body.add(face);
    disposables.push(shellGeo, rimGeo, faceGeo);
  }

  const eyeGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const pupGeo = new THREE.SphereGeometry(0.055, 8, 6);
  const browGeo = new THREE.BoxGeometry(0.22, 0.055, 0.06);
  const zEye = def.kind === 'beetle' ? 0.58 : 0.36;
  const yEye = def.kind === 'beetle' ? 0.42 : 0.52;

  for (const side of [-1, 1]) {
    const ew = new THREE.Mesh(eyeGeo, eyeWhiteMat);
    ew.scale.set(0.85, 1.1, 0.6);
    ew.position.set(side * 0.14, yEye, zEye);
    const pu = new THREE.Mesh(pupGeo, pupilMat);
    pu.position.set(side * 0.12, yEye - 0.01, zEye + 0.05);
    const brow = new THREE.Mesh(browGeo, browMat);
    brow.position.set(side * 0.15, yEye + 0.12, zEye + 0.03);
    brow.rotation.z = side * -0.35;
    body.add(ew, pu, brow);
  }
  disposables.push(eyeGeo, pupGeo, browGeo);

  return { group, body, leftFoot, rightFoot, disposables };
}

/**
 * Builds crisp, telegraphed 3D hazards unique to Ice, Lava & Castle worlds.
 */
export function createHazardMesh(def: HazardDef): HazardVisual {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  group.position.set(def.x, def.y, 0);

  if (def.kind === 'icicle_spike') {
    const w = def.width ?? 1.8;
    const count = Math.max(2, Math.round(w / 0.52));
    const spikeGeo = new THREE.ConeGeometry(0.26, 0.96, 6);
    const spikeMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f7ff,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.28,
      roughness: 0.12,
      metalness: 0.12,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.92,
    });
    const baseGeo = new THREE.BoxGeometry(w + 0.12, 0.18, 0.72);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0.09;
    group.add(base);

    for (let i = 0; i < count; i++) {
      const sx = -w / 2 + 0.28 + (i / Math.max(1, count - 1)) * (w - 0.56);
      const sp = new THREE.Mesh(spikeGeo, spikeMat);
      sp.position.set(sx, 0.56, 0);
      sp.scale.set(0.95, 0.85 + (i % 2) * 0.26, 0.95);
      group.add(sp);
    }
    disposables.push(spikeGeo, spikeMat, baseGeo, baseMat);
    return { group, disposables };
  }

  if (def.kind === 'fireball') {
    const coreGeo = new THREE.SphereGeometry(0.46, 12, 10);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xfff3a1,
      emissive: 0xff5e00,
      emissiveIntensity: 1.6,
      roughness: 0.15,
    });
    const haloGeo = new THREE.SphereGeometry(0.62, 10, 8);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xff6b00,
      transparent: true,
      opacity: 0.42,
    });
    const orbMesh = new THREE.Mesh(coreGeo, coreMat);
    const halo = new THREE.Mesh(haloGeo, haloMat);
    orbMesh.add(halo);
    group.add(orbMesh);

    disposables.push(coreGeo, coreMat, haloGeo, haloMat);
    return { group, orbMesh, disposables };
  }

  // Spinning Mario-style Firebar!
  const pivotGeo = new THREE.BoxGeometry(0.76, 0.76, 0.76);
  const pivotMat = new THREE.MeshStandardMaterial({
    color: 0x3b2824,
    roughness: 0.65,
    metalness: 0.4,
  });
  const pivot = new THREE.Mesh(pivotGeo, pivotMat);
  group.add(pivot);

  const armGroup = new THREE.Group();
  const radius = def.radius ?? 2.3;
  const ballGeo = new THREE.SphereGeometry(0.3, 10, 8);
  const ballMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xff4500,
    emissiveIntensity: 1.45,
    roughness: 0.18,
  });
  const steps = 4;
  for (let s = 1; s <= steps; s++) {
    const b = new THREE.Mesh(ballGeo, ballMat);
    b.position.x = (s / steps) * radius;
    armGroup.add(b);
  }
  group.add(armGroup);

  disposables.push(pivotGeo, pivotMat, ballGeo, ballMat);
  return { group, armGroup, disposables };
}

/**
 * Builds the continuous animated floor sea beneath Lava (World 3) or Sky Kingdom (World 4).
 */
export function createWorldFloorLayer(
  level: LevelDef,
  textures: EarnOSTextureSet,
): FloorLayerVisual | null {
  const kind = level.theme.floorKind ?? 'none';
  if (kind === 'none') return null;

  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const totalW = level.castle.x + 120;

  if (kind === 'lava') {
    const scrollTex = textures.lavaMap.clone();
    scrollTex.needsUpdate = true;
    scrollTex.wrapS = THREE.RepeatWrapping;
    scrollTex.wrapT = THREE.RepeatWrapping;
    scrollTex.repeat.set(Math.max(8, Math.round(totalW / 12)), 4);

    const geo = new THREE.PlaneGeometry(totalW, 56);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      map: scrollTex,
      emissive: 0xff4d00,
      emissiveMap: scrollTex,
      emissiveIntensity: 0.95,
      roughness: 0.35,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(level.castle.x * 0.45, -4.6, -8);
    group.add(mesh);

    // Subtle warm magma rim underglow plane across chasm
    const glowLight = new THREE.HemisphereLight(0xff8c42, 0xe63900, 0.32);
    glowLight.position.set(0, -3, 0);
    group.add(glowLight);

    disposables.push(scrollTex, geo, mat);
    return { group, scrollTex, mesh, disposables };
  }

  if (kind === 'clouds') {
    // Moody moonlit dark storm-lit cloud sea beneath Reward Kingdom floating islands!
    const cloudGeo = new THREE.SphereGeometry(1, 12, 10);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0x0d1b24,
      emissive: 0x0f3b36,
      emissiveIntensity: 0.28,
      roughness: 0.92,
    });
    disposables.push(cloudGeo, cloudMat);

    for (let x = -28; x < level.castle.x + 48; x += 9.5) {
      const m = new THREE.Mesh(cloudGeo, cloudMat);
      const rx = 7.5 + ((Math.abs(x) * 3) % 5);
      const ry = 2.6 + ((Math.abs(x) * 7) % 3) * 0.7;
      m.scale.set(rx, ry, 7.2);
      m.position.set(x, -12.8 - ((Math.abs(x) * 11) % 3) * 0.8, -6 + ((x * 5) % 9) - 4);
      group.add(m);
    }

    return { group, disposables };
  }

  return null;
}

/**
 * Builds the fairytale EarnOS Castle (and massive royal Grand Citadel for World 5!).
 */
export function createEarnOSCastle(
  theme: LevelTheme,
  textures: EarnOSTextureSet,
  coinRes: EarnOSCoinResources,
  castShadow: boolean,
  grand = false,
): CastleVisual {
  const group = new THREE.Group();
  const flags: THREE.Mesh[] = [];
  const victoryBeams: THREE.Mesh[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.castleWallMap,
    color: theme.castleStoneColor,
    roughness: 0.48,
    metalness: 0.46,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: theme.castleRoofColor,
    emissive: theme.castleRoofColor,
    emissiveIntensity: 0.22,
    roughness: 0.28,
    metalness: 0.56,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: grand ? 0xfbbf24 : 0x10b981,
    emissive: grand ? 0xb45309 : 0x059669,
    emissiveIntensity: 0.38,
    roughness: 0.22,
    metalness: 0.85,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x050a10,
    emissive: 0x10b981,
    emissiveIntensity: 0.42,
    roughness: 0.7,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0x92400e,
    emissiveIntensity: 0.25,
    roughness: 0.2,
    metalness: 0.9,
  });
  const flagMat = new THREE.MeshStandardMaterial({
    color: grand ? 0xfbbf24 : 0x10b981,
    emissive: grand ? 0xd97706 : 0x059669,
    emissiveIntensity: 0.62,
    roughness: 0.4,
    side: THREE.DoubleSide,
  });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xfff3bf,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.88,
    roughness: 0.2,
  });
  disposables.push(stoneMat, roofMat, trimMat, doorMat, goldMat, flagMat, windowMat);

  const scale = grand ? 1.24 : 1.0;

  // Main keep block
  const keepGeo = new THREE.BoxGeometry(5.8 * scale, 5.2 * scale, 4.4 * scale);
  const keep = new THREE.Mesh(keepGeo, stoneMat);
  keep.position.set(0, 2.6 * scale, 0);
  keep.castShadow = castShadow;
  keep.receiveShadow = true;
  group.add(keep);

  // Upper central tower
  const towerGeo = new THREE.BoxGeometry(2.8 * scale, 3.3 * scale, 2.8 * scale);
  const tower = new THREE.Mesh(towerGeo, stoneMat);
  tower.position.set(0, 6.7 * scale, 0);
  tower.castShadow = castShadow;
  group.add(tower);

  const centerRoofGeo = new THREE.ConeGeometry(2.4 * scale, 3.1 * scale, 4);
  const centerRoof = new THREE.Mesh(centerRoofGeo, roofMat);
  centerRoof.position.set(0, 9.8 * scale, 0);
  centerRoof.rotation.y = Math.PI / 4;
  centerRoof.castShadow = castShadow;
  group.add(centerRoof);

  // Glowing castle windows
  const winGeo = new THREE.BoxGeometry(0.65 * scale, 1.05 * scale, 0.12);
  for (const sx of [-1.65, 1.65]) {
    const w = new THREE.Mesh(winGeo, windowMat);
    w.position.set(sx * scale, 3.4 * scale, 2.2 * scale + 0.02);
    group.add(w);
  }
  const topWin = new THREE.Mesh(winGeo, windowMat);
  topWin.position.set(0, 6.95 * scale, 1.42 * scale);
  group.add(topWin);

  // Battlement crenels along parapet
  const merlonGeo = new THREE.BoxGeometry(0.68 * scale, 0.72 * scale, 0.68 * scale);
  for (let i = -2; i <= 2; i++) {
    const mFront = new THREE.Mesh(merlonGeo, stoneMat);
    mFront.position.set(i * 1.18 * scale, 5.56 * scale, 1.88 * scale);
    const mBack = new THREE.Mesh(merlonGeo, stoneMat);
    mBack.position.set(i * 1.18 * scale, 5.56 * scale, -1.88 * scale);
    group.add(mFront, mBack);
  }

  // Twin side turrets (+ outer grand spire towers for World 5 EarnOS Castle!)
  const turretGeo = new THREE.CylinderGeometry(1.05 * scale, 1.12 * scale, 6.2 * scale, 14);
  const turretRoofGeo = new THREE.ConeGeometry(1.42 * scale, 2.6 * scale, 14);
  const poleGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.9, 8);
  const flagGeo = new THREE.PlaneGeometry(1.35 * scale, 0.66 * scale);
  disposables.push(
    keepGeo,
    towerGeo,
    centerRoofGeo,
    winGeo,
    merlonGeo,
    turretGeo,
    turretRoofGeo,
    poleGeo,
    flagGeo,
  );

  for (const sx of [-1, 1]) {
    const turret = new THREE.Mesh(turretGeo, stoneMat);
    turret.position.set(sx * 3.15 * scale, 3.1 * scale, 0.35);
    turret.castShadow = castShadow;
    turret.receiveShadow = true;
    group.add(turret);

    const roof = new THREE.Mesh(turretRoofGeo, roofMat);
    roof.position.set(sx * 3.15 * scale, 7.45 * scale, 0.35);
    roof.castShadow = castShadow;
    group.add(roof);

    const pole = new THREE.Mesh(poleGeo, goldMat);
    pole.position.set(sx * 3.15 * scale, 9.5 * scale, 0.35);
    group.add(pole);

    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.set(sx * 3.15 * scale + 0.68 * scale, 10.05 * scale, 0.35);
    group.add(flag);
    flags.push(flag);

    if (grand) {
      // Extra outer royal wings for the massive EarnOS Castle!
      const outerT = new THREE.Mesh(turretGeo, stoneMat);
      outerT.scale.set(0.84, 0.78, 0.84);
      outerT.position.set(sx * 5.25 * scale, 2.4 * scale, -0.65);
      outerT.castShadow = castShadow;
      group.add(outerT);

      const outerR = new THREE.Mesh(turretRoofGeo, goldMat);
      outerR.scale.set(0.88, 0.92, 0.88);
      outerR.position.set(sx * 5.25 * scale, 5.9 * scale, -0.65);
      group.add(outerR);
    }
  }

  // Center peak flagpole & flag
  const topPole = new THREE.Mesh(poleGeo, goldMat);
  topPole.position.set(0, 12.0 * scale, 0);
  group.add(topPole);
  const topFlag = new THREE.Mesh(flagGeo, flagMat);
  topFlag.position.set(0.68 * scale, 12.55 * scale, 0);
  group.add(topFlag);
  flags.push(topFlag);

  // Welcoming arched doorway
  const doorRectGeo = new THREE.BoxGeometry(1.8 * scale, 2.0 * scale, 0.32);
  const doorRect = new THREE.Mesh(doorRectGeo, doorMat);
  doorRect.position.set(0, 1.0 * scale, 2.18 * scale);
  group.add(doorRect);

  const doorArchGeo = new THREE.CylinderGeometry(
    0.9 * scale,
    0.9 * scale,
    0.32,
    18,
    1,
    false,
    0,
    Math.PI,
  );
  doorArchGeo.rotateZ(Math.PI / 2);
  doorArchGeo.rotateY(Math.PI / 2);
  const doorArch = new THREE.Mesh(doorArchGeo, doorMat);
  doorArch.position.set(0, 2.0 * scale, 2.18 * scale);
  group.add(doorArch);

  const archFrameGeo = new THREE.TorusGeometry(0.98 * scale, 0.14 * scale, 10, 22, Math.PI);
  const archFrame = new THREE.Mesh(archFrameGeo, trimMat);
  archFrame.position.set(0, 2.0 * scale, 2.26 * scale);
  group.add(archFrame);

  // Grand stone & royal carpet entry steps
  const stepGeo = new THREE.BoxGeometry(2.8 * scale, 0.24, 0.9);
  const stepMat = grand
    ? new THREE.MeshStandardMaterial({ map: textures.royalCarpetMap, roughness: 0.85 })
    : stoneMat;
  const step = new THREE.Mesh(stepGeo, stepMat);
  step.position.set(0, 0.12, 2.55 * scale);
  step.receiveShadow = true;
  group.add(step);
  if (grand) disposables.push(stepMat);

  // Official glowing rotating EarnOS Coin crest crowning the castle archway!
  const emblemCoin = createEarnOSCoinMesh(coinRes, castShadow);
  emblemCoin.scale.setScalar(grand ? 1.85 : 1.38);
  emblemCoin.position.set(0, 4.15 * scale, 2.55 * scale);
  group.add(emblemCoin);

  // Flanking coach lantern orbs
  const lanternGeo = new THREE.SphereGeometry(0.24 * scale, 10, 8);
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffedd5,
    emissive: 0xfbbf24,
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });
  for (const sx of [-1.45, 1.45]) {
    const lantern = new THREE.Mesh(lanternGeo, lanternMat);
    lantern.position.set(sx * scale, 2.35 * scale, 2.42 * scale);
    group.add(lantern);
  }

  // Celebratory vertical golden light beams (revealed during Victory Animation!)
  const beamGeo = new THREE.CylinderGeometry(0.45, 1.6, 28, 12, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: grand ? 0xfde047 : 0x38bdf8,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const bx of [-3.2 * scale, 0, 3.2 * scale]) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(bx, 14, -1.2);
    group.add(beam);
    victoryBeams.push(beam);
  }

  disposables.push(
    doorRectGeo,
    doorArchGeo,
    archFrameGeo,
    stepGeo,
    lanternGeo,
    lanternMat,
    beamGeo,
    beamMat,
  );

  return { group, flags, emblemCoin, victoryBeams, disposables };
}

/**
 * Builds vibrant, unique background scenery per world (zero floating cylinders!).
 */
export function buildFantasyBackground(
  level: LevelDef,
  castShadow: boolean,
): { group: THREE.Group; clouds: THREE.Group[]; disposables: Array<{ dispose: () => void }> } {
  const t = level.theme;
  const group = new THREE.Group();
  const clouds: THREE.Group[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const totalLen = level.castle.x + 58;
  const startX = -26;

  let seed = level.decorSeed * 9301 + 49297;
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  // 1. Distant Mountains / Volcanic Calderas / Castle Spires / Floating Sky Islets
  const mtnGeo = new THREE.ConeGeometry(1, 1, 7);
  const capGeo = new THREE.ConeGeometry(0.41, 0.4, 7);
  const mtnMat = new THREE.MeshStandardMaterial({
    color: t.mountainColor,
    roughness: 0.9,
    metalness: 0.04,
    flatShading: true,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: t.snowCapColor,
    emissive: t.themeId === 'verification' ? 0x0891b2 : 0x000000,
    emissiveIntensity: t.themeId === 'verification' ? 0.35 : 0,
    roughness: 0.65,
    flatShading: true,
  });
  disposables.push(mtnGeo, capGeo, mtnMat, capMat);

  if (t.themeId !== 'rewards') {
    for (let x = startX - 18; x < totalLen + 26; x += 17 + rand() * 11) {
      const h = 24 + rand() * 20;
      const r = 13 + rand() * 9;
      const z = -40 - rand() * 18;
      const mtn = new THREE.Group();
      mtn.position.set(x, -10 + h * 0.42, z);
      const body = new THREE.Mesh(mtnGeo, mtnMat);
      body.scale.set(r, h, r * 0.85);
      mtn.add(body);

      const cap = new THREE.Mesh(capGeo, capMat);
      cap.scale.set(r, h, r * 0.85);
      cap.position.y = h * 0.31;
      mtn.add(cap);
      group.add(mtn);
    }
  } else {
    // Distant floating sanctuary islands for Sky Kingdom!
    const bgIslandGeo = new THREE.ConeGeometry(1, 1.4, 7);
    bgIslandGeo.rotateX(Math.PI);
    const bgTopGeo = new THREE.CylinderGeometry(1.05, 0.98, 0.25, 8);
    const bgTopMat = new THREE.MeshStandardMaterial({ color: t.hillNearColor, roughness: 0.75 });
    const bgRockMat = new THREE.MeshStandardMaterial({ color: 0x131d26, roughness: 0.72, metalness: 0.24 });
    disposables.push(bgIslandGeo, bgTopGeo, bgTopMat, bgRockMat);

    for (let x = startX; x < totalLen + 22; x += 19 + rand() * 12) {
      const s = 3.2 + rand() * 3.8;
      const isl = new THREE.Group();
      isl.position.set(x, -2 + rand() * 10, -26 - rand() * 18);
      isl.scale.setScalar(s);
      const rock = new THREE.Mesh(bgIslandGeo, bgRockMat);
      rock.position.y = -0.7;
      const top = new THREE.Mesh(bgTopGeo, bgTopMat);
      isl.add(rock, top);
      group.add(isl);
    }
  }

  // 2. Layered Rolling Hills (meadow / city / verification / hq)
  if (t.themeId !== 'rewards') {
    const hillGeo = new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const hillFarMat = new THREE.MeshStandardMaterial({ color: t.hillFarColor, roughness: 0.85, metalness: 0.14 });
    const hillNearMat = new THREE.MeshStandardMaterial({ color: t.hillNearColor, roughness: 0.82, metalness: 0.12 });
    disposables.push(hillGeo, hillFarMat, hillNearMat);

    for (let x = startX - 10; x < totalLen + 20; x += 14 + rand() * 9) {
      const hill = new THREE.Mesh(hillGeo, hillFarMat);
      hill.scale.set(10 + rand() * 6, 8 + rand() * 7, 6 + rand() * 4);
      hill.position.set(x, -8.5, -24 - rand() * 7);
      group.add(hill);
    }

    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.4, 2.4, 8);
    const trunkMat = new THREE.MeshStandardMaterial({ color: t.treeTrunkColor, roughness: 0.82 });
    const pineConeGeo = new THREE.ConeGeometry(1.5, 2.6, 8);
    const leafBallGeo = new THREE.SphereGeometry(1.35, 12, 10);
    const leafMat = new THREE.MeshStandardMaterial({
      color: t.treeLeafColor,
      emissive: 0x059669,
      emissiveIntensity: t.themeId === 'meadow' ? 0.24 : 0.12,
      roughness: 0.68,
    });
    const spireGeo = new THREE.BoxGeometry(2.6, 9, 2.6);
    const spireRoofGeo = new THREE.ConeGeometry(2.1, 4.2, 4);
    const roofTintMat = new THREE.MeshStandardMaterial({
      color: t.castleRoofColor,
      roughness: 0.45,
      metalness: 0.2,
    });
    disposables.push(
      trunkGeo,
      trunkMat,
      pineConeGeo,
      leafBallGeo,
      leafMat,
      spireGeo,
      spireRoofGeo,
      roofTintMat,
    );

    for (let x = startX; x < totalLen + 10; x += 11 + rand() * 7) {
      const rx = 6.5 + rand() * 4.5;
      const ry = 5.0 + rand() * 4.2;
      const z = -12.5 - rand() * 5.0;
      const hill = new THREE.Mesh(hillGeo, hillNearMat);
      hill.scale.set(rx, ry, 5.2);
      hill.position.set(x, -8.2, z);
      hill.receiveShadow = castShadow;
      group.add(hill);

      const crestY = -8.2 + ry * 0.86;
      if (t.themeId === 'hq') {
        const tower = new THREE.Group();
        tower.position.set(x, crestY + 1.8, z - 2);
        const body = new THREE.Mesh(spireGeo, hillFarMat);
        const roof = new THREE.Mesh(spireRoofGeo, roofTintMat);
        roof.position.y = 6.6;
        roof.rotation.y = Math.PI / 4;
        tower.add(body, roof);
        group.add(tower);
      } else if (t.themeId === 'verification') {
        const spire = new THREE.Mesh(pineConeGeo, capMat);
        spire.scale.set(0.95, 1.9 + rand() * 1.4, 0.95);
        spire.position.set(x, crestY + 1.8, z);
        group.add(spire);
      } else if (t.themeId === 'meadow') {
        const treeCount = 1 + (rand() > 0.45 ? 1 : 0);
        for (let k = 0; k < treeCount; k++) {
          const tx = x + (k === 0 ? -1.4 : 2.1) * (0.7 + rand() * 0.6);
          const tScale = 0.8 + rand() * 0.5;
          const tree = new THREE.Group();
          tree.position.set(tx, crestY, z + (rand() - 0.5) * 1.4);
          tree.scale.setScalar(tScale);

          const trunk = new THREE.Mesh(trunkGeo, trunkMat);
          trunk.position.y = 1.1;
          tree.add(trunk);

          if (rand() > 0.45) {
            for (let tier = 0; tier < 3; tier++) {
              const cone = new THREE.Mesh(pineConeGeo, leafMat);
              const s = 1.15 - tier * 0.24;
              cone.scale.set(s, 0.92, s);
              cone.position.y = 2.4 + tier * 1.25;
              tree.add(cone);
            }
          } else {
            const c1 = new THREE.Mesh(leafBallGeo, leafMat);
            c1.position.set(0, 3.0, 0);
            const c2 = new THREE.Mesh(leafBallGeo, leafMat);
            c2.scale.setScalar(0.75);
            c2.position.set(-0.9, 2.55, 0.2);
            const c3 = new THREE.Mesh(leafBallGeo, leafMat);
            c3.scale.setScalar(0.72);
            c3.position.set(0.92, 2.6, -0.1);
            const c4 = new THREE.Mesh(leafBallGeo, leafMat);
            c4.scale.setScalar(0.78);
            c4.position.set(0, 3.85, 0.05);
            tree.add(c1, c2, c3, c4);
          }
          group.add(tree);
        }
      }
    }
  }

  // 3. Soft fluffy multi-sphere clouds drifting high across the sky
  const cloudPuffGeo = new THREE.SphereGeometry(1, 12, 10);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: t.cloudColor,
    roughness: 0.95,
    metalness: 0.0,
    emissive: new THREE.Color(t.cloudColor),
    emissiveIntensity: t.themeId === 'hq' ? 0.14 : 0.18,
  });
  disposables.push(cloudPuffGeo, cloudMat);

  for (let i = 0; i < 18; i++) {
    const cg = new THREE.Group();
    const cx = startX + (i / 18) * (totalLen + 40) + (rand() - 0.5) * 8;
    const cy = 8.4 + rand() * 9.0;
    const cz = -16 - rand() * 18;
    cg.position.set(cx, cy, cz);
    cg.scale.setScalar(0.9 + rand() * 0.65);

    const p1 = new THREE.Mesh(cloudPuffGeo, cloudMat);
    p1.scale.set(1.65, 1.05, 1.05);
    const p2 = new THREE.Mesh(cloudPuffGeo, cloudMat);
    p2.position.set(-1.3, -0.22, 0.1);
    p2.scale.set(1.15, 0.85, 0.9);
    const p3 = new THREE.Mesh(cloudPuffGeo, cloudMat);
    p3.position.set(1.35, -0.18, -0.1);
    p3.scale.set(1.2, 0.9, 0.95);
    const p4 = new THREE.Mesh(cloudPuffGeo, cloudMat);
    p4.position.set(0.25, 0.68, 0);
    p4.scale.set(1.05, 0.82, 0.85);
    cg.add(p1, p2, p3, p4);

    group.add(cg);
    clouds.push(cg);
  }

  // 4. Lightweight Volumetric Atmospheric Light Shafts (pure cinema, zero shadow cost!)
  const rayColor =
    t.themeId === 'rewards'
      ? 0xfbbf24
      : t.themeId === 'verification'
      ? 0x22d3ee
      : 0x10b981;
  const rayGeo = new THREE.CylinderGeometry(1.2, 5.8, 34, 10, 1, true);
  const rayMat = new THREE.MeshBasicMaterial({
    color: rayColor,
    transparent: true,
    opacity: 0.055,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(rayGeo, rayMat);
  for (let i = 0; i < 4; i++) {
    const ray = new THREE.Mesh(rayGeo, rayMat);
    ray.position.set(8 + i * (totalLen / 4.2), 11.5, -18);
    ray.rotation.z = -0.32;
    group.add(ray);
  }

  return { group, clouds, disposables };
}
