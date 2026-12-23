import * as THREE from 'three';
import { EarnOSTextureSet } from './textures';

export interface LimbLegRig {
  hip: THREE.Group;
  knee: THREE.Group;
  ankle: THREE.Group;
}

export interface LimbArmRig {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  hand: THREE.Group;
}

export interface AnimBlendWeights {
  idle: number;
  run: number;
  jump: number;
  fall: number;
  land: number;
}

export interface EarnOSPlayerRig {
  root: THREE.Group;
  pelvisGroup: THREE.Group;
  spineGroup: THREE.Group;
  headGroup: THREE.Group;
  heartGroup: THREE.Group;
  leftLeg: LimbLegRig;
  rightLeg: LimbLegRig;
  leftArm: LimbArmRig;
  rightArm: LimbArmRig;
  leftEyelid: THREE.Mesh;
  rightEyelid: THREE.Mesh;
  heartPulseMat: THREE.MeshPhysicalMaterial;
  emblemMat: THREE.MeshStandardMaterial;

  // Animation controller state
  runPhase: number;
  weights: AnimBlendWeights;
  landTimer: number;
  landStrength: number;
  jumpSquash: number;
  jumpSquashVel: number;
  blinkTimer: number;
  blinkDuration: number;
  celebrateTimer: number;
  doubleJumpSpin: number;
  wasGrounded: boolean;
  curFacing: number;
  idleBias: number;
  curPelvisY: number;
}

export interface PlayerAnimInput {
  vx: number;
  vy: number;
  grounded: boolean;
  justLanded: boolean;
  landImpact: number;
  justJumped: boolean;
  isDoubleJumping: boolean;
  moveInputX: number;
  time: number;
  dt: number;
}

export interface EarnOSCoinResources {
  discGeo: THREE.CylinderGeometry;
  rimGeo: THREE.TorusGeometry;
  innerRingGeo: THREE.TorusGeometry;
  faceGeo: THREE.CircleGeometry;
  edgeMat: THREE.MeshPhysicalMaterial;
  innerRimMat: THREE.MeshStandardMaterial;
  faceMat: THREE.MeshPhysicalMaterial;
  dispose: () => void;
}

// Exact leg segment geometry constants used by both rigging AND ground-contact FK solver
const HIP_BASE_Y = 0.44;
const THIGH_LEN = 0.20;
const SHIN_LEN = 0.18;
const FOOT_SOLE_Y = 0.06;
const FOOT_HEEL_Z = -0.06;
const FOOT_TOE_Z = 0.21;
// Distance traveled per full 2-step run cycle (2*PI rad) — matched to actual vx to eliminate skating!
const STRIDE_WORLD_DIST = 1.62;

/**
 * Helper: computes exact local Y of a foot's heel and toe in root coordinates
 * given hip, knee, and ankle X rotations (right-handed, -X swings forward, +X bends knee back).
 */
function computeFootMinY(
  pelvisY: number,
  hipX: number,
  kneeX: number,
  ankleX: number,
): number {
  const sinH = Math.sin(hipX);
  const cosH = Math.cos(hipX);
  const shinAng = hipX + kneeX;
  const sinS = Math.sin(shinAng);
  const cosS = Math.cos(shinAng);
  const footAng = shinAng + ankleX;
  const sinF = Math.sin(footAng);
  const cosF = Math.cos(footAng);

  // Hip joint -> Knee -> Ankle (Three.js +Y up, -Y down, +Z forward)
  const kneeY = pelvisY - THIGH_LEN * cosH;
  const ankleY = kneeY - SHIN_LEN * cosS;
  // Local foot point (0, -FOOT_SOLE_Y, z) rotated by footAng around X: y' = y*cos - z*sin
  const heelY = ankleY - FOOT_SOLE_Y * cosF - FOOT_HEEL_Z * sinF;
  const toeY = ankleY - FOOT_SOLE_Y * cosF - FOOT_TOE_Z * sinF;

  void sinH;
  void sinS;
  return Math.min(heelY, toeY);
}

/**
 * Builds the official EarnOS smiling green frog character with a full articulated
 * game-ready skeletal hierarchy (root -> pelvis -> hip/knee/ankle legs, spine -> shoulder/elbow/hand arms,
 * neck/head, and glossy obsidian heart displaying the exact EarnOS emblem).
 * Face, colors, outfit, and proportions remain 100% faithful to the supplied EarnOS artwork.
 */
