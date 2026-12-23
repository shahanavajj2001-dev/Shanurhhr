import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from './audio';
import {
  animateEarnOSPlayer,
  createEarnOSCoinMesh,
  createEarnOSCoinResources,
  createEarnOSPlayer,
  EarnOSCoinResources,
  EarnOSPlayerRig,
} from './earnosAssets';
import { LEVELS } from './levels';
import {
  createEarnOSTextures,
  createSkyDomeTexture,
  drawEarnOSEmblem,
  EarnOSTextureSet,
} from './textures';
import { createPowerUpMesh, POWER_UP_META, PowerUpVisual } from './powerUps';
import {
  ActivePowerUpHud,
  BestRecord,
  GamePhase,
  GameSnapshot,
  LevelDef,
  MissionPortalDef,
  PowerUpKind,
  RewardChestDef,
  StableTokenDef,
  VerificationGateDef,
  VerificationKeyDef,
} from './types';
import {
  buildEarnOSCityDecor,
  createBrandMissionPortal,
  createEarnOSHeadquarters,
  createRewardChestMesh,
  createStableTokenMesh,
  createVerificationGateMesh,
  createVerificationKeyMesh,
  MissionPortalVisual,
  RewardChestVisual,
  StableTokenVisual,
  VerificationGateVisual,
  VerificationKeyVisual,
} from './earnosProps';
import {
  buildFantasyBackground,
  CastleVisual,
  createEarnOSCastle,
  createEnemyMesh,
  createHazardMesh,
  createMysteryBoxMesh,
  createStylizedPlatform,
  createWorldFloorLayer,
  EnemyVisual,
  FloorLayerVisual,
  HazardVisual,
} from './worldProps';

const STORAGE_KEY = 'earnos_3d_mario_records_v2';
const LEGACY_STORAGE_KEY = 'earnos_3d_mario_records_v1';
const MAX_LIVES = 3;
const PLAYER_HALF_W = 0.44;
const PLAYER_HEIGHT = 1.78;
const BOX_SIZE = 1.18;
const BOX_HALF = BOX_SIZE / 2;

// Balanced, predictable platformer jump physics (single jump apex ~4.21m clears every box top 3.79-3.99m!)
const JUMP_VY = 14.8;
const DOUBLE_JUMP_VY = 13.4;
const TRIPLE_JUMP_VY = 13.8;
const GRAVITY_UP = 26.0;
const GRAVITY_DOWN = 34.0;
const MAX_FALL_SPEED = -26.0;
const JUMP_CUT_VY = 8.2;
const JUMP_CUT_FACTOR = 0.72;
const POWERUP_HOVER_ABOVE_BOX = 0.68;
const POWERUP_DRIFT_RADIUS_X = 4.5;
const POWERUP_DRIFT_RADIUS_Y = 3.8;
const POWERUP_PICKUP_RADIUS = 1.15;

// Fixed side-scrolling camera framing (no automatic zooming during gameplay)
const CAMERA_FOV = 46;
const CAMERA_HALF_V_TAN = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV * 0.5));
const CAMERA_Z_LANDSCAPE = 22.0;
const CAMERA_Z_MAX = 36.0;
const CAMERA_MIN_VISIBLE_W = 16.5;
const CAMERA_PITCH_RATIO = 0.12;
const CAMERA_LOOK_OFFSET_Y = 2.5;

interface RuntimePlatform {
  mesh: THREE.Group;
  baseX: number;
  baseTopY: number;
  x: number;
  topY: number;
  prevX: number;
  prevTopY: number;
  dx: number;
  dy: number;
  width: number;
  height: number;
  slippery?: boolean;
  move?: {
    axis: 'x' | 'y';
    range: number;
    speed: number;
    phase: number;
  };
}

interface RuntimeMysteryBox {
  id: string;
  group: THREE.Group;
  mesh: THREE.Mesh;
  activeMat: THREE.MeshPhysicalMaterial;
  usedMat: THREE.MeshStandardMaterial;
  x: number;
  y: number;
  reward: 'coins' | 'heart' | 'big_coins' | PowerUpKind;
  hidden: boolean;
  revealed: boolean;
  used: boolean;
  bumpOffset: number;
  bumpVel: number;
}

interface RuntimeEnemy {
  id: string;
  visual: EnemyVisual;
  x: number;
  groundY: number;
  minX: number;
  maxX: number;
  speed: number;
  dir: number;
  walkCycle: number;
  state: 'alive' | 'squashed' | 'dead';
  squashTimer: number;
}

interface RuntimeCoin {
  id: string;
  mesh: THREE.Group;
  shadow: THREE.Mesh;
  baseX: number;
  baseY: number;
  phase: number;
  state: 'idle' | 'collecting' | 'collected';
  collectTimer: number;
  popOriginX: number;
  popOriginY: number;
  isPopupReward: boolean;
}

interface RuntimeHeartPickup {
  mesh: THREE.Group;
  x: number;
  y: number;
  vy: number;
  active: boolean;
  age: number;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  startScale: number;
}

interface ShockRing {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
  life: number;
}

interface CheckpointVisual {
  group: THREE.Group;
  flagMesh: THREE.Mesh;
  beaconMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshBasicMaterial;
  activeTex: THREE.CanvasTexture;
  idleTex: THREE.CanvasTexture;
  x: number;
  groundY: number;
  reached: boolean;
  flagLift: number;
}

interface RuntimeHazard {
  id: string;
  kind: 'icicle_spike' | 'fireball' | 'firebar';
  visual: HazardVisual;
  x: number;
  baseY: number;
  curY: number;
  width: number;
  range: number;
  radius: number;
  speed: number;
  phase: number;
  angle: number;
}

interface AmbientParticle {
  mesh: THREE.Mesh;
  ox: number;
  oy: number;
  oz: number;
  speed: number;
  phase: number;
  driftX: number;
}

function loadRecords(): BestRecord[] {
  const defaults = LEVELS.map<BestRecord>(() => ({
    bestCoins: 0,
    bestScore: 0,
    bestTime: null,
    completed: false,
  }));
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaults;
    return defaults.map((d, i) => ({
      bestCoins: Number(parsed[i]?.bestCoins ?? d.bestCoins) || 0,
      bestScore: Number(parsed[i]?.bestScore ?? d.bestScore) || 0,
      bestTime:
        typeof parsed[i]?.bestTime === 'number' ? parsed[i].bestTime : null,
      completed: Boolean(parsed[i]?.completed),
    }));
  } catch {
    return defaults;
  }
}

