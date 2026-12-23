export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'level_complete'
  | 'game_over';

export type WorldThemeId = 'meadow' | 'city' | 'verification' | 'rewards' | 'hq';

export interface LevelTheme {
  id: number;
  themeId: WorldThemeId;
  name: string;
  subtitle: string;
  accentHex: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  sunColor: string;
  sunX: number; // 0..1 normalized texture X
  sunY: number; // 0..1 normalized texture Y
  fogColor: string;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  fillColor: number;
  fillIntensity: number;
  rimColor: number;
  rimIntensity: number;
  grassTopColor: number;
  earthColor: number;
  brickTint: number;
  bridgeWoodColor: number;
  hillNearColor: number;
  hillFarColor: number;
  mountainColor: number;
  snowCapColor: number;
  treeLeafColor: number;
  treeTrunkColor: number;
  cloudColor: number;
  castleStoneColor: number;
  castleRoofColor: number;
  enemyCapColor: number;
  enemyBodyColor: number;
  ambientParticleColor: number;
  floorKind?: 'none' | 'lava' | 'clouds' | 'water';
}

export interface PlatformDef {
  id: string;
  x: number;
  topY: number; // Exact top walking surface Y! Zero visual/physics mismatch.
  width: number;
  height: number;
  depth: number;
  style:
    | 'grass'
    | 'brick'
    | 'bridge'
    | 'stone'
    | 'snow'
    | 'ice'
    | 'lava_rock'
    | 'sky_island'
    | 'gold'
    | 'royal_bridge'
    | 'moving';
  slippery?: boolean;
  waterfall?: boolean;
  treasureArch?: boolean;
  move?: {
    axis: 'x' | 'y';
    range: number;
    speed: number;
    phase?: number;
  };
}

export type PowerUpKind =
  | 'emerald'
  | 'double_jump'
  | 'shield'
  | 'magnet'
  | 'reward_boost';

export interface ActivePowerUpHud {
  kind: PowerUpKind;
  label: string;
  remaining: number;
  duration: number;
}

export interface AudioSettings {
  muted: boolean;
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  voiceEnabled: boolean;
}

export interface MysteryBoxDef {
  id: string;
  x: number;
  y: number; // Center Y of the 1.2×1.2×1.2 cube
  reward: 'coins' | 'heart' | 'big_coins' | PowerUpKind;
  hidden?: boolean;
}

export interface MissionPortalDef {
  id: string;
  x: number;
  groundY: number;
  label: string;
  colorHex: number;
  rewardCoins: number;
}

export interface VerificationKeyDef {
  id: string;
  gateId: string;
  x: number;
  y: number;
}

export interface VerificationGateDef {
  id: string;
  keyId: string;
  x: number;
  groundY: number;
  height: number;
}

export interface RewardChestDef {
  id: string;
  x: number;
  groundY: number;
  rewardCoins: number;
  rewardTokens: number;
}

export interface StableTokenDef {
  id: string;
  x: number;
  y: number;
}

export interface EnemyDef {
  id: string;
  x: number;
  groundY: number;
  minX: number;
  maxX: number;
  speed: number;
  kind: 'shroom' | 'beetle';
}

export interface HazardDef {
  id: string;
  kind: 'icicle_spike' | 'fireball' | 'firebar';
  x: number;
  y: number;
  width?: number;
  range?: number;
  radius?: number;
  speed?: number;
  phase?: number;
}

export interface CoinDef {
  id: string;
  x: number;
  y: number;
}

export interface CheckpointDef {
  x: number;
  groundY: number;
}

export interface CastleDef {
  x: number;
  groundY: number;
  grand?: boolean;
  hq?: boolean; // Massive futuristic EarnOS Headquarters!
}

export interface LevelDef {
  id: number;
  theme: LevelTheme;
  spawn: { x: number; y: number };
  checkpoints: CheckpointDef[];
  castle: CastleDef;
  fallLimitY: number;
  platforms: PlatformDef[];
  mysteryBoxes: MysteryBoxDef[];
  missionPortals: MissionPortalDef[];
  verificationKeys: VerificationKeyDef[];
  verificationGates: VerificationGateDef[];
  rewardChests: RewardChestDef[];
  stableTokens: StableTokenDef[];
  enemies: EnemyDef[];
  hazards: HazardDef[];
  coins: CoinDef[];
  decorSeed: number;
}

export interface BestRecord {
  bestCoins: number;
  bestScore: number;
  bestTime: number | null;
  completed: boolean;
}

export interface GameSnapshot {
  phase: GamePhase;
  levelIndex: number;
  levelName: string;
  levelSubtitle: string;
  totalLevels: number;
  coinsCollected: number;
  coinsTotal: number;
  tokensCollected: number;
  tokensTotal: number;
  missionsCompleted: number;
  missionsTotal: number;
  keysHeld: number;
  gatesOpened: number;
  gatesTotal: number;
  chestsOpened: number;
  chestsTotal: number;
  score: number;
  combo: number;
  lives: number;
  maxLives: number;
  enemiesDefeated: number;
  secretsFound: number;
  elapsed: number;
  checkpointsReached: number;
  checkpointsTotal: number;
  eventBanner: { text: string; tone: 'sky' | 'emerald' | 'amber' } | null;
  activePowerUps: ActivePowerUpHud[];
  hasShield: boolean;
  muted: boolean;
  audioSettings: AudioSettings;
  webglError: string | null;
  records: BestRecord[];
  unlockedCount: number;
  totalCoinsEarned: number;
  lastLevelCoins: number;
  lastLevelTotal: number;
  lastLevelScore: number;
  lastLevelTime: number;
  lastIsNewBest: boolean;
  lastUnlockedNext: boolean;
  isGrandFinale: boolean;
}