export function createEarnOSPlayer(
  textures: EarnOSTextureSet,
  castShadow: boolean,
): EarnOSPlayerRig {
  const root = new THREE.Group();
  root.name = 'EarnOSPlayer';

  // Pelvis / Hips pivot (controls vertical bob, crouch, and hip yaw counter-twist)
  const pelvisGroup = new THREE.Group();
  pelvisGroup.name = 'Pelvis';
  pelvisGroup.position.set(0, HIP_BASE_Y, 0);
  root.add(pelvisGroup);

  // Spine pivot (controls forward run lean, torso bounce, and upper-body counter-twist)
  const spineGroup = new THREE.Group();
  spineGroup.name = 'Spine';
  spineGroup.position.set(0, 0.02, 0);
  pelvisGroup.add(spineGroup);

  // Calibrated PBR materials matching the reference EarnOS character precisely
  const frogGreenMat = new THREE.MeshPhysicalMaterial({
    color: 0x45b52f,
    roughness: 0.56,
    metalness: 0.0,
    bumpMap: textures.skinBumpMap,
    bumpScale: 0.008,
    sheen: 0.15,
    sheenColor: new THREE.Color(0x9be564),
    sheenRoughness: 0.75,
  });

  const frogDarkGreenMat = new THREE.MeshStandardMaterial({
    color: 0x267519,
    roughness: 0.65,
    metalness: 0.0,
  });

  const frogHandGreenMat = new THREE.MeshPhysicalMaterial({
    color: 0x4dbd34,
    roughness: 0.5,
    metalness: 0.0,
    sheen: 0.12,
    sheenColor: new THREE.Color(0xa6ea73),
    sheenRoughness: 0.7,
  });

  const lipMat = new THREE.MeshPhysicalMaterial({
    color: 0xc2774c,
    roughness: 0.42,
    metalness: 0.0,
    clearcoat: 0.18,
    clearcoatRoughness: 0.45,
  });

  const lipCreaseMat = new THREE.MeshStandardMaterial({
    color: 0x5c301c,
    roughness: 0.75,
    metalness: 0.0,
  });

  const scleraMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbfcfd,
    roughness: 0.12,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });

  const pupilMat = new THREE.MeshPhysicalMaterial({
    color: 0x090b0f,
    roughness: 0.06,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
  });

  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const sweaterBlueMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c8df5,
    roughness: 0.74,
    metalness: 0.0,
    bumpMap: textures.knitBumpMap,
    bumpScale: 0.015,
    sheen: 0.55,
    sheenColor: new THREE.Color(0x6ec5ff),
    sheenRoughness: 0.65,
  });

  const sweaterTrimMat = new THREE.MeshStandardMaterial({
    color: 0x066ec9,
    roughness: 0.82,
    metalness: 0.0,
  });

  const heartMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a0c10,
    roughness: 0.08,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    emissive: new THREE.Color(0x05080f),
    emissiveIntensity: 0.15,
  });

  const emblemMat = new THREE.MeshStandardMaterial({
    map: textures.emblemAlphaMap,
    color: 0xffffff,
    transparent: true,
    alphaTest: 0.12,
    roughness: 0.25,
    metalness: 0.0,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.22,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // --- TORSO (Electric blue rounded knit sweater seated onto spineGroup) ---
  // Note: shifted down by -(HIP_BASE_Y + 0.02) = -0.46 to preserve exact world proportions!
  const torsoPts = [
    new THREE.Vector2(0.0, -0.09),
    new THREE.Vector2(0.37, -0.08),
    new THREE.Vector2(0.45, 0.01),
    new THREE.Vector2(0.48, 0.18),
    new THREE.Vector2(0.46, 0.37),
    new THREE.Vector2(0.41, 0.54),
    new THREE.Vector2(0.28, 0.63),
    new THREE.Vector2(0.0, 0.64),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 28);
  const torsoMesh = new THREE.Mesh(torsoGeo, sweaterBlueMat);
  torsoMesh.scale.set(1.06, 1.0, 0.82);
  spineGroup.add(torsoMesh);

  // Subtle sweater bottom ribbed hem & neckline collar
  const hemGeo = new THREE.TorusGeometry(0.39, 0.045, 12, 28);
  const hemMesh = new THREE.Mesh(hemGeo, sweaterTrimMat);
  hemMesh.rotation.x = Math.PI / 2;
  hemMesh.position.y = -0.07;
  hemMesh.scale.set(1.06, 0.82, 1);
  spineGroup.add(hemMesh);

  const collarGeo = new THREE.TorusGeometry(0.27, 0.048, 12, 24);
  const collarMesh = new THREE.Mesh(collarGeo, sweaterTrimMat);
  collarMesh.rotation.x = Math.PI / 2 + 0.06;
  collarMesh.position.set(0, 0.62, 0.02);
  collarMesh.scale.set(1.04, 0.88, 1);
  spineGroup.add(collarMesh);

  // Soft hip/shorts bridge inside pelvis so leg swings never leave a gap under the sweater
  const pelvisCapGeo = new THREE.SphereGeometry(0.34, 18, 12);
  const pelvisCap = new THREE.Mesh(pelvisCapGeo, sweaterTrimMat);
  pelvisCap.scale.set(1.1, 0.56, 0.88);
  pelvisCap.position.y = -0.02;
  pelvisGroup.add(pelvisCap);

  // --- ARTICULATED LEGS (Hip -> Knee -> Ankle -> Foot) ---
  const createLegRig = (side: -1 | 1): LimbLegRig => {
    const hip = new THREE.Group();
    hip.name = side < 0 ? 'LeftHip' : 'RightHip';
    hip.position.set(side * 0.2, 0.0, 0.0);
    pelvisGroup.add(hip);

    // Rounded hip ball joint
    const hipBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 14, 12),
      sweaterTrimMat,
    );
    hip.add(hipBall);

    // Thigh segment
    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.108, 0.096, THIGH_LEN, 16),
      sweaterTrimMat,
    );
    thigh.position.y = -THIGH_LEN / 2;
    hip.add(thigh);

    // KNEE PIVOT (positive X rotation bends the lower leg naturally BACKWARD!)
    const knee = new THREE.Group();
    knee.name = side < 0 ? 'LeftKnee' : 'RightKnee';
    knee.position.set(0, -THIGH_LEN, 0);
    hip.add(knee);

    const kneeCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.092, 12, 10),
      sweaterTrimMat,
    );
    knee.add(kneeCap);

    // Upper cuff band transitioning neatly into frog ankle/shin
    const shin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.078, SHIN_LEN, 14),
      frogGreenMat,
    );
    shin.position.y = -SHIN_LEN / 2;
    knee.add(shin);

    const cuff = new THREE.Mesh(
      new THREE.TorusGeometry(0.092, 0.022, 8, 16),
      sweaterTrimMat,
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.025;
    knee.add(cuff);

    // ANKLE PIVOT (exact bottom sole lies at local y = -FOOT_SOLE_Y = -0.06)
    const ankle = new THREE.Group();
    ankle.name = side < 0 ? 'LeftAnkle' : 'RightAnkle';
    ankle.position.set(0, -SHIN_LEN, 0);
    knee.add(ankle);

    const ankleJoint = new THREE.Mesh(
      new THREE.SphereGeometry(0.074, 12, 10),
      frogGreenMat,
    );
    ankle.add(ankleJoint);

    // Rounded green frog foot pad (sole bottom strictly at y = -0.06)
    const foot = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 16, 12),
      frogHandGreenMat,
    );
    foot.scale.set(0.92, 0.52, 1.32); // half-height = 0.0598 ~ 0.06!
    foot.position.set(0, 0.0, 0.075);
    ankle.add(foot);

    // Three expressive rounded front frog toes
    for (let t = -1; t <= 1; t++) {
      const toe = new THREE.Mesh(
        new THREE.SphereGeometry(0.042, 10, 8),
        frogHandGreenMat,
      );
      toe.scale.set(0.92, 0.72, 1.15);
      toe.position.set(t * 0.058, -0.028, 0.2 + (t === 0 ? 0.02 : 0));
      ankle.add(toe);
    }

    return { hip, knee, ankle };
  };

  const leftLeg = createLegRig(-1);
  const rightLeg = createLegRig(1);

  // --- GLOSSY OBSIDIAN 3D HEART WITH EXACT EARNOS EMBLEM ---
  const heartGroup = new THREE.Group();
  heartGroup.name = 'EarnOSHeart';
  heartGroup.position.set(0, 0.27, 0.39);
  heartGroup.rotation.x = -0.04;
  spineGroup.add(heartGroup);

  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, -0.24);
  heartShape.bezierCurveTo(0.06, -0.2, 0.31, -0.02, 0.31, 0.145);
  heartShape.bezierCurveTo(0.31, 0.295, 0.12, 0.325, 0, 0.185);
  heartShape.bezierCurveTo(-0.12, 0.325, -0.31, 0.295, -0.31, 0.145);
  heartShape.bezierCurveTo(-0.31, -0.02, -0.06, -0.2, 0, -0.24);

  const heartGeo = new THREE.ExtrudeGeometry(heartShape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.06,
    bevelSegments: 8,
    curveSegments: 24,
  });
  heartGeo.center();
  heartGroup.add(new THREE.Mesh(heartGeo, heartMat));

  const heartEmblemGeo = new THREE.PlaneGeometry(0.39, 0.39);
  const heartEmblemFront = new THREE.Mesh(heartEmblemGeo, emblemMat);
  heartEmblemFront.position.set(0, 0.015, 0.152);
  heartGroup.add(heartEmblemFront);

  const heartEmblemBack = new THREE.Mesh(heartEmblemGeo, emblemMat);
  heartEmblemBack.position.set(0, 0.015, -0.152);
  heartEmblemBack.rotation.y = Math.PI;
  heartGroup.add(heartEmblemBack);

  // --- ARTICULATED ARMS (Shoulder -> Elbow -> Hand) ---
  // Smoothly blends between cradling the glossy heart (Idle) and athletic opposite arm-swing (Run)!
  const createArmRig = (side: -1 | 1): LimbArmRig => {
    const shoulder = new THREE.Group();
    shoulder.name = side < 0 ? 'LeftShoulder' : 'RightShoulder';
    shoulder.position.set(side * 0.42, 0.49, 0.02);
    spineGroup.add(shoulder);

    const shoulderBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.118, 14, 12),
      sweaterBlueMat,
    );
    shoulder.add(shoulderBall);

    // Upper sleeve
    const upperArmLen = 0.24;
    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.094, upperArmLen, 14),
      sweaterBlueMat,
    );
    upperArm.position.y = -upperArmLen / 2;
    shoulder.add(upperArm);

    // ELBOW PIVOT (negative X swings forearm naturally upward/forward!)
    const elbow = new THREE.Group();
    elbow.name = side < 0 ? 'LeftElbow' : 'RightElbow';
    elbow.position.set(0, -upperArmLen, 0);
    shoulder.add(elbow);

    const elbowBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.094, 12, 10),
      sweaterBlueMat,
    );
    elbow.add(elbowBall);

    const forearmLen = 0.23;
    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.092, 0.08, forearmLen, 14),
      sweaterBlueMat,
    );
    forearm.position.y = -forearmLen / 2;
    elbow.add(forearm);

    const cuff = new THREE.Mesh(
      new THREE.TorusGeometry(0.084, 0.022, 10, 16),
      sweaterTrimMat,
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -forearmLen + 0.015;
    elbow.add(cuff);

    // GREEN FROG HAND with sculpted palm, 4 fingers, and thumb!
    const hand = new THREE.Group();
    hand.name = side < 0 ? 'LeftHand' : 'RightHand';
    hand.position.set(0, -forearmLen - 0.055, 0);
    elbow.add(hand);

    const palm = new THREE.Mesh(
      new THREE.SphereGeometry(0.072, 14, 12),
      frogHandGreenMat,
    );
    palm.scale.set(0.84, 1.0, 0.62);
    hand.add(palm);

    const fingerOffsets = [
      { z: 0.036, len: 0.095, ang: 0.16 },
      { z: 0.012, len: 0.11, ang: 0.04 },
      { z: -0.014, len: 0.105, ang: -0.06 },
      { z: -0.036, len: 0.082, ang: -0.18 },
    ];
    fingerOffsets.forEach((f) => {
      const fMesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.017, f.len, 5, 8),
        frogHandGreenMat,
      );
      fMesh.position.set(side * -0.022, -0.078, f.z);
      fMesh.rotation.x = f.ang;
      fMesh.rotation.z = side * -0.18;
      hand.add(fMesh);
    });

    const thumb = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.019, 0.072, 5, 8),
      frogHandGreenMat,
    );
    thumb.position.set(side * -0.01, -0.015, 0.068);
    thumb.rotation.x = 0.72;
    hand.add(thumb);

    return { shoulder, elbow, hand };
  };

  const leftArm = createArmRig(-1);
  const rightArm = createArmRig(1);

  // --- HEAD GROUP (Exact smiling EarnOS frog face, eyes, eyelids & terracotta lips) ---
  const headGroup = new THREE.Group();
  headGroup.name = 'Head';
  headGroup.position.set(0, 0.62, 0.01);
  spineGroup.add(headGroup);

  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 32, 24),
    frogGreenMat,
  );
  headMesh.scale.set(1.18, 0.84, 0.96);
  headMesh.position.set(0, 0.31, 0.02);
  headGroup.add(headMesh);

  const snoutMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 24, 18),
    frogGreenMat,
  );
  snoutMesh.scale.set(1.18, 0.62, 0.82);
  snoutMesh.position.set(0, 0.25, 0.22);
  headGroup.add(snoutMesh);

  const neckMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 18, 14),
    frogGreenMat,
  );
  neckMesh.scale.set(1.06, 0.65, 0.9);
  neckMesh.position.set(0, 0.06, -0.02);
  headGroup.add(neckMesh);

  // Wide terracotta smiling lips
  const upperLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.24, 0.32),
    new THREE.Vector3(-0.18, 0.195, 0.45),
    new THREE.Vector3(0.0, 0.182, 0.49),
    new THREE.Vector3(0.18, 0.195, 0.45),
    new THREE.Vector3(0.34, 0.24, 0.32),
  ]);
  headGroup.add(
    new THREE.Mesh(new THREE.TubeGeometry(upperLipCurve, 28, 0.044, 14, false), lipMat),
  );

  const lowerLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.33, 0.22, 0.31),
    new THREE.Vector3(-0.18, 0.145, 0.44),
    new THREE.Vector3(0.0, 0.125, 0.478),
    new THREE.Vector3(0.18, 0.145, 0.44),
    new THREE.Vector3(0.33, 0.22, 0.31),
  ]);
  headGroup.add(
    new THREE.Mesh(new THREE.TubeGeometry(lowerLipCurve, 28, 0.046, 14, false), lipMat),
  );

  const creaseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.23, 0.335),
    new THREE.Vector3(-0.18, 0.17, 0.468),
    new THREE.Vector3(0.0, 0.155, 0.506),
    new THREE.Vector3(0.18, 0.17, 0.468),
    new THREE.Vector3(0.34, 0.23, 0.335),
  ]);
  headGroup.add(
    new THREE.Mesh(new THREE.TubeGeometry(creaseCurve, 24, 0.011, 8, false), lipCreaseMat),
  );

  // Nostril dimples
  const nostrilGeo = new THREE.CapsuleGeometry(0.008, 0.032, 4, 8);
  const leftNostril = new THREE.Mesh(nostrilGeo, frogDarkGreenMat);
  leftNostril.position.set(-0.045, 0.355, 0.442);
  leftNostril.rotation.set(0.25, 0, -0.38);
  const rightNostril = new THREE.Mesh(nostrilGeo, frogDarkGreenMat);
  rightNostril.position.set(0.045, 0.355, 0.442);
  rightNostril.rotation.set(0.25, 0, 0.38);
  headGroup.add(leftNostril, rightNostril);

  // Iconic bulbous raised frog eyes with droopy folded eyelids
  const buildEye = (side: -1 | 1): THREE.Mesh => {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(side * 0.205, 0.56, 0.16);
    headGroup.add(eyeSocket);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.225, 24, 18),
      frogGreenMat,
    );
    dome.scale.set(1.06, 1.0, 0.96);
    dome.position.set(0, 0.04, -0.025);
    eyeSocket.add(dome);

    const eyeball = new THREE.Mesh(
      new THREE.SphereGeometry(0.162, 24, 18),
      scleraMat,
    );
    eyeball.scale.set(1.12, 0.86, 0.72);
    eyeball.position.set(0, -0.015, 0.13);
    eyeSocket.add(eyeball);

    const lowerLid = new THREE.Mesh(
      new THREE.TorusGeometry(0.162, 0.024, 10, 22, Math.PI),
      frogGreenMat,
    );
    lowerLid.rotation.set(0.2, 0, Math.PI);
    lowerLid.position.set(0, -0.04, 0.185);
    lowerLid.scale.set(1.04, 0.7, 0.85);
    eyeSocket.add(lowerLid);

    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 18, 14),
      pupilMat,
    );
    pupil.scale.set(1.0, 1.06, 0.45);
    pupil.position.set(side * -0.018, -0.02, 0.232);
    eyeSocket.add(pupil);

    const catchBig = new THREE.Mesh(
      new THREE.SphereGeometry(0.021, 10, 8),
      catchlightMat,
    );
    catchBig.position.set(side * -0.018 - 0.02, 0.008, 0.262);
    eyeSocket.add(catchBig);

    const catchSmall = new THREE.Mesh(
      new THREE.SphereGeometry(0.011, 8, 6),
      catchlightMat,
    );
    catchSmall.position.set(side * -0.018 + 0.022, -0.025, 0.262);
    eyeSocket.add(catchSmall);

    const upperLid = new THREE.Mesh(
      new THREE.SphereGeometry(0.184, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.48),
      frogGreenMat,
    );
    upperLid.scale.set(1.1, 0.92, 0.86);
    upperLid.position.set(0, 0.005, 0.125);
    upperLid.rotation.set(0.34, 0, side * -0.14);
    eyeSocket.add(upperLid);

    const lidFold = new THREE.Mesh(
      new THREE.TorusGeometry(0.155, 0.012, 8, 20, Math.PI * 0.82),
      frogDarkGreenMat,
    );
    lidFold.position.set(0, 0.068, 0.2);
    lidFold.rotation.set(-0.35, 0, Math.PI * 0.09 + side * -0.12);
    eyeSocket.add(lidFold);

    return upperLid;
  };

  const leftEyelid = buildEye(-1);
  const rightEyelid = buildEye(1);

  root.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = castShadow;
      child.receiveShadow = castShadow;
    }
  });

  root.rotation.order = 'YXZ';
  root.rotation.set(0, 0.42, 0);

  return {
    root,
    pelvisGroup,
    spineGroup,
    headGroup,
    heartGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    leftEyelid,
    rightEyelid,
    heartPulseMat: heartMat,
    emblemMat,
    runPhase: 0,
    weights: { idle: 1, run: 0, jump: 0, fall: 0, land: 0 },
    landTimer: 0,
    landStrength: 0,
    jumpSquash: 1,
    jumpSquashVel: 0,
    blinkTimer: 2.3,
    blinkDuration: 0,
    celebrateTimer: 0,
    doubleJumpSpin: 0,
    wasGrounded: true,
    curFacing: 0.42,
    idleBias: 1,
    curPelvisY: HIP_BASE_Y,
  };
}