function saveRecords(records: BestRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage errors
  }
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class EarnOSGameEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: GameSnapshot) => void;
  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: EarnOSTextureSet;
  private coinRes!: EarnOSCoinResources;
  private playerRig!: EarnOSPlayerRig;
  private playerShadow!: THREE.Mesh;

  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private skyDome!: THREE.Mesh;
  private skyTex: THREE.CanvasTexture | null = null;
  private levelGroup!: THREE.Group;
  private decorGroup!: THREE.Group;
  private fxGroup!: THREE.Group;

  private platforms: RuntimePlatform[] = [];
  private mysteryBoxes: RuntimeMysteryBox[] = [];
  private enemies: RuntimeEnemy[] = [];
  private hazards: RuntimeHazard[] = [];
  private coins: RuntimeCoin[] = [];
  private hearts: RuntimeHeartPickup[] = [];
  private powerUps: Array<{
    id: string;
    kind: PowerUpKind;
    visual: PowerUpVisual;
    baseX: number;
    baseY: number;
    startY: number;
    targetY: number;
    x: number;
    y: number;
    emergeProgress: number;
    collected: boolean;
  }> = [];
  private powerTimers: Partial<Record<PowerUpKind, number>> = {};
  private shieldAuraMesh!: THREE.Mesh;
  private powerAuraRing!: THREE.Mesh;
  private bgClouds: THREE.Group[] = [];
  private waterfallTextures: THREE.CanvasTexture[] = [];
  private mistPuffs: THREE.Mesh[] = [];
  private ambientParticles: AmbientParticle[] = [];
  private ambientMat!: THREE.MeshBasicMaterial;
  private particles: BurstParticle[] = [];
  private dustParticles: BurstParticle[] = [];
  private rings: ShockRing[] = [];
  private checkpointsVis: CheckpointVisual[] = [];
  private missionPortals: Array<{
    def: MissionPortalDef;
    vis: MissionPortalVisual;
    completed: boolean;
  }> = [];
  private verificationKeys: Array<{
    def: VerificationKeyDef;
    vis: VerificationKeyVisual;
    collected: boolean;
  }> = [];
  private verificationGates: Array<{
    def: VerificationGateDef;
    vis: VerificationGateVisual;
    unlocked: boolean;
    openProgress: number;
  }> = [];
  private rewardChests: Array<{
    def: RewardChestDef;
    vis: RewardChestVisual;
    opened: boolean;
  }> = [];
  private stableTokens: Array<{
    def: StableTokenDef;
    vis: StableTokenVisual;
    collected: boolean;
  }> = [];
  private collectedKeyIds: Set<string> = new Set();
  private floorVis: FloorLayerVisual | null = null;
  private castleVis: CastleVisual | null = null;

  private particleGeo!: THREE.OctahedronGeometry;
  private dustGeo!: THREE.SphereGeometry;
  private ringGeo!: THREE.RingGeometry;
  private shadowGeo!: THREE.PlaneGeometry;
  private playerShadowMat!: THREE.MeshBasicMaterial;
  private coinShadowMat!: THREE.MeshBasicMaterial;
  private heartPickupGeo!: THREE.ExtrudeGeometry;
  private heartPickupMat!: THREE.MeshPhysicalMaterial;

  // Game state
  private phase: GamePhase = 'title';
  private levelIndex = 0;
  private records: BestRecord[] = loadRecords();
  private coinsCollected = 0;
  private baseCoinCount = 0;
  private score = 0;
  private combo = 0;
  private comboTimer = 0;
  private lives = MAX_LIVES;
  private enemiesDefeated = 0;
  private secretsFound = 0;
  private elapsed = 0;
  private worldTime = 0;
  private checkpointsReached = 0;
  private tokensCollected = 0;
  private missionsCompleted = 0;
  private gatesOpened = 0;
  private chestsOpened = 0;
  private eventBanner: { text: string; tone: 'sky' | 'emerald' | 'amber' } | null = null;
  private eventBannerTimer = 0;
  private gateHintCooldown = 0;
  private victoryTimer = 0;
  private victoryBurstCooldown = 0;
  private respawnX = 0;
  private respawnY = 0;
  private lastSafePosition: { x: number; y: number } = { x: 0, y: 0 };
  private deathAnimTimer = 0;
  private deathAnimFromY = 0;
  private respawnFxTimer = 0;

  private lastLevelCoins = 0;
  private lastLevelTotal = 0;
  private lastLevelScore = 0;
  private lastLevelTime = 0;
  private lastIsNewBest = false;
  private lastUnlockedNext = false;

  // Physics state (strictly classic side-scrolling along Z = 0)
  private px = 0;
  private py = 0;
  private vx = 0;
  private vy = 0;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private jumpsUsed = 0;
  private moveInputX = 0;
  private justJumpedFlag = false;
  private justLandedFlag = false;
  private landImpactStrength = 0;
  private invulnTimer = 0;
  private stepSoundTimer = 0;
  private screenShake = 0;
  private standingPlatform: RuntimePlatform | null = null;

  // Camera state
  private camPos = new THREE.Vector3(3.6, CAMERA_LOOK_OFFSET_Y + CAMERA_Z_LANDSCAPE * CAMERA_PITCH_RATIO, CAMERA_Z_LANDSCAPE);
  private camTarget = new THREE.Vector3(3.6, CAMERA_LOOK_OFFSET_Y, 0);

  // Input state
  private keys = new Set<string>();
  private virtualInput = { left: false, right: false };
  private jumpHeld = false;

  // Loop & lifecycle
  private frameId = 0;
  private lastFrameMs = 0;
  private disposed = false;
  private contextLost = false;
  private snapshotCooldown = 0;
  private webglError: string | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private isMobile =
    typeof window !== 'undefined' &&
    (window.innerWidth < 768 || navigator.maxTouchPoints > 0);
  private levelDisposables: Array<{ dispose: () => void }> = [];

  constructor(container: HTMLElement, onSnapshot: (snap: GameSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.isSoftwareGl = detectSoftwareWebGL();

    try {
      this.initThree();
      this.initFXPools();
      this.loadLevel(0, false);
      this.bindEvents();
      this.emitSnapshot(true);

      this.lastFrameMs = performance.now();
      this.tick();
    } catch (err) {
      this.webglError =
        err instanceof Error
          ? err.message
          : 'WebGL is unavailable on this device.';
      this.emitSnapshot(true);
    }
  }

  private initThree(): void {
    this.scene = new THREE.Scene();

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV, width / height, 0.1, 320);
    const initialZ = this.getCameraZ();
    this.camPos.set(3.6, CAMERA_LOOK_OFFSET_Y + initialZ * CAMERA_PITCH_RATIO, initialZ);
    this.camTarget.set(3.6, CAMERA_LOOK_OFFSET_Y, 0);
    this.camera.position.copy(this.camPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    const mobile = width < 768 || this.isMobile;
    const maxDpr = mobile ? 1.25 : 2;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, maxDpr),
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = mobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.textures = createEarnOSTextures(this.renderer);
    this.coinRes = createEarnOSCoinResources(this.textures);

    // Sky dome (lower segment count on mobile for faster GPU vertex throughput)
    const skyGeo = new THREE.SphereGeometry(220, mobile ? 16 : 24, mobile ? 12 : 20);
    const skyMat = new THREE.MeshBasicMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // Balanced outdoor daylight 3-point lighting rig
    this.hemiLight = new THREE.HemisphereLight(0xe6f4ff, 0x5c9648, 1.15);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff5de, 2.45);
    this.keyLight.position.set(14, 24, 18);
    this.keyLight.castShadow = !this.isSoftwareGl;
    const shadowSize = mobile ? 512 : 1024;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 4;
    this.keyLight.shadow.camera.far = 95;
    this.keyLight.shadow.camera.left = -26;
    this.keyLight.shadow.camera.right = 32;
    this.keyLight.shadow.camera.top = 24;
    this.keyLight.shadow.camera.bottom = -20;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.fillLight = new THREE.DirectionalLight(0xaad4ff, 0.65);
    this.fillLight.position.set(-14, 10, 14);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(0xffffff, 0.72);
    this.rimLight.position.set(0, 12, -16);
    this.scene.add(this.rimLight);

    this.decorGroup = new THREE.Group();
    this.levelGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.scene.add(this.decorGroup, this.levelGroup, this.fxGroup);

    // Official EarnOS Player Character (grounded bottom-center at y = 0!)
    this.playerRig = createEarnOSPlayer(this.textures, !this.isSoftwareGl);
    this.scene.add(this.playerRig.root);

    // Subtle translucent power-up FX auras (keeps frog model 100% unchanged!)
    const shieldGeo = new THREE.SphereGeometry(1.06, 20, 16);
    const shieldMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.22,
      wireframe: false,
      depthWrite: false,
    });
    this.shieldAuraMesh = new THREE.Mesh(shieldGeo, shieldMat);
    this.shieldAuraMesh.position.set(0, 0.92, 0);
    this.shieldAuraMesh.visible = false;
    this.playerRig.root.add(this.shieldAuraMesh);

    const auraRingGeo = new THREE.RingGeometry(0.68, 0.92, 28);
    auraRingGeo.rotateX(-Math.PI / 2);
    const auraRingMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.powerAuraRing = new THREE.Mesh(auraRingGeo, auraRingMat);
    this.powerAuraRing.position.set(0, 0.06, 0);
    this.powerAuraRing.visible = false;
    this.playerRig.root.add(this.powerAuraRing);

    this.shadowGeo = new THREE.PlaneGeometry(1.5, 1.5);
    this.shadowGeo.rotateX(-Math.PI / 2);
    this.playerShadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    });
    this.playerShadow = new THREE.Mesh(this.shadowGeo, this.playerShadowMat);
    this.scene.add(this.playerShadow);

    this.coinShadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.34,
    });

    // Heart reward pickup geometry
    const hShape = new THREE.Shape();
    hShape.moveTo(0, -0.26);
    hShape.bezierCurveTo(0.06, -0.21, 0.32, -0.02, 0.32, 0.16);
    hShape.bezierCurveTo(0.32, 0.31, 0.12, 0.34, 0, 0.2);
    hShape.bezierCurveTo(-0.12, 0.34, -0.32, 0.31, -0.32, 0.16);
    hShape.bezierCurveTo(-0.32, -0.02, -0.06, -0.21, 0, -0.26);
    this.heartPickupGeo = new THREE.ExtrudeGeometry(hShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.05,
      bevelSegments: 6,
    });
    this.heartPickupGeo.center();
    this.heartPickupMat = new THREE.MeshPhysicalMaterial({
      color: 0x0c8df5,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.12,
      metalness: 0.2,
      clearcoat: 1.0,
    });

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private initFXPools(): void {
    const mobile = this.isMobile;
    this.particleGeo = new THREE.OctahedronGeometry(0.11, 0);
    this.dustGeo = new THREE.SphereGeometry(0.11, 6, 6);
    this.ringGeo = new THREE.RingGeometry(0.32, 0.48, 20);

    const sparkCount = mobile ? 26 : 36;
    for (let i = 0; i < sparkCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xffffff : 0xffd43b,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.particles.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.46,
        startScale: 1,
      });
    }

    const dustCount = mobile ? 12 : 16;
    for (let i = 0; i < dustCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf1f5f9,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.dustGeo, mat);
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.dustParticles.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.32,
        startScale: 0.8,
      });
    }

    const ringCount = mobile ? 5 : 7;
    for (let i = 0; i < ringCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.rings.push({ mesh, active: false, age: 0, life: 0.38 });
    }

    // Lightweight world-themed ambient particle pool
    this.ambientMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    const ambientCount = mobile ? 18 : 26;
    for (let i = 0; i < ambientCount; i++) {
      const mesh = new THREE.Mesh(this.dustGeo, this.ambientMat);
      mesh.scale.setScalar(0.55 + (i % 4) * 0.2);
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.ambientParticles.push({
        mesh,
        ox: (i / ambientCount) * 38 - 19,
        oy: ((i * 19) % 16) - 2,
        oz: -4 + (i % 7) * 1.1,
        speed: 0.9 + (i % 5) * 0.35,
        phase: i * 1.37,
        driftX: (i % 2 === 0 ? 1 : -1) * (0.4 + (i % 3) * 0.25),
      });
    }
  }

  private clearLevel(): void {
    this.levelGroup.clear();
    this.decorGroup.clear();
    this.platforms = [];
    this.mysteryBoxes = [];
    this.enemies = [];
    this.hazards = [];
    this.coins = [];
    this.hearts = [];
    for (const pu of this.powerUps) {
      if (!pu.collected) {
        this.levelGroup.remove(pu.visual.group);
        pu.visual.disposables.forEach((d) => d.dispose());
      }
    }
    this.powerUps = [];
    this.powerTimers = {};
    if (this.shieldAuraMesh) this.shieldAuraMesh.visible = false;
    if (this.powerAuraRing) this.powerAuraRing.visible = false;
    this.bgClouds = [];
    this.waterfallTextures = [];
    this.mistPuffs = [];
    this.checkpointsVis = [];
    this.missionPortals = [];
    this.verificationKeys = [];
    this.verificationGates = [];
    this.rewardChests = [];
    this.stableTokens = [];
    this.collectedKeyIds.clear();
    this.floorVis = null;
    this.castleVis = null;
    this.standingPlatform = null;

    this.levelDisposables.forEach((d) => d.dispose());
    this.levelDisposables = [];

    if (this.skyTex) {
      this.skyTex.dispose();
      this.skyTex = null;
    }
  }

  public isLevelUnlocked(index: number): boolean {
    if (index <= 0) return true;
    return Boolean(this.records[index - 1]?.completed);
  }

  public getUnlockedCount(): number {
    let count = 0;
    for (let i = 0; i < LEVELS.length; i++) {
      if (this.isLevelUnlocked(i)) count++;
    }
    return count;
  }

  public loadLevel(index: number, startImmediately: boolean): void {
    const idx = THREE.MathUtils.clamp(index, 0, LEVELS.length - 1);
    this.levelIndex = idx;
    const def = LEVELS[idx];
    this.clearLevel();
    this.applyTheme(def);
    this.buildLevel(def);

    this.coinsCollected = 0;
    this.baseCoinCount = def.coins.length;
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.lives = MAX_LIVES;
    this.enemiesDefeated = 0;
    this.secretsFound = 0;
    this.elapsed = 0;
    this.checkpointsReached = 0;
    this.tokensCollected = 0;
    this.missionsCompleted = 0;
    this.gatesOpened = 0;
    this.chestsOpened = 0;
    this.eventBanner = null;
    this.eventBannerTimer = 0;
    this.gateHintCooldown = 0;
    this.victoryTimer = 0;
    this.victoryBurstCooldown = 0;
    this.lastUnlockedNext = false;
    this.respawnX = def.spawn.x;
    this.respawnY = def.spawn.y;
    const initSafe = this.getSafeRespawnPosition(def.spawn.x, def.spawn.y);
    this.lastSafePosition = { x: initSafe.x, y: initSafe.y };
    this.deathAnimTimer = 0;
    this.respawnFxTimer = 0;

    this.resetPlayerTo(def.spawn.x, def.spawn.y);
    this.phase = startImmediately ? 'playing' : 'title';
    if (startImmediately) {
      soundEngine.startMusic();
    } else {
      soundEngine.stopMusic();
    }

    // Frame wide classic side-scrolling view right from the start!
    const initCamZ = this.getCameraZ();
    const initForward = this.getCameraForwardOffset(initCamZ);
    const initCamX = def.spawn.x + initForward;
    const initLookY = Math.max(CAMERA_LOOK_OFFSET_Y, def.spawn.y + CAMERA_LOOK_OFFSET_Y);
    const initCamY = initLookY + initCamZ * CAMERA_PITCH_RATIO;
    this.camPos.set(initCamX, initCamY, initCamZ);
    this.camTarget.set(initCamX, initLookY, 0);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    this.emitSnapshot(true);
  }

  private applyTheme(def: LevelDef): void {
    const t = def.theme;
    this.skyTex = createSkyDomeTexture(
      t.skyTop,
      t.skyMid,
      t.skyHorizon,
      t.sunColor,
      t.sunX,
      t.sunY,
    );
    const skyMat = this.skyDome.material as THREE.MeshBasicMaterial;
    skyMat.map = this.skyTex;
    skyMat.needsUpdate = true;

    this.scene.background = new THREE.Color(t.fogColor);
    this.scene.fog = new THREE.FogExp2(t.fogColor, t.fogDensity);

    if (this.ambientMat) {
      this.ambientMat.color.setHex(t.ambientParticleColor);
      this.ambientMat.opacity =
        t.themeId === 'city' || t.themeId === 'verification' || t.themeId === 'hq'
          ? 0.82
          : 0.62;
    }
    this.ambientParticles.forEach((ap) => {
      ap.mesh.visible = true;
    });

    this.hemiLight.color.setHex(t.hemiSky);
    this.hemiLight.groundColor.setHex(t.hemiGround);
    this.hemiLight.intensity = t.hemiIntensity;

    this.keyLight.color.setHex(t.keyColor);
    this.keyLight.intensity = t.keyIntensity;

    this.fillLight.color.setHex(t.fillColor);
    this.fillLight.intensity = t.fillIntensity;

    this.rimLight.color.setHex(t.rimColor);
    this.rimLight.intensity = t.rimIntensity;
  }

  private buildLevel(def: LevelDef): void {
    const cast = !this.isSoftwareGl;

    // 1. Mario-inspired fantasy scenery (hills, mountains, trees, clouds — zero giant cylinders!)
    const bg = buildFantasyBackground(def, cast);
    this.decorGroup.add(bg.group);
    this.bgClouds = bg.clouds;
    this.levelDisposables.push(...bg.disposables);

    const earnDecor = buildEarnOSCityDecor(def);
    this.decorGroup.add(earnDecor.group);
    this.levelDisposables.push(...earnDecor.disposables);

    // 2. Platforms (exact top surface flush at topY)
    for (const p of def.platforms) {
      const vis = createStylizedPlatform(p, def.theme, this.textures, cast);
      vis.group.position.set(p.x, p.topY, 0);
      this.levelGroup.add(vis.group);
      this.levelDisposables.push(...vis.disposables);
      if (vis.waterfallTex) this.waterfallTextures.push(vis.waterfallTex);
      if (vis.mistPuffs) this.mistPuffs.push(...vis.mistPuffs);

      this.platforms.push({
        mesh: vis.group,
        baseX: p.x,
        baseTopY: p.topY,
        x: p.x,
        topY: p.topY,
        prevX: p.x,
        prevTopY: p.topY,
        dx: 0,
        dy: 0,
        width: p.width,
        height: p.height,
        slippery: Boolean(p.slippery),
        move: p.move ? { ...p.move, phase: p.move.phase ?? 0 } : undefined,
      });
    }

    // 2b. Animated World Floor Layer (Molten Lava River / Cloud Sea)
    this.floorVis = createWorldFloorLayer(def, this.textures);
    if (this.floorVis) {
      this.decorGroup.add(this.floorVis.group);
      this.levelDisposables.push(...this.floorVis.disposables);
    }

    // 3. Mystery Boxes (?) & Hidden Reward Blocks
    for (const mb of def.mysteryBoxes) {
      const vis = createMysteryBoxMesh(mb, this.textures, cast);
      this.levelGroup.add(vis.group);
      this.levelDisposables.push(
        vis.mesh.geometry,
        vis.activeMat,
        vis.usedMat,
      );
      this.mysteryBoxes.push({
        id: mb.id,
        group: vis.group,
        mesh: vis.mesh,
        activeMat: vis.activeMat,
        usedMat: vis.usedMat,
        x: mb.x,
        y: mb.y,
        reward: mb.reward,
        hidden: Boolean(mb.hidden),
        revealed: !mb.hidden,
        used: false,
        bumpOffset: 0,
        bumpVel: 0,
      });
    }

    // 4. Patrolling Enemies
    for (const ed of def.enemies) {
      const vis = createEnemyMesh(ed, def.theme, cast);
      vis.group.position.set(ed.x, ed.groundY, 0);
      this.levelGroup.add(vis.group);
      this.levelDisposables.push(...vis.disposables);
      this.enemies.push({
        id: ed.id,
        visual: vis,
        x: ed.x,
        groundY: ed.groundY,
        minX: ed.minX,
        maxX: ed.maxX,
        speed: ed.speed,
        dir: -1,
        walkCycle: Math.random() * 6,
        state: 'alive',
        squashTimer: 0,
      });
    }

    // 5. Collectible EarnOS Coins
    for (let i = 0; i < def.coins.length; i++) {
      const c = def.coins[i];
      this.addCoin(c.id, c.x, c.y, i * 0.55, false);
    }

    // 5b. Environmental Hazards (icicle spikes, leaping fireballs, rotating firebars)
    for (const hz of def.hazards) {
      const vis = createHazardMesh(hz);
      this.levelGroup.add(vis.group);
      this.levelDisposables.push(...vis.disposables);
      this.hazards.push({
        id: hz.id,
        kind: hz.kind,
        visual: vis,
        x: hz.x,
        baseY: hz.y,
        curY: hz.y,
        width: hz.width ?? 1.6,
        range: hz.range ?? 6.5,
        radius: hz.radius ?? 2.2,
        speed: hz.speed ?? 1.6,
        phase: hz.phase ?? 0,
        angle: hz.phase ?? 0,
      });
    }

    // 6. Visible EarnOS Checkpoint Flags (positioned cleanly on platform topY!)
    const poleGeo = new THREE.CylinderGeometry(0.075, 0.095, 3.8, 12);
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.85,
      roughness: 0.2,
    });
    const baseGeo = new THREE.BoxGeometry(0.85, 0.24, 0.85);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.65,
      metalness: 0.35,
    });
    const ringGeo = new THREE.RingGeometry(0.55, 0.78, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const flagGeo = new THREE.BoxGeometry(1.48, 0.86, 0.07);
    const finialGeo = new THREE.SphereGeometry(0.18, 12, 10);
    const finialMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      metalness: 0.82,
      roughness: 0.24,
    });

    const makeCheckpointFlagTex = (active: boolean) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 148;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = active ? '#10b981' : '#0f1d24';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.strokeStyle = active ? '#a7f3d0' : '#10b981';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, c.width - 10, c.height - 10);
      const ecCanvas = document.createElement('canvas');
      ecCanvas.width = 128;
      ecCanvas.height = 128;
      const ec = ecCanvas.getContext('2d')!;
      drawEarnOSEmblem(ec, 128, {
        color: active ? '#ffffff' : '#e2e8f0',
        scale: 0.72,
      });
      ctx.drawImage(ecCanvas, 64, 10, 128, 128);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };
    const cpActiveTex = makeCheckpointFlagTex(true);
    const cpIdleTex = makeCheckpointFlagTex(false);

    this.levelDisposables.push(
      poleGeo,
      poleMat,
      baseGeo,
      baseMat,
      ringGeo,
      flagGeo,
      finialGeo,
      finialMat,
      cpActiveTex,
      cpIdleTex,
    );

    for (const cp of def.checkpoints) {
      const safe = this.getSafeRespawnPosition(cp.x, cp.groundY);
      const cpGroup = new THREE.Group();
      cpGroup.position.set(safe.x, safe.y, -1.25);

      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 1.9;
      pole.castShadow = cast;
      cpGroup.add(pole);

      const base = new THREE.Mesh(baseGeo, baseMat);
      base.position.y = 0.12;
      cpGroup.add(base);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(0, 0.03, 1.25);
      cpGroup.add(ring);

      const beaconMat = new THREE.MeshStandardMaterial({
        map: cpIdleTex,
        color: 0xffffff,
        emissive: 0x10b981,
        emissiveIntensity: 0.14,
        roughness: 0.35,
      });
      const flagMesh = new THREE.Mesh(flagGeo, beaconMat);
      flagMesh.position.set(0.74, 1.25, 0);
      cpGroup.add(flagMesh);

      const finial = new THREE.Mesh(finialGeo, finialMat);
      finial.position.y = 3.88;
      cpGroup.add(finial);

      this.levelGroup.add(cpGroup);
      this.levelDisposables.push(beaconMat, ringMat);
      this.checkpointsVis.push({
        group: cpGroup,
        flagMesh,
        beaconMat,
        ringMat,
        activeTex: cpActiveTex,
        idleTex: cpIdleTex,
        x: safe.x,
        groundY: safe.y,
        reached: false,
        flagLift: 0,
      });
    }

    // 6b. Brand Mission Portals
    for (const mp of def.missionPortals) {
      const vis = createBrandMissionPortal(mp, cast);
      this.levelGroup.add(vis.group);
      this.levelDisposables.push(...vis.disposables);
      this.missionPortals.push({ def: mp, vis, completed: false });
    }

    // 6c. zkTLS Verification Keys
    for (const vk of def.verificationKeys) {
      const vis = createVerificationKeyMesh(vk);
      this.levelGroup.add(vis.group);
      this.levelDisposables.push(...vis.disposables);
      this.verificationKeys.push({ def: vk, vis, collected: false });
    }

    // 6d. zkTLS Verification Gates
    for (const vg of def.verificationGates) {
      const vis = createVerificationGateMesh(vg, cast);
      this.levelGroup.add(vis.group);
      this.levelDisposables.push(...vis.disposables);
      this.verificationGates.push({
        def: vg,
        vis,
        unlocked: false,
        openProgress: 0,
      });
    }

    // 6e. EarnOS Reward Chests
    for (const rc of def.rewardChests) {
      const vis = createRewardChestMesh(rc, cast);
      this.levelGroup.add(vis.group);
      this.levelDisposables.push(...vis.disposables);
      this.rewardChests.push({ def: rc, vis, opened: false });
    }

    // 6f. Stablecoin-inspired in-game Reward Tokens
    for (const st of def.stableTokens) {
      const vis = createStableTokenMesh(st);
      this.levelGroup.add(vis.group);
      this.levelDisposables.push(...vis.disposables);
      this.stableTokens.push({ def: st, vis, collected: false });
    }

    // 7. Grand Fairytale EarnOS Castle / Futuristic EarnOS Headquarters
    this.castleVis = def.castle.hq
      ? createEarnOSHeadquarters(def.theme, this.textures, this.coinRes, cast)
      : createEarnOSCastle(
          def.theme,
          this.textures,
          this.coinRes,
          cast,
          Boolean(def.castle.grand),
        );
    this.castleVis.group.position.set(def.castle.x, def.castle.groundY, -0.35);
    this.levelGroup.add(this.castleVis.group);
    this.levelDisposables.push(...this.castleVis.disposables);
  }

  private addCoin(
    id: string,
    x: number,
    y: number,
    phase: number,
    isPopupReward: boolean,
  ): RuntimeCoin {
    const coinMesh = createEarnOSCoinMesh(this.coinRes, !this.isSoftwareGl);
    coinMesh.position.set(x, y, 0);
    this.levelGroup.add(coinMesh);

    const shadow = new THREE.Mesh(this.shadowGeo, this.coinShadowMat);
    shadow.scale.setScalar(0.55);
    shadow.position.set(x, y - 0.88, 0);
    shadow.visible = !isPopupReward;
    this.levelGroup.add(shadow);

    const coin: RuntimeCoin = {
      id,
      mesh: coinMesh,
      shadow,
      baseX: x,
      baseY: y,
      phase,
      state: isPopupReward ? 'collecting' : 'idle',
      collectTimer: 0,
      popOriginX: x,
      popOriginY: y,
      isPopupReward,
    };
    this.coins.push(coin);
    return coin;
  }

  private spawnHeartReward(x: number, y: number): void {
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(this.heartPickupGeo, this.heartPickupMat);
    mesh.scale.setScalar(1.1);
    group.add(mesh);
    group.position.set(x, y, 0);
    this.levelGroup.add(group);
    this.hearts.push({
      mesh: group,
      x,
      y,
      vy: 6.2,
      active: true,
      age: 0,
    });
  }

  private getSafeRespawnPosition(
    targetX: number,
    targetY: number,
  ): { x: number; y: number; platform: RuntimePlatform | null } {
    let bestPlat: RuntimePlatform | null = null;
    let bestScore = Infinity;

    for (const plat of this.platforms) {
      if (plat.move) continue;
      const half = plat.width * 0.5;
      if (targetX >= plat.x - half - 1.2 && targetX <= plat.x + half + 1.2) {
        const yDiff = Math.abs(plat.topY - targetY);
        const xDiff = Math.abs(plat.x - targetX) * 0.15;
        const score = yDiff + xDiff;
        if (score < bestScore) {
          bestScore = score;
          bestPlat = plat;
        }
      }
    }

    if (bestPlat) {
      const margin = Math.min(1.1, bestPlat.width * 0.35);
      const safeX = THREE.MathUtils.clamp(
        targetX,
        bestPlat.x - bestPlat.width * 0.5 + margin,
        bestPlat.x + bestPlat.width * 0.5 - margin,
      );
      return { x: safeX, y: bestPlat.topY, platform: bestPlat };
    }

    return { x: targetX, y: targetY, platform: null };
  }

  private isPositionSafeFromObstacles(x: number, y: number): boolean {
    for (const en of this.enemies) {
      if (en.state !== 'alive') continue;
      if (Math.abs(y - en.groundY) < 1.8 && Math.abs(x - en.x) < 1.5) {
        return false;
      }
    }
    for (const hz of this.hazards) {
      if (hz.kind === 'icicle_spike') {
        if (Math.abs(x - hz.x) < hz.width * 0.5 + 1.0 && Math.abs(y - hz.baseY) < 1.5) {
          return false;
        }
      } else if (hz.kind === 'fireball') {
        if (Math.hypot(x - hz.x, y + 0.85 - hz.curY) < 1.5) {
          return false;
        }
      } else if (hz.kind === 'firebar') {
        if (Math.hypot(x - hz.x, y + 0.85 - hz.baseY) < hz.radius + 0.9) {
          return false;
        }
      }
    }
    for (const gate of this.verificationGates) {
      if (gate.unlocked) continue;
      if (Math.abs(x - gate.def.x) < 0.95 && y < gate.def.groundY + gate.def.height) {
        return false;
      }
    }
    return true;
  }

  private getSafeNearDeathRespawn(): { x: number; y: number } {
    const base = this.getSafeRespawnPosition(
      this.lastSafePosition.x,
      this.lastSafePosition.y,
    );
    if (!base.platform) {
      const cpFallback = this.getSafeRespawnPosition(this.respawnX, this.respawnY);
      return { x: cpFallback.x, y: cpFallback.y };
    }
    // If an enemy or hazard is right on lastSafePosition, nudge cleanly along the SAME platform
    if (!this.isPositionSafeFromObstacles(base.x, base.y)) {
      const p = base.platform;
      const margin = Math.min(0.95, p.width * 0.32);
      const minX = p.x - p.width * 0.5 + margin;
      const maxX = p.x + p.width * 0.5 - margin;
      for (const offset of [-1.6, 1.6, -2.6, 2.6, -3.6, 3.6]) {
        const candX = THREE.MathUtils.clamp(base.x + offset, minX, maxX);
        if (this.isPositionSafeFromObstacles(candX, p.topY)) {
          return { x: candX, y: p.topY };
        }
      }
    }
    return { x: base.x, y: base.y };
  }

  private updateLastSafePosition(): void {
    if (
      this.phase !== 'playing' ||
      this.deathAnimTimer > 0 ||
      !this.grounded ||
      !this.standingPlatform ||
      this.standingPlatform.move ||
      Math.abs(this.vy) > 0.05
    ) {
      return;
    }
    const plat = this.standingPlatform;
    const margin = Math.min(0.85, plat.width * 0.3);
    const minX = plat.x - plat.width * 0.5 + margin;
    const maxX = plat.x + plat.width * 0.5 - margin;
    if (this.px < minX - 0.1 || this.px > maxX + 0.1) {
      return; // Too close to platform edge / gap
    }
    if (!this.isPositionSafeFromObstacles(this.px, plat.topY)) {
      return; // Touching or right next to enemy/hazard
    }
    const safeX = THREE.MathUtils.clamp(this.px, minX, maxX);
    this.lastSafePosition = { x: safeX, y: plat.topY };
  }

  private resetPlayerTo(x: number, y: number, snapCamera = false): void {
    const safe = this.getSafeRespawnPosition(x, y);
    this.px = safe.x;
    this.py = safe.y;
    this.vx = 0;
    this.vy = 0;
    this.grounded = true;
    this.coyoteTimer = 0.14;
    this.jumpBufferTimer = 0;
    this.jumpsUsed = 0;
    this.standingPlatform = safe.platform;
    this.moveInputX = 0;
    this.justJumpedFlag = false;
    this.justLandedFlag = false;
    this.landImpactStrength = 0;
    this.playerRig.jumpSquash = 1;
    this.playerRig.jumpSquashVel = 0;
    this.playerRig.landTimer = 0;
    this.playerRig.doubleJumpSpin = 0;
    this.playerRig.curFacing = 0.42;
    this.playerRig.idleBias = 1;
    this.playerRig.root.rotation.order = 'YXZ';
    this.playerRig.root.rotation.set(0, 0.42, 0);
    this.playerRig.root.scale.setScalar(1);
    this.playerRig.root.position.set(safe.x, safe.y, 0);
    this.playerRig.root.visible = true;

    if (snapCamera) {
      const camZ = this.getCameraZ();
      const forward = this.getCameraForwardOffset(camZ);
      const camX = safe.x + forward;
      const lookY = Math.max(CAMERA_LOOK_OFFSET_Y, safe.y + CAMERA_LOOK_OFFSET_Y);
      const camY = lookY + camZ * CAMERA_PITCH_RATIO;
      this.camPos.set(camX, camY, camZ);
      this.camTarget.set(camX, lookY, 0);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);
    }
  }

  // ─── PUBLIC API ────────────────────────────────────────────────────────────

  public startGame(levelIdx?: number): void {
    soundEngine.unlock();
    const target = typeof levelIdx === 'number' ? levelIdx : this.levelIndex;
    const idx = this.isLevelUnlocked(target) ? target : 0;
    this.loadLevel(idx, true);
  }

  public selectLevel(levelIdx: number, startPlay = false): void {
    soundEngine.unlock();
    if (startPlay && !this.isLevelUnlocked(levelIdx)) return;
    this.loadLevel(levelIdx, startPlay);
  }

  public restartLevel(): void {
    soundEngine.unlock();
    this.loadLevel(this.levelIndex, true);
  }

  public retryFromCheckpoint(): void {
    soundEngine.unlock();
    soundEngine.startMusic();
    this.lives = MAX_LIVES;
    this.combo = 0;
    this.deathAnimTimer = 0;
    this.respawnFxTimer = 0.55;
    this.invulnTimer = 2.0;
    this.phase = 'playing';
    this.lastFrameMs = performance.now();
    const safe = this.getSafeNearDeathRespawn();
    this.resetPlayerTo(safe.x, safe.y, false);
    this.spawnSparkBurst(safe.x, safe.y + 0.9, 0x10b981, 18);
    this.spawnSparkBurst(safe.x, safe.y + 1.2, 0x6ee7b7, 12);
    this.setEventBanner('Respawned · 3 Lives & 2s Shield', 'emerald');
    this.emitSnapshot(true);
  }

  public nextLevel(): void {
    soundEngine.unlock();
    const nextIdx = (this.levelIndex + 1) % LEVELS.length;
    if (nextIdx > 0 && !this.isLevelUnlocked(nextIdx)) {
      this.loadLevel(0, true);
      return;
    }
    this.loadLevel(nextIdx, true);
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.clearAllInputs();
      soundEngine.stopMusic();
      this.emitSnapshot(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      soundEngine.unlock();
      soundEngine.startMusic();
      this.lastFrameMs = performance.now();
      this.emitSnapshot(true);
    }
  }

  public returnToTitle(): void {
    this.clearAllInputs();
    soundEngine.stopMusic();
    this.loadLevel(this.levelIndex, false);
  }

  public toggleMute(): void {
    soundEngine.toggleMute();
    this.emitSnapshot(true);
  }

  public setMusicVolume(v: number): void {
    soundEngine.unlock();
    soundEngine.setMusicVolume(v);
    if (this.phase === 'playing') soundEngine.startMusic();
    this.emitSnapshot(true);
  }

  public setSfxVolume(v: number): void {
    soundEngine.unlock();
    soundEngine.setSfxVolume(v);
    this.emitSnapshot(true);
  }

  public setVoiceEnabled(enabled: boolean): void {
    soundEngine.unlock();
    soundEngine.setVoiceEnabled(enabled);
    this.emitSnapshot(true);
  }

  public testVoice(): void {
    soundEngine.unlock();
    soundEngine.playVoice('earnos', true);
  }

  public setVirtualDirection(dir: 'left' | 'right', active: boolean): void {
    this.virtualInput[dir] = active;
  }

  public triggerJump(pressed: boolean): void {
    soundEngine.unlock();
    if (pressed) {
      // Always buffer jump immediately on a fresh touch/key press so simultaneous multi-touch never misses!
      if (this.phase === 'playing') {
        this.jumpBufferTimer = 0.18;
      }
      this.jumpHeld = true;
    } else {
      this.jumpHeld = false;
      if (this.vy > JUMP_CUT_VY) {
        this.vy *= JUMP_CUT_FACTOR;
      }
    }
  }

  private clearAllInputs = (): void => {
    this.keys.clear();
    this.virtualInput.left = false;
    this.virtualInput.right = false;
    this.jumpHeld = false;
  };

  // ─── EVENTS ────────────────────────────────────────────────────────────────

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) {
      e.preventDefault();
    }
    soundEngine.unlock();

    if (code === 'KeyP' || code === 'Escape') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
      return;
    }
    if (code === 'KeyR' && (this.phase === 'playing' || this.phase === 'game_over')) {
      this.restartLevel();
      return;
    }
    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }
    if (code === 'Enter' && this.phase === 'title') {
      this.startGame(this.levelIndex);
      return;
    }
    if (
      (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') &&
      !this.keys.has(code)
    ) {
      if (this.phase === 'title') {
        this.startGame(this.levelIndex);
        return;
      }
      this.triggerJump(true);
    }
    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      const stillHeld =
        this.keys.has('Space') || this.keys.has('ArrowUp') || this.keys.has('KeyW');
      if (!stillHeld) {
        this.triggerJump(false);
      }
    }
  };

  private getCameraZ(): number {
    const aspect = Math.max(0.35, this.camera ? this.camera.aspect : 16 / 9);
    const widthFitZ = CAMERA_MIN_VISIBLE_W / (2 * aspect * CAMERA_HALF_V_TAN);
    return THREE.MathUtils.clamp(
      Math.max(CAMERA_Z_LANDSCAPE, widthFitZ),
      CAMERA_Z_LANDSCAPE,
      CAMERA_Z_MAX,
    );
  }

  private getCameraForwardOffset(camZ: number): number {
    const aspect = Math.max(0.35, this.camera ? this.camera.aspect : 16 / 9);
    const visibleW = 2 * camZ * CAMERA_HALF_V_TAN * aspect;
    return THREE.MathUtils.clamp(visibleW * 0.16, 2.0, 5.2);
  }

  private onResize = (): void => {
    if (this.disposed || !this.renderer) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const lockedZ = this.getCameraZ();
    this.camPos.z = lockedZ;
    this.camera.position.z = lockedZ;
    this.renderer.setSize(w, h);
    const mobile = w < 768 || this.isMobile;
    const maxDpr = mobile ? 1.25 : 2;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, maxDpr),
    );
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearAllInputs();
    } else {
      this.lastFrameMs = performance.now();
    }
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('blur', this.clearAllInputs);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.onContextRestored,
    );
  }

  // ─── FX SPAWNERS ───────────────────────────────────────────────────────────

  private spawnSparkBurst(x: number, y: number, colorHex: number, count = 9): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.age = 0;
      p.life = 0.38 + Math.random() * 0.22;
      p.startScale = 0.65 + Math.random() * 0.55;
      const angle = (spawned / count) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 2.4 + Math.random() * 2.6;
      p.vx = Math.cos(angle) * spd;
      p.vy = 2.4 + Math.random() * 3.6;
      p.vz = Math.sin(angle) * spd * 0.5;
      p.mesh.position.set(x, y, 0.2);
      p.mesh.scale.setScalar(p.startScale);
      p.mesh.visible = true;
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 1;
      mat.color.setHex(spawned % 2 === 0 ? 0xffffff : colorHex);
      spawned++;
    }

    for (const r of this.rings) {
      if (r.active) continue;
      r.active = true;
      r.age = 0;
      r.life = 0.38;
      r.mesh.position.set(x, y, 0.15);
      r.mesh.scale.setScalar(0.45);
      r.mesh.visible = true;
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.88;
      break;
    }
  }

  private spawnDust(x: number, y: number, count: number): void {
    let spawned = 0;
    for (let i = 0; i < this.dustParticles.length && spawned < count; i++) {
      const p = this.dustParticles[i];
      if (p.active) continue;
      p.active = true;
      p.age = 0;
      p.life = 0.26 + Math.random() * 0.14;
      p.startScale = 0.45 + Math.random() * 0.4;
      p.vx = (Math.random() - 0.5) * 3.0;
      p.vy = 0.6 + Math.random() * 1.1;
      p.vz = (Math.random() - 0.5) * 1.0;
      p.mesh.position.set(x, y + 0.08, 0.1);
      p.mesh.scale.setScalar(p.startScale);
      p.mesh.visible = true;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.62;
      spawned++;
    }
  }

  // ─── WORLD UPDATES ─────────────────────────────────────────────────────────

  private updateWorldMotion(dt: number): void {
    // Drifting sky clouds
    for (let i = 0; i < this.bgClouds.length; i++) {
      const c = this.bgClouds[i];
      c.position.x += (0.28 + (i % 3) * 0.08) * dt;
      if (c.position.x > 145) c.position.x = -34;
    }

    // Moving platforms (exact topY delta stored for smooth rider carry)
    for (const plat of this.platforms) {
      plat.prevX = plat.x;
      plat.prevTopY = plat.topY;
      if (plat.move) {
        const offset =
          Math.sin(this.worldTime * plat.move.speed + plat.move.phase) *
          plat.move.range;
        plat.x = plat.baseX + (plat.move.axis === 'x' ? offset : 0);
        plat.topY = plat.baseTopY + (plat.move.axis === 'y' ? offset : 0);
        plat.mesh.position.set(plat.x, plat.topY, 0);
      }
      plat.dx = plat.x - plat.prevX;
      plat.dy = plat.topY - plat.prevTopY;
    }

    // Mystery boxes gentle bounce spring + sparkle pulse
    for (const mb of this.mysteryBoxes) {
      if (mb.bumpOffset !== 0 || mb.bumpVel !== 0) {
        const f = -180 * mb.bumpOffset - 18 * mb.bumpVel;
        mb.bumpVel += f * dt;
        mb.bumpOffset += mb.bumpVel * dt;
        if (Math.abs(mb.bumpOffset) < 0.004 && Math.abs(mb.bumpVel) < 0.02) {
          mb.bumpOffset = 0;
          mb.bumpVel = 0;
        }
        mb.group.position.y = mb.y + mb.bumpOffset;
      }
      if (!mb.used && mb.revealed) {
        mb.activeMat.emissiveIntensity =
          0.16 + Math.sin(this.worldTime * 3.8 + mb.x) * 0.09;
      }
    }

    // Emerging, floating & gently player-homing EarnOS 3D Power-Ups
    for (const pu of this.powerUps) {
      if (pu.collected) continue;
      if (pu.emergeProgress < 1) {
        pu.emergeProgress = Math.min(1, pu.emergeProgress + dt / 0.38);
      }
      const easeOut = 1 - Math.pow(1 - pu.emergeProgress, 3);
      if (pu.emergeProgress < 1) {
        pu.baseY = THREE.MathUtils.lerp(pu.startY, pu.targetY, easeOut);
      } else if (this.phase === 'playing') {
        // Gently glide toward the player once emerged when they come close!
        const targetPX = this.px;
        const targetPY = this.py + 0.92;
        const dx = targetPX - pu.baseX;
        const dy = targetPY - pu.baseY;
        if (Math.abs(dx) < POWERUP_DRIFT_RADIUS_X && Math.abs(dy) < POWERUP_DRIFT_RADIUS_Y) {
          const dist = Math.hypot(dx, dy);
          if (dist > 0.05) {
            const step = Math.min(
              dist,
              dt * (3.2 + (1 - Math.min(1, dist / POWERUP_DRIFT_RADIUS_X)) * 3.0),
            );
            pu.baseX += (dx / dist) * step;
            pu.baseY += (dy / dist) * step;
          }
        }
      }
      const bob = pu.emergeProgress >= 0.95 ? Math.sin(this.worldTime * 3.4 + pu.baseX) * 0.12 : 0;
      pu.x = pu.baseX;
      pu.y = pu.baseY + bob;
      pu.visual.group.position.set(pu.x, pu.y, 0);
      pu.visual.group.scale.setScalar(0.45 + easeOut * 0.55);
      pu.visual.spinGroup.rotation.y += dt * 2.8;
      if (pu.visual.ringMesh) {
        pu.visual.ringMesh.rotation.z += dt * 2.1;
      }
    }

    // Active power-up countdowns & translucent player FX auras
    if (this.phase === 'playing') {
      for (const k of Object.keys(this.powerTimers) as PowerUpKind[]) {
        const rem = (this.powerTimers[k] ?? 0) - dt;
        if (rem <= 0) {
          delete this.powerTimers[k];
        } else {
          this.powerTimers[k] = rem;
        }
      }
    }
    const shieldRem = this.powerTimers.shield ?? 0;
    if (this.shieldAuraMesh) {
      this.shieldAuraMesh.visible = shieldRem > 0;
      if (shieldRem > 0) {
        const mat = this.shieldAuraMesh.material as THREE.MeshBasicMaterial;
        const pulse = 0.18 + Math.sin(this.worldTime * 6) * 0.06;
        const warn = shieldRem < 3 ? (Math.sin(this.worldTime * 18) > 0 ? 1 : 0.35) : 1;
        mat.opacity = pulse * warn;
        this.shieldAuraMesh.scale.setScalar(1 + Math.sin(this.worldTime * 4.5) * 0.04);
      }
    }
    if (this.powerAuraRing) {
      const auraKind: PowerUpKind | null = this.powerTimers.emerald
        ? 'emerald'
        : this.powerTimers.reward_boost
          ? 'reward_boost'
          : this.powerTimers.magnet
            ? 'magnet'
            : this.powerTimers.double_jump
              ? 'double_jump'
              : null;
      this.powerAuraRing.visible = auraKind !== null;
      if (auraKind) {
        const mat = this.powerAuraRing.material as THREE.MeshBasicMaterial;
        mat.color.setHex(POWER_UP_META[auraKind].colorHex);
        mat.opacity = 0.45 + Math.sin(this.worldTime * 8) * 0.2;
        const s = 0.92 + Math.sin(this.worldTime * 6) * 0.14;
        this.powerAuraRing.scale.set(s, 1, s);
      }
    }

    // Patrolling enemies
    for (const en of this.enemies) {
      if (en.state === 'dead') continue;
      if (en.state === 'squashed') {
        en.squashTimer += dt;
        en.visual.group.scale.set(1.35, Math.max(0.12, 0.25 - en.squashTimer * 0.4), 1.35);
        if (en.squashTimer >= 0.42) {
          en.state = 'dead';
          en.visual.group.visible = false;
        }
        continue;
      }
      if (this.phase === 'playing') {
        en.x += en.dir * en.speed * dt;
        if (en.x <= en.minX) {
          en.x = en.minX;
          en.dir = 1;
        } else if (en.x >= en.maxX) {
          en.x = en.maxX;
          en.dir = -1;
        }
      }
      en.walkCycle += dt * (this.phase === 'playing' ? 10 : 4);
      en.visual.group.position.set(en.x, en.groundY, 0);
      en.visual.leftFoot.position.z = Math.sin(en.walkCycle) * 0.14;
      en.visual.rightFoot.position.z = -Math.sin(en.walkCycle) * 0.14;
      en.visual.body.position.y = Math.abs(Math.cos(en.walkCycle)) * 0.06;
      en.visual.group.rotation.y = THREE.MathUtils.damp(
        en.visual.group.rotation.y,
        en.dir > 0 ? 0.35 : -0.35,
        8,
        dt,
      );
    }

    // Collectible EarnOS coins — POP STRAIGHT UP IN PLACE (NEVER STICK TO PLAYER!)
    for (const coin of this.coins) {
      if (coin.state === 'collected') continue;
      if (coin.state === 'idle') {
        const bob = Math.sin(this.worldTime * 2.8 + coin.phase) * 0.15;
        coin.mesh.rotation.y = this.worldTime * 2.35 + coin.phase;
        coin.mesh.position.set(coin.baseX, coin.baseY + bob, 0);
        coin.shadow.position.set(coin.baseX, coin.baseY - 0.85, 0);
        coin.shadow.scale.setScalar(Math.max(0.35, 0.55 - bob * 0.3));
      } else if (coin.state === 'collecting') {
        coin.collectTimer += dt;
        const dur = coin.isPopupReward ? 0.58 : 0.36;
        const p = Math.min(1, coin.collectTimer / dur);
        // Strictly anchored at coin's OWN world X (popOriginX) — rises straight up, spins, vanishes!
        const rise = coin.isPopupReward ? 2.6 : 1.75;
        const arcY = coin.popOriginY + Math.sin(p * Math.PI * 0.85) * rise;
        coin.mesh.position.set(coin.popOriginX, arcY, 0);
        coin.mesh.rotation.y += dt * (12 + p * 18);
        const s =
          p < 0.25
            ? THREE.MathUtils.lerp(1.0, 1.38, p / 0.25)
            : THREE.MathUtils.lerp(1.38, 0.0, (p - 0.25) / 0.75);
        coin.mesh.scale.setScalar(Math.max(0.001, s));
        coin.shadow.visible = false;
        if (p >= 1) {
          coin.state = 'collected';
          coin.mesh.visible = false;
        }
      }
    }

    // Floating heart reward pickups from mystery boxes
    for (const h of this.hearts) {
      if (!h.active) continue;
      h.age += dt;
      if (h.vy > 0 || h.age < 0.45) {
        h.vy -= 14 * dt;
        h.y += h.vy * dt;
      }
      h.mesh.position.set(h.x, h.y + Math.sin(this.worldTime * 3.5) * 0.1, 0);
      h.mesh.rotation.y += dt * 2.2;
      if (
        this.phase === 'playing' &&
        Math.hypot(this.px - h.x, this.py + 0.85 - h.y) < 1.25
      ) {
        h.active = false;
        h.mesh.visible = false;
        this.lives = Math.min(MAX_LIVES, this.lives + 1);
        this.addScore(300);
        soundEngine.playHeart();
        this.spawnSparkBurst(h.x, h.y, 0x0c8df5, 12);
        this.emitSnapshot(true);
      }
    }

    // Animated Lava River UV scroll & Waterfall UV cascade
    if (this.floorVis?.scrollTex) {
      this.floorVis.scrollTex.offset.x = (this.worldTime * 0.08) % 1;
      this.floorVis.scrollTex.offset.y = Math.sin(this.worldTime * 0.45) * 0.05;
    }
    for (const wfTex of this.waterfallTextures) {
      wfTex.offset.y = (this.worldTime * 0.72) % 1;
    }
    for (let i = 0; i < this.mistPuffs.length; i++) {
      const mp = this.mistPuffs[i];
      mp.position.y = -13.5 + Math.sin(this.worldTime * 2.2 + i * 1.4) * 0.38;
      mp.scale.setScalar(0.95 + Math.sin(this.worldTime * 1.8 + i) * 0.14);
    }

    // Animated Hazards (leaping lava fireballs & spinning firebars)
    for (const hz of this.hazards) {
      if (hz.kind === 'fireball' && hz.visual.orbMesh) {
        const s = Math.sin(this.worldTime * hz.speed + hz.phase);
        const arc = Math.max(0, s);
        hz.curY = hz.baseY + arc * hz.range;
        hz.visual.orbMesh.position.y = hz.curY - hz.baseY;
        const pulse = 0.92 + Math.sin(this.worldTime * 12) * 0.12;
        hz.visual.orbMesh.scale.setScalar(pulse);
      } else if (hz.kind === 'firebar' && hz.visual.armGroup) {
        hz.angle = this.worldTime * hz.speed + hz.phase;
        hz.visual.armGroup.rotation.z = hz.angle;
      }
    }

    // Ambient themed particles following camera viewport (data motes, sunlit pollen, golden sparkles)
    const themeId = LEVELS[this.levelIndex].theme.themeId;
    const camX = this.camTarget.x;
    for (const ap of this.ambientParticles) {
      if (themeId === 'city' || themeId === 'verification') {
        ap.oy += ap.speed * 1.15 * dt;
        if (ap.oy > 14) ap.oy = -3;
        ap.mesh.position.set(
          camX + ap.ox + Math.sin(this.worldTime * 1.8 + ap.phase) * 0.9 * ap.driftX,
          ap.oy,
          ap.oz,
        );
      } else if (themeId === 'rewards' || themeId === 'hq') {
        ap.oy += ap.speed * 0.85 * dt;
        if (ap.oy > 14) ap.oy = -2;
        ap.mesh.position.set(
          camX + ap.ox + Math.sin(this.worldTime * 1.4 + ap.phase) * 1.25 * ap.driftX,
          this.py + ap.oy * 0.55 + Math.cos(this.worldTime * 1.1 + ap.phase) * 0.6,
          ap.oz,
        );
      } else {
        ap.mesh.position.set(
          camX + ap.ox + Math.sin(this.worldTime * 0.85 + ap.phase) * 1.8 * ap.driftX,
          this.py + ap.oy + Math.cos(this.worldTime * 0.9 + ap.phase) * 0.8,
          ap.oz,
        );
      }
    }

    // Event banner & gate hint timers
    if (this.eventBannerTimer > 0) {
      this.eventBannerTimer = Math.max(0, this.eventBannerTimer - dt);
      if (this.eventBannerTimer === 0) {
        this.eventBanner = null;
      }
    }
    if (this.gateHintCooldown > 0) {
      this.gateHintCooldown = Math.max(0, this.gateHintCooldown - dt);
    }

    // Brand Mission Portals spin
    for (const mp of this.missionPortals) {
      mp.vis.ring.rotation.z += dt * (mp.completed ? 3.2 : 1.5);
    }

    // Verification Keys float & rotate
    for (const vk of this.verificationKeys) {
      if (vk.collected) continue;
      vk.vis.spinGroup.rotation.y += dt * 2.1;
      vk.vis.group.position.y =
        vk.def.y + Math.sin(this.worldTime * 3.0 + vk.def.x * 0.3) * 0.18;
    }

    // zkTLS Verification Gates smoothly retract & fade once verified
    for (const vg of this.verificationGates) {
      const target = vg.unlocked ? 1 : 0;
      vg.openProgress = THREE.MathUtils.damp(vg.openProgress, target, 7, dt);
      vg.vis.openProgress = vg.openProgress;
      vg.vis.shieldMesh.scale.y = Math.max(0.01, 1 - vg.openProgress);
      vg.vis.shieldMesh.position.y =
        vg.def.height * 0.5 + vg.openProgress * vg.def.height * 0.5;
      vg.vis.shieldMat.opacity = Math.max(0, 0.55 * (1 - vg.openProgress));
      vg.vis.shieldMesh.visible = vg.openProgress < 0.98;
      if (vg.unlocked) {
        vg.vis.accentMat.color.setHex(0x10b981);
        vg.vis.accentMat.emissive.setHex(0x059669);
      }
    }

    // Reward Chest hinged lid swing & interior glow
    for (const rc of this.rewardChests) {
      const target = rc.opened ? 1 : 0;
      rc.vis.openProgress = THREE.MathUtils.damp(rc.vis.openProgress, target, 7, dt);
      rc.vis.lidGroup.rotation.x = -1.85 * rc.vis.openProgress;
      rc.vis.glowMat.opacity = 0.08 + 0.8 * rc.vis.openProgress;
    }

    // Stablecoin-inspired Reward Tokens float & rotate
    for (const st of this.stableTokens) {
      if (st.collected) continue;
      st.vis.group.rotation.y += dt * 2.3;
      st.vis.group.position.y =
        st.def.y + Math.sin(this.worldTime * 3.2 + st.def.x * 0.4) * 0.16;
    }

    // Multiple EarnOS checkpoint flags rise smoothly, swap to active EarnOS emblem, and wave gently
    for (const cp of this.checkpointsVis) {
      const target = cp.reached ? 1 : 0;
      cp.flagLift = THREE.MathUtils.damp(cp.flagLift, target, 6, dt);
      cp.flagMesh.position.y = 1.25 + cp.flagLift * 2.02;
      cp.flagMesh.rotation.y = Math.sin(this.worldTime * 3.6 + cp.x * 0.2) * (cp.reached ? 0.16 : 0.06);
      const desiredTex = cp.reached ? cp.activeTex : cp.idleTex;
      if (cp.beaconMat.map !== desiredTex) {
        cp.beaconMat.map = desiredTex;
        cp.beaconMat.needsUpdate = true;
      }
      cp.beaconMat.emissiveIntensity = cp.reached
        ? 0.65 + Math.sin(this.worldTime * 4) * 0.18
        : 0.16;
      cp.ringMat.color.setHex(cp.reached ? 0x34d399 : 0x10b981);
      cp.ringMat.opacity = cp.reached
        ? 0.72 + Math.sin(this.worldTime * 4.5) * 0.2
        : 0.25;
    }

    // Castle waving flags, rotating EarnOS crest coin & Grand Victory beams/fireworks
    if (this.castleVis) {
      this.castleVis.emblemCoin.rotation.y +=
        dt * (this.phase === 'level_complete' ? 3.2 : 1.5);
      this.castleVis.flags.forEach((f, idx) => {
        f.rotation.y = Math.sin(this.worldTime * 3.8 + idx) * 0.22;
      });
      const isHQ = Boolean(LEVELS[this.levelIndex].castle.hq);
      const beamTargetOpacity =
        this.phase === 'level_complete'
          ? 0.3 + Math.sin(this.worldTime * 5) * 0.08
          : isHQ
          ? 0.07 + Math.sin(this.worldTime * 2) * 0.015
          : 0;
      for (const b of this.castleVis.victoryBeams) {
        const bm = b.material as THREE.MeshBasicMaterial;
        bm.opacity = THREE.MathUtils.damp(bm.opacity, beamTargetOpacity, 5, dt);
      }
    }

    // Special Victory Fireworks fountains on Castle Clear!
    if (this.phase === 'level_complete') {
      this.victoryTimer += dt;
      this.victoryBurstCooldown -= dt;
      if (this.victoryBurstCooldown <= 0) {
        const def = LEVELS[this.levelIndex];
        const isGrand = Boolean(def.castle.grand);
        this.victoryBurstCooldown = isGrand ? 0.42 : 0.72;
        const ox = (Math.random() - 0.5) * (isGrand ? 9.5 : 6.0);
        const oy = 4.2 + Math.random() * 5.8;
        const palette = isGrand
          ? [0xfde047, 0x0c8df5, 0xffffff, 0xf97316]
          : [0xffd43b, 0x0c8df5, 0xffffff];
        const col = palette[Math.floor(Math.random() * palette.length)];
        this.spawnSparkBurst(
          def.castle.x + ox,
          def.castle.groundY + oy,
          col,
          isGrand ? 16 : 10,
        );
      }
    }
  }

  private updateFX(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 9.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 6;
      const t = 1 - p.age / p.life;
      p.mesh.scale.setScalar(p.startScale * t);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = t;
    }

    for (const p of this.dustParticles) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      const t = p.age / p.life;
      p.mesh.scale.setScalar(p.startScale * (1 + t * 0.9));
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.55;
    }

    for (const r of this.rings) {
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.life) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const p = r.age / r.life;
      r.mesh.scale.setScalar(0.45 + p * 2.5);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
    }
  }

  private addScore(points: number): void {
    const mult = (this.powerTimers.reward_boost ?? 0) > 0 ? 2 : 1;
    this.score += points * mult;
  }

  private spawnPowerUp(id: string, kind: PowerUpKind, x: number, boxCenterY: number): void {
    const startY = boxCenterY + BOX_HALF * 0.45;
    const targetY = boxCenterY + BOX_HALF + POWERUP_HOVER_ABOVE_BOX;
    const visual = createPowerUpMesh(kind);
    visual.group.position.set(x, startY, 0);
    visual.group.scale.setScalar(0.45);
    this.levelGroup.add(visual.group);
    this.powerUps.push({
      id,
      kind,
      visual,
      baseX: x,
      baseY: startY,
      startY,
      targetY,
      x,
      y: startY,
      emergeProgress: 0,
      collected: false,
    });
  }

  private bonkMysteryBox(mb: RuntimeMysteryBox): void {
    mb.bumpVel = 6.8;
    if (!mb.revealed) {
      mb.revealed = true;
      mb.activeMat.transparent = false;
      mb.activeMat.opacity = 1;
      mb.mesh.castShadow = !this.isSoftwareGl;
      this.secretsFound++;
    }
    if (mb.used) {
      soundEngine.playBoxBonk(false);
      return;
    }

    mb.used = true;
    mb.mesh.material = mb.usedMat;
    soundEngine.playBoxBonk(true);
    // Green + golden celebration burst!
    this.spawnSparkBurst(mb.x, mb.y + BOX_HALF + 0.35, 0x10b981, 10);
    this.spawnSparkBurst(mb.x, mb.y + BOX_HALF + 0.45, 0xfbbf24, 10);

    if (mb.reward === 'heart') {
      this.spawnHeartReward(mb.x, mb.y + BOX_HALF + 0.65);
      this.addScore(200);
      soundEngine.playVoice('amazing');
    } else if (mb.reward === 'coins' || mb.reward === 'big_coins') {
      const count = mb.reward === 'big_coins' ? 3 : 1;
      for (let i = 0; i < count; i++) {
        this.coinsCollected++;
        this.addScore(150);
        const spread = count === 1 ? 0 : (i - 1) * 0.95;
        this.addCoin(
          `${mb.id}_pop_${i}`,
          mb.x + spread,
          mb.y + BOX_HALF + 0.55 + i * 0.25,
          i * 0.4,
          true,
        );
      }
      soundEngine.playCoin(this.combo + 1);
      soundEngine.playVoice('earnos');
    } else {
      // Spawn glowing interactive 3D EarnOS Power-Up emerging smoothly at a reachable height above box!
      this.spawnPowerUp(`${mb.id}_pu`, mb.reward, mb.x, mb.y);
      soundEngine.playVoice('earnos');
      this.setEventBanner(`EarnOS! ${POWER_UP_META[mb.reward].label} Spawned`, 'emerald');
    }
    this.playerRig.celebrateTimer = 0.38;
    this.emitSnapshot(true);
  }

  private stepPlayerPhysics(subDt: number): void {
    // 1. Carry player when riding a moving platform
    if (this.grounded && this.standingPlatform) {
      this.px += this.standingPlatform.dx;
      this.py += this.standingPlatform.dy;
    }

    // 2. Gather crisp horizontal input (ZERO automatic movement!)
    let moveX = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.virtualInput.left) {
      moveX -= 1;
    }
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.virtualInput.right) {
      moveX += 1;
    }

    const onIce = Boolean(this.grounded && this.standingPlatform?.slippery);
    const speedBoost = (this.powerTimers.emerald ?? 0) > 0;
    const maxSpeed = (onIce ? 9.1 : 8.4) * (speedBoost ? 1.34 : 1);
    const accel = (this.grounded ? (onIce ? 26 : 46) : 32) * (speedBoost ? 1.25 : 1);
    const drag = this.grounded ? (onIce ? 11.5 : 34) : 14;

    if (moveX !== 0) {
      this.vx = THREE.MathUtils.clamp(this.vx + moveX * accel * subDt, -maxSpeed, maxSpeed);
    } else {
      const decel = drag * subDt;
      if (Math.abs(this.vx) <= decel) this.vx = 0;
      else this.vx -= Math.sign(this.vx) * decel;
    }

    // 3. Coyote time & jump buffer
    if (this.grounded) {
      this.coyoteTimer = 0.14;
      this.jumpsUsed = 0;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - subDt);
    }
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - subDt);

    if (this.jumpBufferTimer > 0) {
      const maxJumps = (this.powerTimers.double_jump ?? 0) > 0 ? 3 : 2;
      if (this.coyoteTimer > 0) {
        this.vy = JUMP_VY;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.jumpsUsed = 1;
        this.standingPlatform = null;
        this.justJumpedFlag = true;
        this.playerRig.doubleJumpSpin = 0;
        soundEngine.playJump(false);
        this.spawnDust(this.px, this.py, 5);
      } else if (this.jumpsUsed < maxJumps) {
        const nextJumpNum = Math.max(this.jumpsUsed, 1) + 1;
        this.vy = nextJumpNum >= 3 ? TRIPLE_JUMP_VY : DOUBLE_JUMP_VY;
        this.jumpBufferTimer = 0;
        this.jumpsUsed = nextJumpNum;
        this.playerRig.doubleJumpSpin = 0;
        this.justJumpedFlag = true;
        soundEngine.playJump(true);
        this.spawnDust(this.px, this.py + 0.1, 6);
        if (nextJumpNum >= 3) {
          this.spawnSparkBurst(this.px, this.py + 0.25, 0x22d3ee, 8);
        }
      }
    }

    // 4. Gravity (crisp, predictable arc with safe terminal fall speed)
    const gravity = this.vy > 0 ? GRAVITY_UP : GRAVITY_DOWN;
    this.vy = Math.max(MAX_FALL_SPEED, this.vy - gravity * subDt);

    // 5. SWEPT HORIZONTAL (X) RESOLUTION — zero clipping through walls!
    const prevX = this.px;
    this.px += this.vx * subDt;
    // Clamp behind starting wall so player never falls off far left
    if (this.px < -3.4) {
      this.px = -3.4;
      if (this.vx < 0) this.vx = 0;
    }

    // 5b. Solid zkTLS Verification Gates (unlock automatically if player holds matching key)
    const pTopGate = this.py + PLAYER_HEIGHT;
    for (const gate of this.verificationGates) {
      if (gate.unlocked) continue;
      const gX = gate.def.x;
      const gMinY = gate.def.groundY;
      const gMaxY = gate.def.groundY + gate.def.height;
      const gateHalfW = 0.28;
      if (this.py < gMaxY && pTopGate > gMinY) {
        if (this.px + PLAYER_HALF_W > gX - gateHalfW && this.px - PLAYER_HALF_W < gX + gateHalfW) {
          if (this.collectedKeyIds.has(gate.def.keyId)) {
            gate.unlocked = true;
            this.gatesOpened++;
            this.addScore(400);
            soundEngine.playCheckpoint();
            soundEngine.playVoice('amazing');
            this.spawnSparkBurst(gX, gMinY + gate.def.height * 0.5, 0x10b981, 18);
            this.setEventBanner('zkTLS Gate Verified!', 'emerald');
            this.emitSnapshot(true);
          } else {
            if (prevX <= gX) {
              this.px = gX - gateHalfW - PLAYER_HALF_W - 0.001;
              if (this.vx > 0) this.vx = 0;
            } else {
              this.px = gX + gateHalfW + PLAYER_HALF_W + 0.001;
              if (this.vx < 0) this.vx = 0;
            }
            if (this.gateHintCooldown <= 0) {
              this.gateHintCooldown = 1.6;
              this.setEventBanner('Find Verification Key!', 'sky');
              this.emitSnapshot(true);
            }
          }
        }
      }
    }

    const pTopNow = this.py + PLAYER_HEIGHT;
    for (const plat of this.platforms) {
      const halfW = plat.width * 0.5;
      if (Math.abs(this.px - plat.x) > halfW + PLAYER_HALF_W + 0.5) continue;
      const minX = plat.x - halfW;
      const maxX = plat.x + halfW;
      const maxY = plat.topY;
      const minY = plat.topY - plat.height;

      // Only treat as side wall if player vertically overlaps inside the slab (not walking on top!)
      if (pTopNow > minY + 0.14 && this.py < maxY - 0.18) {
        if (this.px + PLAYER_HALF_W > minX && this.px - PLAYER_HALF_W < maxX) {
          if (this.vx > 0 && this.px < plat.x) {
            this.px = minX - PLAYER_HALF_W - 0.001;
            this.vx = 0;
          } else if (this.vx < 0 && this.px > plat.x) {
            this.px = maxX + PLAYER_HALF_W + 0.001;
            this.vx = 0;
          }
        }
      }
    }

    for (const mb of this.mysteryBoxes) {
      if (!mb.revealed) continue;
      const minX = mb.x - BOX_HALF;
      const maxX = mb.x + BOX_HALF;
      const minY = mb.y - BOX_HALF;
      const maxY = mb.y + BOX_HALF;
      if (pTopNow > minY + 0.12 && this.py < maxY - 0.14) {
        if (this.px + PLAYER_HALF_W > minX && this.px - PLAYER_HALF_W < maxX) {
          if (this.vx > 0 && this.px < mb.x) {
            this.px = minX - PLAYER_HALF_W - 0.001;
            this.vx = 0;
          } else if (this.vx < 0 && this.px > mb.x) {
            this.px = maxX + PLAYER_HALF_W + 0.001;
            this.vx = 0;
          }
        }
      }
    }

    // 6. SWEPT VERTICAL (Y) RESOLUTION — exact landing flush on tops & bonking underside!
    const prevY = this.py;
    const prevTop = prevY + PLAYER_HEIGHT;
    this.py += this.vy * subDt;
    const nextTop = this.py + PLAYER_HEIGHT;

    let landedOnPlat: RuntimePlatform | null = null;
    let landedY = -Infinity;
    const wasGrounded = this.grounded;

    // 6a. Check landing on platform tops
    if (this.vy <= 0) {
      for (const plat of this.platforms) {
        const minX = plat.x - plat.width / 2;
        const maxX = plat.x + plat.width / 2;
        if (this.px + PLAYER_HALF_W - 0.05 > minX && this.px - PLAYER_HALF_W + 0.05 < maxX) {
          const topY = plat.topY;
          if (prevY >= topY - 0.24 && this.py <= topY + 0.04) {
            if (topY > landedY) {
              landedY = topY;
              landedOnPlat = plat;
            }
          }
        }
      }

      // Also land solidly on top of revealed Mystery Boxes!
      for (const mb of this.mysteryBoxes) {
        if (!mb.revealed) continue;
        const minX = mb.x - BOX_HALF;
        const maxX = mb.x + BOX_HALF;
        if (this.px + PLAYER_HALF_W - 0.05 > minX && this.px - PLAYER_HALF_W + 0.05 < maxX) {
          const topY = mb.y + BOX_HALF;
          if (prevY >= topY - 0.24 && this.py <= topY + 0.03) {
            if (topY > landedY) {
              landedY = topY;
              landedOnPlat = null;
            }
          }
        }
      }
    }

    // 6b. Check head bonks upward against undersides of mystery boxes & platforms
    if (this.vy > 0) {
      for (const mb of this.mysteryBoxes) {
        const minX = mb.x - BOX_HALF;
        const maxX = mb.x + BOX_HALF;
        const minY = mb.y - BOX_HALF;
        if (this.px + PLAYER_HALF_W - 0.08 > minX && this.px - PLAYER_HALF_W + 0.08 < maxX) {
          if (prevTop <= minY + 0.25 && nextTop >= minY) {
            this.py = minY - PLAYER_HEIGHT - 0.01;
            this.vy = -1.6;
            this.bonkMysteryBox(mb);
            break;
          }
        }
      }

      for (const plat of this.platforms) {
        if (plat.height > 2.2) continue; // Only thin elevated bricks/bridges have undersides
        const minX = plat.x - plat.width / 2;
        const maxX = plat.x + plat.width / 2;
        const minY = plat.topY - plat.height;
        if (this.px + PLAYER_HALF_W - 0.08 > minX && this.px - PLAYER_HALF_W + 0.08 < maxX) {
          if (prevTop <= minY + 0.22 && nextTop >= minY) {
            this.py = minY - PLAYER_HEIGHT - 0.01;
            this.vy = -1.4;
            break;
          }
        }
      }
    }

    if (landedY > -900) {
      if (!wasGrounded && this.vy < -2.2) {
        const impact = THREE.MathUtils.clamp(Math.abs(this.vy) / 14, 0.25, 1.0);
        this.justLandedFlag = true;
        this.landImpactStrength = Math.max(this.landImpactStrength, impact);
        this.screenShake = Math.max(this.screenShake, impact * 0.14);
        soundEngine.playLand(impact);
        this.spawnDust(this.px, landedY, Math.round(3 + impact * 3));
      }
      this.py = landedY;
      this.vy = 0;
      this.grounded = true;
      this.standingPlatform = landedOnPlat;
    } else {
      this.grounded = false;
      this.standingPlatform = null;
    }
  }

  private updateGameplay(dt: number): void {
    const def = LEVELS[this.levelIndex];
    this.elapsed += dt;

    // Short death animation (player pops gently upright & fades before respawning at lastSafePosition)
    if (this.deathAnimTimer > 0) {
      this.deathAnimTimer = Math.max(0, this.deathAnimTimer - dt);
      const p = 1 - this.deathAnimTimer / 0.45;
      const pop = Math.sin(p * Math.PI) * 1.15;
      const scale = Math.max(0.22, 1 - p * 0.72);
      this.playerRig.root.visible = true;
      this.playerRig.root.rotation.order = 'YXZ';
      this.playerRig.root.rotation.set(0, this.playerRig.curFacing, 0);
      this.playerRig.root.scale.setScalar(scale);
      this.playerRig.root.position.set(this.px, this.deathAnimFromY + pop, 0);

      if (this.deathAnimTimer <= 0) {
        if (this.lives <= 0) {
          this.playerRig.root.scale.setScalar(1);
          this.playerRig.root.visible = true;
          this.phase = 'game_over';
          soundEngine.stopMusic();
          soundEngine.playGameOver();
          this.emitSnapshot(true);
          return;
        }
        // Respawn smoothly at lastSafePosition (preserving camera position & all progress!)
        const safe = this.getSafeNearDeathRespawn();
        this.resetPlayerTo(safe.x, safe.y, false);
        this.invulnTimer = 2.0;
        this.respawnFxTimer = 0.55;
        this.spawnSparkBurst(safe.x, safe.y + 0.8, 0x10b981, 18);
        this.spawnSparkBurst(safe.x, safe.y + 1.25, 0x6ee7b7, 12);
        this.setEventBanner(
          `Respawned · ${this.lives} ${this.lives === 1 ? 'Life' : 'Lives'} Left · 2s Shield`,
          'emerald',
        );
        this.emitSnapshot(true);
      }
      return;
    }

    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.combo = 0;
    }

    if (this.respawnFxTimer > 0) {
      this.respawnFxTimer = Math.max(0, this.respawnFxTimer - dt);
      const t = 1 - this.respawnFxTimer / 0.55;
      const easeScale = 0.68 + (1 - Math.pow(1 - t, 3)) * 0.32;
      this.playerRig.root.scale.setScalar(easeScale);
    } else {
      this.playerRig.root.scale.setScalar(1);
    }

    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      this.playerRig.root.visible = Math.floor(this.invulnTimer * 18) % 2 === 0;
    } else {
      this.playerRig.root.visible = true;
    }

    // Track crisp horizontal input direction for facing & run blend
    this.moveInputX = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.virtualInput.left) {
      this.moveInputX -= 1;
    }
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.virtualInput.right) {
      this.moveInputX += 1;
    }

    // Sub-step physics so collisions never tunnel even at low FPS
    this.justJumpedFlag = false;
    this.justLandedFlag = false;
    this.landImpactStrength = 0;

    const maxSub = 1 / 60;
    let remaining = dt;
    const prevPlayerY = this.py;
    while (remaining > 0.0001) {
      const step = Math.min(remaining, maxSub);
      this.stepPlayerPhysics(step);
      remaining -= step;
    }

    const absVx = Math.abs(this.vx);

    // Footsteps & subtle stride-synced dust puffs
    if (this.grounded && absVx > 1.8) {
      this.stepSoundTimer -= dt;
      if (this.stepSoundTimer <= 0) {
        soundEngine.playStep();
        if (absVx > 2.2) {
          this.spawnDust(this.px, this.py, 2);
        }
        this.stepSoundTimer = Math.max(0.18, 0.34 - absVx * 0.015);
      }
    } else {
      this.stepSoundTimer = 0.05;
    }

    // Collect emerging EarnOS Power-Ups using full body-box distance (reliable head/torso/feet pickup!)
    for (const pu of this.powerUps) {
      if (pu.collected || pu.emergeProgress < 0.18) continue;
      const closestX = THREE.MathUtils.clamp(
        pu.x,
        this.px - PLAYER_HALF_W,
        this.px + PLAYER_HALF_W,
      );
      const closestY = THREE.MathUtils.clamp(
        pu.y,
        this.py,
        this.py + PLAYER_HEIGHT,
      );
      const dx = pu.x - closestX;
      const dy = pu.y - closestY;
      if (dx * dx + dy * dy <= POWERUP_PICKUP_RADIUS * POWERUP_PICKUP_RADIUS) {
        pu.collected = true;
        pu.visual.group.visible = false;
        this.levelGroup.remove(pu.visual.group);
        pu.visual.disposables.forEach((d) => d.dispose());
        const meta = POWER_UP_META[pu.kind];
        this.powerTimers[pu.kind] = meta.duration;
        this.addScore(250);
        soundEngine.playPowerUpCollect(pu.kind);
        soundEngine.playVoice('earnos', true);
        this.spawnSparkBurst(pu.x, pu.y, 0x10b981, 14);
        this.spawnSparkBurst(pu.x, pu.y + 0.2, 0xfbbf24, 12);
        this.playerRig.celebrateTimer = 0.45;
        this.setEventBanner(`${meta.label}! (${meta.duration}s)`, 'emerald');
        this.emitSnapshot(true);
      }
    }

    // Coin Magnet pull + collect EarnOS coins (pops straight up at coin's OWN position!)
    const magnetOn = (this.powerTimers.magnet ?? 0) > 0;
    for (const coin of this.coins) {
      if (coin.state !== 'idle') continue;
      if (!magnetOn && Math.abs(this.px - coin.baseX) > 2.2) continue;
      const dx = this.px - coin.baseX;
      const dy = this.py + 0.88 - coin.mesh.position.y;
      const distSq = dx * dx + dy * dy;
      if (magnetOn && distSq < 7.5 * 7.5 && distSq > 1.1 * 1.1) {
        const pull = Math.min(1, dt * 7.2);
        coin.baseX += (this.px - coin.baseX) * pull;
        coin.baseY += (this.py + 0.88 - coin.baseY) * pull;
      }
      const cdx = this.px - coin.baseX;
      const cdy = this.py + 0.88 - coin.mesh.position.y;
      if (cdx * cdx + cdy * cdy < 1.15 * 1.15) {
        coin.state = 'collecting';
        coin.collectTimer = 0;
        coin.popOriginX = coin.baseX;
        coin.popOriginY = coin.mesh.position.y;
        this.coinsCollected++;
        this.combo = Math.min(20, this.combo + 1);
        this.comboTimer = 2.8;
        this.addScore(100 + Math.min(10, this.combo - 1) * 20);
        this.playerRig.celebrateTimer = 0.32;
        soundEngine.playCoin(this.combo);
        this.spawnSparkBurst(coin.popOriginX, coin.popOriginY, 0xffd43b, 9);
        this.emitSnapshot(false);
      }
    }

    // Enemy stomp / hurt checks
    for (const en of this.enemies) {
      if (en.state !== 'alive') continue;
      const dx = Math.abs(this.px - en.x);
      if (dx > 1.4) continue;
      const dy = this.py - en.groundY;
      if (dx < 0.92 && dy < 1.12 && dy > -0.6) {
        const fallingOnto = this.vy <= 0 && prevPlayerY >= en.groundY + 0.45;
        if (fallingOnto) {
          // Stomp enemy Mario-style!
          en.state = 'squashed';
          en.squashTimer = 0;
          this.enemiesDefeated++;
          this.addScore(200);
          this.vy = 11.4;
          this.grounded = false;
          this.jumpsUsed = 1;
          this.justJumpedFlag = true;
          soundEngine.playStomp();
          this.spawnSparkBurst(en.x, en.groundY + 0.65, 0xffffff, 10);
          this.screenShake = Math.max(this.screenShake, 0.14);
          this.emitSnapshot(true);
        } else if (this.invulnTimer <= 0) {
          this.handleHurt(false);
          return;
        }
      }
    }

    // Hazard collision checks (icicle spikes, leaping fireballs, rotating firebars)
    if (this.invulnTimer <= 0) {
      for (const hz of this.hazards) {
        if (hz.kind === 'icicle_spike') {
          if (
            Math.abs(this.px - hz.x) < hz.width * 0.44 + PLAYER_HALF_W * 0.65 &&
            this.py < hz.baseY + 0.85 &&
            this.py + PLAYER_HEIGHT > hz.baseY + 0.12
          ) {
            this.handleHurt(false);
            return;
          }
        } else if (hz.kind === 'fireball') {
          const dx = this.px - hz.x;
          const dy = this.py + 0.82 - hz.curY;
          if (dx * dx + dy * dy < 0.72 * 0.72) {
            this.handleHurt(false);
            return;
          }
        } else if (hz.kind === 'firebar') {
          const cosA = Math.cos(hz.angle);
          const sinA = Math.sin(hz.angle);
          let hit = false;
          for (let s = 1; s <= 4; s++) {
            const bx = hz.x + cosA * (s / 4) * hz.radius;
            const by = hz.baseY + sinA * (s / 4) * hz.radius;
            const dx = this.px - bx;
            const dy = this.py + 0.85 - by;
            if (dx * dx + dy * dy < 0.64 * 0.64) {
              hit = true;
              break;
            }
          }
          if (hit) {
            this.handleHurt(false);
            return;
          }
        }
      }
    }

    // Brand Mission Portals
    for (const mp of this.missionPortals) {
      if (mp.completed) continue;
      if (
        Math.abs(this.px - mp.def.x) < 1.35 &&
        Math.abs(this.py - mp.def.groundY) < 3.4
      ) {
        mp.completed = true;
        this.missionsCompleted++;
        this.addScore(350);
        mp.vis.coreMat.color.setHex(0x10b981);
        mp.vis.coreMat.opacity = 0.62;
        const rewardCount = Math.max(1, mp.def.rewardCoins);
        for (let i = 0; i < rewardCount; i++) {
          this.coinsCollected++;
          const spread = (i - (rewardCount - 1) / 2) * 0.55;
          this.addCoin(
            `${mp.def.id}_pop_${i}`,
            mp.def.x + spread,
            mp.def.groundY + 2.4 + (i % 2) * 0.35,
            i * 0.35,
            true,
          );
        }
        soundEngine.playCoin(this.combo + 2);
        soundEngine.playCheckpoint();
        this.spawnSparkBurst(mp.def.x, mp.def.groundY + 1.8, 0x10b981, 18);
        this.playerRig.celebrateTimer = 0.45;
        this.setEventBanner(`${mp.def.label} Completed!`, 'emerald');
        this.emitSnapshot(true);
      }
    }

    // Verification Key pickups
    for (const vk of this.verificationKeys) {
      if (vk.collected) continue;
      const dx = this.px - vk.def.x;
      const dy = this.py + 0.88 - vk.vis.group.position.y;
      if (dx * dx + dy * dy < 1.15 * 1.15) {
        vk.collected = true;
        vk.vis.group.visible = false;
        this.collectedKeyIds.add(vk.def.id);
        this.addScore(250);
        soundEngine.playCheckpoint();
        soundEngine.playVoice('amazing');
        this.spawnSparkBurst(vk.def.x, vk.def.y, 0x38bdf8, 16);
        this.playerRig.celebrateTimer = 0.35;
        this.setEventBanner('Verification Key Found!', 'sky');
        this.emitSnapshot(true);
      }
    }

    // EarnOS Reward Chests
    for (const rc of this.rewardChests) {
      if (rc.opened) continue;
      if (
        Math.abs(this.px - rc.def.x) < 1.35 &&
        Math.abs(this.py - rc.def.groundY) < 2.0
      ) {
        rc.opened = true;
        this.chestsOpened++;
        this.addScore(300);
        this.tokensCollected += rc.def.rewardTokens;
        for (let i = 0; i < rc.def.rewardCoins; i++) {
          this.coinsCollected++;
          const spread = (i - (rc.def.rewardCoins - 1) / 2) * 0.48;
          this.addCoin(
            `${rc.def.id}_pop_${i}`,
            rc.def.x + spread,
            rc.def.groundY + 1.35 + (i % 2) * 0.3,
            i * 0.4,
            true,
          );
        }
        soundEngine.playHeart();
        soundEngine.playCoin(this.combo + 1);
        soundEngine.playVoice('amazing');
        this.spawnSparkBurst(rc.def.x, rc.def.groundY + 1.2, 0xfbbf24, 20);
        this.playerRig.celebrateTimer = 0.42;
        this.setEventBanner('Reward Chest Unlocked!', 'amber');
        this.emitSnapshot(true);
      }
    }

    // Stablecoin-inspired in-game Reward Token pickups
    for (const st of this.stableTokens) {
      if (st.collected) continue;
      const dx = this.px - st.def.x;
      const dy = this.py + 0.88 - st.vis.group.position.y;
      if (dx * dx + dy * dy < 1.05 * 1.05) {
        st.collected = true;
        st.vis.group.visible = false;
        this.tokensCollected++;
        this.addScore(180);
        soundEngine.playCoin(Math.min(10, this.combo + 2));
        soundEngine.playVoice('amazing');
        this.spawnSparkBurst(st.def.x, st.def.y, 0x10b981, 14);
        this.playerRig.celebrateTimer = 0.25;
        this.emitSnapshot(true);
      }
    }

    // Multiple Checkpoints reach (saves exact safe platform-top respawn!)
    for (const cp of this.checkpointsVis) {
      if (cp.reached) continue;
      if (
        Math.abs(this.px - cp.x) < 1.8 &&
        Math.abs(this.py - cp.groundY) < 3.6
      ) {
        cp.reached = true;
        this.checkpointsReached++;
        const safe = this.getSafeRespawnPosition(cp.x, cp.groundY);
        this.respawnX = safe.x;
        this.respawnY = safe.y;
        this.addScore(250);
        soundEngine.playCheckpoint();
        soundEngine.playVoice('checkpoint');
        this.spawnSparkBurst(cp.x, cp.groundY + 2.2, 0x0c8df5, 16);
        this.setEventBanner(
          `Checkpoint Saved! (${this.checkpointsReached}/${def.checkpoints.length})`,
          'sky',
        );
        this.emitSnapshot(true);
      }
    }

    // Grand EarnOS Castle finish!
    if (
      Math.abs(this.px - def.castle.x) < 2.2 &&
      Math.abs(this.py - def.castle.groundY) < 3.2
    ) {
      this.handleLevelComplete(def);
      return;
    }

    // Fall into pit (deducts exactly 1 life & respawns at latest checkpoint while lives remain!)
    if (this.py < def.fallLimitY) {
      this.handleHurt(true);
      return;
    }

    // Update lastSafePosition strictly when standing steadily on a safe static platform
    this.updateLastSafePosition();

    // Update character transform & full blended skeletal animation controller (strictly upright!)
    this.playerRig.root.position.set(this.px, this.py, 0);
    animateEarnOSPlayer(this.playerRig, {
      vx: this.vx,
      vy: this.vy,
      grounded: this.grounded,
      justLanded: this.justLandedFlag,
      landImpact: this.landImpactStrength,
      justJumped: this.justJumpedFlag,
      isDoubleJumping: this.jumpsUsed >= 2,
      moveInputX: this.moveInputX,
      time: this.worldTime,
      dt,
    });
  }

  private handleHurt(fromFall = false): void {
    if (this.phase !== 'playing') return;
    if (this.deathAnimTimer > 0) return;
    if (!fromFall && this.invulnTimer > 0) return;

    // EarnOS Shield absorbs 1 enemy/hazard hit cleanly!
    if (!fromFall && (this.powerTimers.shield ?? 0) > 0) {
      delete this.powerTimers.shield;
      this.invulnTimer = 1.6;
      this.screenShake = 0.2;
      soundEngine.playShieldBreak();
      this.spawnSparkBurst(this.px, this.py + 0.9, 0x34d399, 16);
      this.setEventBanner('Shield Blocked Hit!', 'emerald');
      this.emitSnapshot(true);
      return;
    }

    soundEngine.playHurt();
    this.lives = Math.max(0, this.lives - 1);
    this.combo = 0;
    this.vx = 0;
    this.vy = 0;
    this.screenShake = 0.28;
    // Start crisp short death animation (respawn or Game Over fires cleanly when animation finishes)
    this.deathAnimTimer = 0.45;
    this.deathAnimFromY = fromFall ? this.lastSafePosition.y : this.py;
    this.spawnSparkBurst(
      this.px,
      Math.max(this.deathAnimFromY + 0.6, this.py + 0.6),
      0x10b981,
      14,
    );
    this.emitSnapshot(true);
  }

  private handleLevelComplete(def: LevelDef): void {
    soundEngine.stopMusic();
    soundEngine.playLevelComplete();
    soundEngine.playVoice(def.castle.hq ? 'victory' : 'lets_go', true);
    this.spawnSparkBurst(def.castle.x, def.castle.groundY + 2.6, 0xffd43b, 18);
    this.spawnSparkBurst(def.castle.x, def.castle.groundY + 3.6, 0x0c8df5, 16);

    const timeBonus = Math.max(0, Math.round((110 - this.elapsed) * 15));
    const finalScore = this.score + timeBonus;
    this.score = finalScore;

    const prev = this.records[this.levelIndex];
    const wasNextUnlocked =
      this.levelIndex + 1 < LEVELS.length
        ? this.isLevelUnlocked(this.levelIndex + 1)
        : true;
    const isNewBest = !prev.completed || finalScore > prev.bestScore;
    this.records[this.levelIndex] = {
      bestCoins: Math.max(prev.bestCoins, this.coinsCollected),
      bestScore: Math.max(prev.bestScore, finalScore),
      bestTime:
        prev.bestTime === null
          ? this.elapsed
          : Math.min(prev.bestTime, this.elapsed),
      completed: true,
    };
    saveRecords(this.records);
    this.lastUnlockedNext =
      this.levelIndex + 1 < LEVELS.length && !wasNextUnlocked;

    this.lastLevelCoins = this.coinsCollected;
    this.lastLevelTotal = this.baseCoinCount;
    this.lastLevelScore = finalScore;
    this.lastLevelTime = this.elapsed;
    this.lastIsNewBest = isNewBest;
    this.victoryTimer = 0;
    this.victoryBurstCooldown = 0.2;

    this.phase = 'level_complete';
    this.emitSnapshot(true);
  }

  private updatePlayerShadow(): void {
    let shadowY = -999;
    for (const plat of this.platforms) {
      if (
        plat.topY <= this.py + 0.25 &&
        this.px >= plat.x - plat.width / 2 &&
        this.px <= plat.x + plat.width / 2 &&
        plat.topY > shadowY
      ) {
        shadowY = plat.topY;
      }
    }
    for (const mb of this.mysteryBoxes) {
      if (!mb.revealed) continue;
      const topY = mb.y + BOX_HALF;
      if (
        topY <= this.py + 0.25 &&
        this.px >= mb.x - BOX_HALF &&
        this.px <= mb.x + BOX_HALF &&
        topY > shadowY
      ) {
        shadowY = topY;
      }
    }

    if (shadowY > -900) {
      const h = Math.max(0, this.py - shadowY);
      this.playerShadow.visible = true;
      this.playerShadow.position.set(this.px, shadowY + 0.025, 0);
      this.playerShadow.scale.setScalar(THREE.MathUtils.clamp(1 - h * 0.08, 0.35, 1.0));
      this.playerShadowMat.opacity = THREE.MathUtils.clamp(0.5 - h * 0.05, 0.1, 0.5);
    } else {
      this.playerShadow.visible = false;
    }
  }

  private updateCamera(dt: number): void {
    const def = LEVELS[this.levelIndex];
    const desiredZ = this.getCameraZ();
    const forwardOffset = this.getCameraForwardOffset(desiredZ);
    const minCamX = def.spawn.x + forwardOffset;
    const maxCamX = def.castle.x - 1.5;

    let desiredX: number;
    let lookY: number;
    let desiredY: number;

    if (this.phase === 'title') {
      // Exact same wide framing as gameplay so starting never zooms in or out
      desiredX = THREE.MathUtils.clamp(def.spawn.x + forwardOffset, minCamX, maxCamX);
      lookY = Math.max(CAMERA_LOOK_OFFSET_Y, def.spawn.y + CAMERA_LOOK_OFFSET_Y);
      desiredY = lookY + desiredZ * CAMERA_PITCH_RATIO;
    } else if (this.phase === 'level_complete') {
      // Castle celebration framed at the same consistent camera distance
      desiredX = def.castle.x;
      lookY = def.castle.groundY + 4.2;
      desiredY = lookY + desiredZ * CAMERA_PITCH_RATIO;
    } else if (this.deathAnimTimer > 0) {
      // Keep camera calmly positioned near the current action during short death animation
      desiredX = this.camPos.x;
      lookY = Math.max(CAMERA_LOOK_OFFSET_Y, this.lastSafePosition.y + CAMERA_LOOK_OFFSET_Y);
      desiredY = lookY + desiredZ * CAMERA_PITCH_RATIO;
    } else {
      const velLead = THREE.MathUtils.clamp(this.vx * 0.06, -0.6, 0.6);
      desiredX = THREE.MathUtils.clamp(this.px + forwardOffset + velLead, minCamX, maxCamX);
      lookY = Math.max(CAMERA_LOOK_OFFSET_Y, this.py + CAMERA_LOOK_OFFSET_Y);
      desiredY = lookY + desiredZ * CAMERA_PITCH_RATIO;
    }

    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, desiredX, 5.2, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, desiredY, 4.2, dt);
    this.camPos.z = desiredZ;

    this.camTarget.x = THREE.MathUtils.damp(this.camTarget.x, desiredX, 6.2, dt);
    this.camTarget.y = THREE.MathUtils.damp(this.camTarget.y, lookY, 4.8, dt);
    this.camTarget.z = 0;

    let shakeX = 0;
    let shakeY = 0;
    if (this.screenShake > 0.004) {
      shakeX = (Math.random() - 0.5) * this.screenShake;
      shakeY = (Math.random() - 0.5) * this.screenShake;
      this.screenShake = THREE.MathUtils.damp(this.screenShake, 0, 14, dt);
    } else {
      this.screenShake = 0;
    }

    this.camera.position.set(
      this.camPos.x + shakeX,
      this.camPos.y + shakeY,
      this.camPos.z,
    );
    this.camera.lookAt(this.camTarget);

    // Track tight shadow frustum cleanly around player
    this.keyLight.target.position.set(this.px, this.py, 0);
    this.keyLight.position.set(this.px + 12, this.py + 22, 18);
  }

  private setEventBanner(
    text: string,
    tone: 'sky' | 'emerald' | 'amber',
  ): void {
    this.eventBanner = { text, tone };
    this.eventBannerTimer = 2.2;
  }

  private emitSnapshot(force: boolean): void {
    if (!force && this.snapshotCooldown > 0) return;
    this.snapshotCooldown = force ? 0 : 0.14;
    const def = LEVELS[this.levelIndex];
    const totalCoinsEarned = this.records.reduce(
      (sum, r) => sum + r.bestCoins,
      0,
    );
    const chestBonusTokens = def.rewardChests.reduce(
      (sum, rc) => sum + rc.rewardTokens,
      0,
    );
    const tokensTotal = def.stableTokens.length + chestBonusTokens;
    const keysHeld = this.verificationKeys.filter((k) => k.collected).length;
    this.onSnapshot({
      phase: this.phase,
      levelIndex: this.levelIndex,
      levelName: def.theme.name,
      levelSubtitle: def.theme.subtitle,
      totalLevels: LEVELS.length,
      coinsCollected: this.coinsCollected,
      coinsTotal: this.baseCoinCount,
      tokensCollected: this.tokensCollected,
      tokensTotal,
      missionsCompleted: this.missionsCompleted,
      missionsTotal: def.missionPortals.length,
      keysHeld,
      gatesOpened: this.gatesOpened,
      gatesTotal: def.verificationGates.length,
      chestsOpened: this.chestsOpened,
      chestsTotal: def.rewardChests.length,
      score: this.score,
      combo: this.combo,
      lives: this.lives,
      maxLives: MAX_LIVES,
      enemiesDefeated: this.enemiesDefeated,
      secretsFound: this.secretsFound,
      elapsed: this.elapsed,
      checkpointsReached: this.checkpointsReached,
      checkpointsTotal: def.checkpoints.length,
      eventBanner: this.eventBanner,
      muted: soundEngine.isMuted(),
      webglError: this.webglError,
      records: this.records.map((r) => ({ ...r })),
      unlockedCount: this.getUnlockedCount(),
      totalCoinsEarned,
      lastLevelCoins: this.lastLevelCoins,
      lastLevelTotal: this.lastLevelTotal,
      lastLevelScore: this.lastLevelScore,
      lastLevelTime: this.lastLevelTime,
      lastIsNewBest: this.lastIsNewBest,
      lastUnlockedNext: this.lastUnlockedNext,
      isGrandFinale: Boolean(def.castle.grand || def.castle.hq),
      activePowerUps: (Object.keys(this.powerTimers) as PowerUpKind[])
        .filter((k) => (this.powerTimers[k] ?? 0) > 0)
        .map((k): ActivePowerUpHud => ({
          kind: k,
          label: POWER_UP_META[k].label,
          remaining: this.powerTimers[k] ?? 0,
          duration: POWER_UP_META[k].duration,
        })),
      hasShield: (this.powerTimers.shield ?? 0) > 0,
      audioSettings: soundEngine.getSettings(),
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastFrameMs) / 1000;
    this.lastFrameMs = now;
    const dt = THREE.MathUtils.clamp(rawDt, 0.001, 0.05);

    if (this.snapshotCooldown > 0) {
      this.snapshotCooldown = Math.max(0, this.snapshotCooldown - dt);
    }

    if (this.phase !== 'paused') {
      this.worldTime += dt;
      this.updateWorldMotion(dt);
      this.updateFX(dt);

      if (this.phase === 'playing') {
        this.updateGameplay(dt);
      } else {
        // Complete stillness (or joyful celebratory hops on Grand Victory!)
        const isVictory = this.phase === 'level_complete';
        const hopY = isVictory ? Math.max(0, Math.sin(this.victoryTimer * 6.5)) * 0.65 : 0;
        this.playerRig.root.position.set(this.px, this.py + hopY, 0);
        if (isVictory) {
          this.playerRig.celebrateTimer = 0.25;
        }
        animateEarnOSPlayer(this.playerRig, {
          vx: 0,
          vy: isVictory ? Math.cos(this.victoryTimer * 6.5) * 3.5 : 0,
          grounded: hopY < 0.08,
          justLanded: false,
          landImpact: 0,
          justJumped: false,
          isDoubleJumping: false,
          moveInputX: 0,
          time: this.worldTime,
          dt,
        });
      }

      this.updatePlayerShadow();
      this.updateCamera(dt);

      if (this.phase === 'playing' && this.snapshotCooldown <= 0) {
        this.emitSnapshot(false);
      }
    }

    if (!this.contextLost && !document.hidden) {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    soundEngine.stopMusic();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('blur', this.clearAllInputs);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
      this.renderer.domElement.removeEventListener(
        'webglcontextrestored',
        this.onContextRestored,
      );
    }

    this.clearLevel();
    this.envRT?.dispose();
    this.textures?.dispose();
    this.coinRes?.dispose();
    this.particleGeo?.dispose();
    this.dustGeo?.dispose();
    this.ringGeo?.dispose();
    this.shadowGeo?.dispose();
    this.heartPickupGeo?.dispose();
    this.heartPickupMat?.dispose();
    this.playerShadowMat?.dispose();
    this.coinShadowMat?.dispose();
    if (this.shieldAuraMesh) {
      this.shieldAuraMesh.geometry.dispose();
      (this.shieldAuraMesh.material as THREE.Material).dispose();
    }
    if (this.powerAuraRing) {
      this.powerAuraRing.geometry.dispose();
      (this.powerAuraRing.material as THREE.Material).dispose();
    }

    if (this.skyDome) {
      this.skyDome.geometry.dispose();
      (this.skyDome.material as THREE.Material).dispose();
    }

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
  }
}