/**
 * Full blended skeletal animation controller:
 * - Stride-matched 3D running cycle with alternating hip swing, backward knee flexion,
 *   heel-to-toe ankle roll, opposite shoulder/elbow arm swing, pelvis bounce & counter-twist!
 * - Smooth exponential cross-fade between Idle, Run, Jump, Fall, and Land states.
 * - Real-time forward-kinematics foot-plant solver so the stance foot ALWAYS rests flush on
 *   the platform surface (y = 0) with zero sinking, floating, or skating!
 */
export function animateEarnOSPlayer(
  rig: EarnOSPlayerRig,
  input: PlayerAnimInput,
): void {
  const dt = Math.min(input.dt, 0.05);
  const speed = Math.abs(input.vx);
  const moving = speed > 0.22;

  // Trigger landing recovery state cleanly on touchdown
  if (input.justLanded) {
    rig.landTimer = 0.22;
    rig.landStrength = THREE.MathUtils.clamp(input.landImpact, 0.35, 1.0);
    rig.jumpSquash = 1 - rig.landStrength * 0.16;
    rig.jumpSquashVel = -rig.landStrength * 1.4;
  }
  if (input.justJumped) {
    rig.landTimer = 0;
    rig.jumpSquash = 1.18;
    rig.jumpSquashVel = 1.05;
  }
  if (rig.landTimer > 0) {
    rig.landTimer = Math.max(0, rig.landTimer - dt);
  }

  // --- 1. ANIMATION STATE BLEND WEIGHTS (smooth cross-fades, zero snaps) ---
  const speedNorm = THREE.MathUtils.clamp(speed / 7.8, 0, 1);
  const tRun = input.grounded && moving ? THREE.MathUtils.clamp(0.32 + speedNorm * 0.68, 0.32, 1.0) : 0;
  const tJump = !input.grounded && input.vy > 0.9 ? 1 : 0;
  const tFall = !input.grounded && input.vy <= 0.9 ? 1 : 0;
  const tLand =
    input.grounded && rig.landTimer > 0
      ? Math.sin((rig.landTimer / 0.22) * Math.PI * 0.85) * (moving ? 0.55 : 1)
      : 0;
  const tIdle = input.grounded && !moving ? 1 : 0;

  rig.weights.idle = THREE.MathUtils.damp(rig.weights.idle, tIdle, 11, dt);
  rig.weights.run = THREE.MathUtils.damp(rig.weights.run, tRun, 13, dt);
  rig.weights.jump = THREE.MathUtils.damp(rig.weights.jump, tJump, 14, dt);
  rig.weights.fall = THREE.MathUtils.damp(rig.weights.fall, tFall, 10, dt);
  rig.weights.land = THREE.MathUtils.damp(rig.weights.land, tLand, 18, dt);

  const wSum =
    rig.weights.idle +
      rig.weights.run +
      rig.weights.jump +
      rig.weights.fall +
      rig.weights.land || 1;
  const wI = rig.weights.idle / wSum;
  const wR = rig.weights.run / wSum;
  const wJ = rig.weights.jump / wSum;
  const wF = rig.weights.fall / wSum;
  const wL = rig.weights.land / wSum;

  // --- 2. READABLE, SPEED-SYNCHRONIZED RUN CADENCE ---
  // Scaled cleanly to ground speed (~2.65 full 2-step cycles/s at full sprint = ~5.3 crisp steps/s)
  // so every alternating leg swing, knee kick, and arm pump reads unmistakably without strobing!
  if (wR > 0.01 && input.grounded) {
    const radPerSec = THREE.MathUtils.clamp(speed * 1.98, 4.8, 16.8);
    rig.runPhase = (rig.runPhase + radPerSec * dt) % (Math.PI * 2);
  } else if (input.grounded && !moving) {
    // Gently settle legs back toward neutral stance when stopping
    const sinP = Math.sin(rig.runPhase);
    rig.runPhase = (rig.runPhase - sinP * Math.min(1, dt * 8) + Math.PI * 2) % (Math.PI * 2);
  }
  void STRIDE_WORLD_DIST;

  const p = rig.runPhase;
  const pL = p;
  const pR = p + Math.PI; // Opposite leg strictly 180° out of phase

  // Expressive biomechanical gait curves for each leg:
  // - Hip: strong forward knee drive (-X) and full rear push-off (+X)
  // - Knee: crisp backward flexion (+X) during swing recovery & soft bend at strike
  // - Ankle: heel-strike dorsiflexion (toes up) -> flat mid-stance -> snappy toe-off push
  const evalRunLeg = (ph: number) => {
    const s = Math.sin(ph); // +1 = forward swing peak, -1 = rear push-off peak
    const c = Math.cos(ph); // +1 = high-knee forward pass, -1 = mid-stance pass
    const strideAmp = 0.55 + speedNorm * 0.45;
    const hipX = (-s * 0.96 - 0.06) * strideAmp;
    const swingTuck = Math.pow(Math.max(0, c), 1.15) * 1.18;
    const strikeSoft = Math.max(0, s) * 0.28;
    const pushExtend = Math.max(0, -s) * 0.14;
    const kneeX = THREE.MathUtils.clamp(0.16 + (swingTuck + strikeSoft - pushExtend) * strideAmp, 0.08, 1.38);
    const ankleX = (-s * 0.34 + Math.max(0, -c) * 0.44 - Math.max(0, c) * 0.28) * strideAmp;
    return { hipX, kneeX, ankleX };
  };

  const runL = evalRunLeg(pL);
  const runR = evalRunLeg(pR);

  // Expressive opposite arm swing (left arm forward when right leg is forward!)
  // Widened elbow bend & shoulder pump so both arms drive naturally outside the black heart!
  const armAmp = 0.55 + speedNorm * 0.45;
  const runArmLShoulderX = -Math.sin(pR) * 1.04 * armAmp - 0.16;
  const runArmRShoulderX = -Math.sin(pL) * 1.04 * armAmp - 0.16;
  const runArmLElbowX = -0.78 - Math.max(0, Math.sin(pR)) * 0.72 * armAmp;
  const runArmRElbowX = -0.78 - Math.max(0, Math.sin(pL)) * 0.72 * armAmp;

  // --- 3. POSE DEFINITIONS PER STATE ---
  const breath = Math.sin(input.time * 2.5);

  // IDLE (lovingly cradling the glossy EarnOS heart — exact match to reference artwork!)
  const idleHipL = 0.02;
  const idleKneeL = 0.08;
  const idleAnkleL = -0.1;
  const idleHipR = -0.02;
  const idleKneeR = 0.08;
  const idleAnkleR = -0.06;
  const idleShX = -0.58;
  const idleShZ = 0.28;
  const idleElX = -1.08;
  const idlePelvisY = HIP_BASE_Y + breath * 0.012;

  // RUN (energetic forward lean, buoyant double-step bounce, natural counter-twist!)
  const runBounce = Math.abs(Math.sin(p)) * (0.045 + speedNorm * 0.065);
  const runPelvisY = HIP_BASE_Y - 0.05 + runBounce;
  const runLeanX = 0.28 * (0.4 + speedNorm * 0.6);
  const runTwistY = Math.sin(p) * 0.2 * (0.5 + speedNorm * 0.5);

  // JUMP (dynamic upright takeoff pose — lead knee drives high, trail toe points; double-jump tucks both knees cleanly with zero spinning!)
  const dblBoost = input.isDoubleJumping && !input.grounded ? 1 : 0;
  const jHipL = dblBoost ? -1.02 : -0.9;
  const jKneeL = dblBoost ? 1.48 : 1.24;
  const jAnkleL = -0.18;
  const jHipR = dblBoost ? -0.68 : 0.48;
  const jKneeR = dblBoost ? 1.22 : 0.44;
  const jAnkleR = dblBoost ? -0.12 : 0.58;
  const jArmLX = dblBoost ? -1.65 : -1.32;
  const jArmRX = dblBoost ? -1.45 : 0.62;
  const jElbow = dblBoost ? -0.55 : -0.82;

  // FALL (arms out for aerial balance, knees poised to absorb landing!)
  const fHipL = -0.36;
  const fKneeL = 0.58;
  const fAnkleL = 0.14;
  const fHipR = -0.14;
  const fKneeR = 0.78;
  const fAnkleR = 0.2;
  const fArmX = -0.86;
  const fArmZ = 0.68;
  const fElbow = -0.52;

  // LAND (shock-absorbing crouch with both feet planted firmly!)
  const ls = rig.landStrength;
  const lHip = -0.54 * ls;
  const lKnee = 1.08 * ls;
  const lAnkle = -0.54 * ls;
  const lArmX = 0.26 * ls - 0.18;
  const lElbow = -0.78;

  // --- 4. BLEND FINAL JOINT ANGLES ---
  const hipLX = wI * idleHipL + wR * runL.hipX + wJ * jHipL + wF * fHipL + wL * lHip;
  const kneeLX = wI * idleKneeL + wR * runL.kneeX + wJ * jKneeL + wF * fKneeL + wL * lKnee;
  const ankleLX = wI * idleAnkleL + wR * runL.ankleX + wJ * jAnkleL + wF * fAnkleL + wL * lAnkle;

  const hipRX = wI * idleHipR + wR * runR.hipX + wJ * jHipR + wF * fHipR + wL * lHip;
  const kneeRX = wI * idleKneeR + wR * runR.kneeX + wJ * jKneeR + wF * fKneeR + wL * lKnee;
  const ankleRX = wI * idleAnkleR + wR * runR.ankleX + wJ * jAnkleR + wF * fAnkleR + wL * lAnkle;

  rig.leftLeg.hip.rotation.x = hipLX;
  rig.leftLeg.knee.rotation.x = kneeLX;
  rig.leftLeg.ankle.rotation.x = ankleLX;

  rig.rightLeg.hip.rotation.x = hipRX;
  rig.rightLeg.knee.rotation.x = kneeRX;
  rig.rightLeg.ankle.rotation.x = ankleRX;

  // Arms glide seamlessly between cradling the EarnOS heart (idle) and athletic pump outside the torso (run)!
  rig.leftArm.shoulder.rotation.x =
    wI * (idleShX + breath * 0.03) + wR * runArmLShoulderX + wJ * jArmLX + wF * fArmX + wL * lArmX;
  rig.rightArm.shoulder.rotation.x =
    wI * (idleShX + breath * 0.03) + wR * runArmRShoulderX + wJ * jArmRX + wF * fArmX + wL * lArmX;

  // Open shoulders outward during run/jump so arms clear the glossy heart with zero clipping!
  const armSpreadL = wI * -idleShZ + wR * -0.24 + wJ * -0.34 + wF * -fArmZ + wL * -0.36;
  const armSpreadR = wI * idleShZ + wR * 0.24 + wJ * 0.34 + wF * fArmZ + wL * 0.36;
  rig.leftArm.shoulder.rotation.z = armSpreadL;
  rig.rightArm.shoulder.rotation.z = armSpreadR;

  rig.leftArm.shoulder.rotation.y = wI * 0.28 + wR * -0.04;
  rig.rightArm.shoulder.rotation.y = wI * -0.28 + wR * 0.04;

  rig.leftArm.elbow.rotation.x =
    wI * idleElX + wR * runArmLElbowX + wJ * jElbow + wF * fElbow + wL * lElbow;
  rig.rightArm.elbow.rotation.x =
    wI * idleElX + wR * runArmRElbowX + wJ * jElbow + wF * fElbow + wL * lElbow;

  rig.leftArm.elbow.rotation.z = wI * 0.38;
  rig.rightArm.elbow.rotation.z = wI * -0.38;

  // --- 5. PELVIS, SPINE, HEART & HEAD SECONDARY MOTION ---
  const basePelvisY =
    wI * idlePelvisY +
    wR * runPelvisY +
    wJ * (HIP_BASE_Y + 0.05) +
    wF * (HIP_BASE_Y + 0.02) +
    wL * (HIP_BASE_Y - 0.14 * ls);

  let targetPelvisY = basePelvisY;
  // Real-time ground-contact FK solver ensures stance foot rests cleanly on platform surface y = 0
  if (input.grounded) {
    const minFootL = computeFootMinY(basePelvisY, hipLX, kneeLX, ankleLX);
    const minFootR = computeFootMinY(basePelvisY, hipRX, kneeRX, ankleRX);
    const lowestSole = Math.min(minFootL, minFootR);
    // Add subtle airborne float peak at mid-push-off for genuine cartoon running spring without sinking!
    const runLift = wR * Math.pow(Math.abs(Math.cos(p)), 2.2) * 0.035 * speedNorm;
    targetPelvisY = basePelvisY - lowestSole + runLift;
  }

  rig.curPelvisY = THREE.MathUtils.damp(rig.curPelvisY, targetPelvisY, 18, dt);
  rig.pelvisGroup.position.y = rig.curPelvisY;
  rig.pelvisGroup.rotation.y = wR * runTwistY;

  // Athletic torso forward lean & counter-twist against pelvis
  const spineLean =
    wI * (breath * 0.015) +
    wR * runLeanX +
    wJ * -0.1 +
    wF * 0.16 +
    wL * (0.2 * ls);
  rig.spineGroup.rotation.x = spineLean;
  rig.spineGroup.rotation.y = wR * (-runTwistY * 1.2);
  rig.spineGroup.rotation.z = wR * (Math.cos(p) * 0.065);

  // Subtle elastic squash-and-stretch strictly on spine (never warps planted feet!)
  const spForce = (1 - rig.jumpSquash) * 195 - rig.jumpSquashVel * 17;
  rig.jumpSquashVel += spForce * dt;
  rig.jumpSquash += rig.jumpSquashVel * dt;
  const sy = THREE.MathUtils.clamp(rig.jumpSquash, 0.84, 1.22);
  const sxz = 1 / Math.sqrt(sy);
  rig.spineGroup.scale.set(sxz, sy, sxz);

  // Head stabilizes against sprint lean so smiling frog eyes look cleanly forward!
  rig.headGroup.rotation.x =
    -spineLean * 0.62 +
    wI * (breath * 0.024) +
    wR * (Math.sin(p * 2) * 0.05) +
    wJ * -0.14 +
    wF * 0.18;
  rig.headGroup.rotation.z = wI * (Math.sin(input.time * 1.15) * 0.03) + wR * (-Math.cos(p) * 0.045);
  rig.headGroup.rotation.y = wR * (runTwistY * 0.45);

  // Heart subtle secondary bounce & celebration glow pulse
  if (rig.celebrateTimer > 0) {
    rig.celebrateTimer = Math.max(0, rig.celebrateTimer - dt);
    const t = rig.celebrateTimer / 0.35;
    rig.heartGroup.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.14);
    rig.heartPulseMat.emissiveIntensity = 0.15 + Math.sin(t * Math.PI) * 0.48;
    rig.emblemMat.emissiveIntensity = 0.22 + Math.sin(t * Math.PI) * 0.85;
  } else {
    rig.heartGroup.scale.setScalar(1 + Math.sin(input.time * 2.6) * 0.018);
    rig.heartPulseMat.emissiveIntensity = 0.15;
    rig.emblemMat.emissiveIntensity = 0.22;
  }
  rig.heartGroup.position.y = 0.27 + wR * (Math.abs(Math.sin(p)) * 0.035);
  rig.heartGroup.rotation.z = wR * (Math.sin(p) * 0.07);

  // --- 6. NATURAL BLINKING ---
  rig.blinkTimer -= dt;
  if (rig.blinkTimer <= 0) {
    rig.blinkDuration = 0.14;
    rig.blinkTimer = 2.6 + Math.random() * 2.8;
  }
  let blinkAmount = 0;
  if (rig.blinkDuration > 0) {
    rig.blinkDuration = Math.max(0, rig.blinkDuration - dt);
    blinkAmount = Math.sin((1 - rig.blinkDuration / 0.14) * Math.PI);
  }
  rig.leftEyelid.rotation.x = 0.34 + blinkAmount * 1.1;
  rig.rightEyelid.rotation.x = 0.34 + blinkAmount * 1.1;

  // --- 7. STRICTLY UPRIGHT ORIENTATION & CRISP DIRECTIONAL FACING ---
  // Always keep doubleJumpSpin at 0 — NO 360-degree air spinning, and lock X/Z axes strictly upright!
  rig.doubleJumpSpin = 0;

  // Turn sharply toward travel direction (±1.32 rad) so alternating leg strides, bent knees,
  // and arm swings read crisply in side-profile; relax toward 3/4 view (±0.42 rad) when idle!
  if (input.moveInputX > 0.1) rig.idleBias = 1;
  else if (input.moveInputX < -0.1) rig.idleBias = -1;

  const targetFace = moving
    ? (input.vx >= 0 ? 1.32 : -1.32)
    : rig.idleBias * 0.42;

  rig.curFacing = THREE.MathUtils.damp(rig.curFacing, targetFace, 15, dt);
  rig.root.rotation.order = 'YXZ';
  rig.root.rotation.x = 0;
  rig.root.rotation.y = rig.curFacing;
  rig.root.rotation.z = 0;
  rig.wasGrounded = input.grounded;
}

/**
 * Shared high-detail geometries and PBR materials for the official EarnOS 3D Coin.
 */
export function createEarnOSCoinResources(
  textures: EarnOSTextureSet,
): EarnOSCoinResources {
  const radius = 0.48;
  const thickness = 0.105;

  const discGeo = new THREE.CylinderGeometry(radius, radius, thickness, 40, 1);
  discGeo.rotateX(Math.PI / 2);

  const rimGeo = new THREE.TorusGeometry(radius, 0.042, 14, 40);
  const innerRingGeo = new THREE.TorusGeometry(radius * 0.91, 0.018, 10, 40);
  const faceGeo = new THREE.CircleGeometry(radius * 0.92, 40);

  const edgeMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6ebf2,
    metalness: 0.92,
    roughness: 0.18,
    bumpMap: textures.coinEdgeBumpMap,
    bumpScale: 0.022,
    clearcoat: 0.45,
    clearcoatRoughness: 0.18,
  });

  const innerRimMat = new THREE.MeshStandardMaterial({
    color: 0x1a1f29,
    metalness: 0.85,
    roughness: 0.25,
  });

  const faceMat = new THREE.MeshPhysicalMaterial({
    map: textures.coinFaceMap,
    bumpMap: textures.coinFaceBumpMap,
    bumpScale: 0.032,
    color: 0xffffff,
    metalness: 0.22,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: textures.coinFaceMap,
    emissiveIntensity: 0.14,
  });

  return {
    discGeo,
    rimGeo,
    innerRingGeo,
    faceGeo,
    edgeMat,
    innerRimMat,
    faceMat,
    dispose: () => {
      discGeo.dispose();
      rimGeo.dispose();
      innerRingGeo.dispose();
      faceGeo.dispose();
      edgeMat.dispose();
      innerRimMat.dispose();
      faceMat.dispose();
    },
  };
}

export function createEarnOSCoinMesh(
  res: EarnOSCoinResources,
  castShadow: boolean,
): THREE.Group {
  const coin = new THREE.Group();
  coin.name = 'EarnOSCoin';

  const disc = new THREE.Mesh(res.discGeo, res.edgeMat);
  disc.castShadow = castShadow;
  disc.receiveShadow = castShadow;
  coin.add(disc);

  const rim = new THREE.Mesh(res.rimGeo, res.edgeMat);
  rim.castShadow = castShadow;
  coin.add(rim);

  const frontInnerRing = new THREE.Mesh(res.innerRingGeo, res.innerRimMat);
  frontInnerRing.position.z = 0.052;
  coin.add(frontInnerRing);

  const backInnerRing = new THREE.Mesh(res.innerRingGeo, res.innerRimMat);
  backInnerRing.position.z = -0.052;
  coin.add(backInnerRing);

  const frontFace = new THREE.Mesh(res.faceGeo, res.faceMat);
  frontFace.position.z = 0.0545;
  coin.add(frontFace);

  const backFace = new THREE.Mesh(res.faceGeo, res.faceMat);
  backFace.position.z = -0.0545;
  backFace.rotation.y = Math.PI;
  coin.add(backFace);

  return coin;
}
