import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Building2,
  Check,
  Crown,
  Flag,
  Gamepad2,
  Gift,
  Heart,
  Hexagon,
  KeyRound,
  Lock,
  Magnet,
  Map,
  MessageSquare,
  Music,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sparkles,
  Trees,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { EarnOSGameEngine } from './game/engine';
import { LEVELS } from './game/levels';
import { GameSnapshot, PowerUpKind, WorldThemeId } from './game/types';

const COIN_IMG = '/assets/aistudio/A5dkFJ4s__1__2cd98e72.jpg';
const PLAYER_IMG = '/assets/aistudio/Screenshot_2026_1223_011114_207f9db1.png';

function formatTime(seconds: number): string {
  const s = Math.max(0, seconds);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${mins}:${rem.toFixed(1).padStart(4, '0')}`;
}

function renderWorldIcon(themeId: WorldThemeId, className: string) {
  switch (themeId) {
    case 'meadow':
      return <Trees className={className} />;
    case 'city':
      return <Building2 className={className} />;
    case 'verification':
      return <ShieldCheck className={className} />;
    case 'rewards':
      return <Gift className={className} />;
    case 'hq':
      return <Crown className={className} />;
  }
}

function renderPowerUpIcon(kind: PowerUpKind, className: string) {
  switch (kind) {
    case 'emerald':
      return <Zap className={className} />;
    case 'double_jump':
      return <Wind className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'magnet':
      return <Magnet className={className} />;
    case 'reward_boost':
      return <Sparkles className={className} />;
  }
}

const INITIAL_SNAPSHOT: GameSnapshot = {
  phase: 'title',
  levelIndex: 0,
  levelName: LEVELS[0].theme.name,
  levelSubtitle: LEVELS[0].theme.subtitle,
  totalLevels: LEVELS.length,
  coinsCollected: 0,
  coinsTotal: LEVELS[0].coins.length,
  tokensCollected: 0,
  tokensTotal:
    LEVELS[0].stableTokens.length +
    LEVELS[0].rewardChests.reduce((sum, rc) => sum + rc.rewardTokens, 0),
  missionsCompleted: 0,
  missionsTotal: LEVELS[0].missionPortals.length,
  keysHeld: 0,
  gatesOpened: 0,
  gatesTotal: LEVELS[0].verificationGates.length,
  chestsOpened: 0,
  chestsTotal: LEVELS[0].rewardChests.length,
  score: 0,
  combo: 0,
  lives: 3,
  maxLives: 3,
  enemiesDefeated: 0,
  secretsFound: 0,
  elapsed: 0,
  checkpointsReached: 0,
  checkpointsTotal: LEVELS[0].checkpoints.length,
  eventBanner: null,
  muted: false,
  webglError: null,
  records: LEVELS.map(() => ({
    bestCoins: 0,
    bestScore: 0,
    bestTime: null,
    completed: false,
  })),
  unlockedCount: 1,
  totalCoinsEarned: 0,
  lastLevelCoins: 0,
  lastLevelTotal: 0,
  lastLevelScore: 0,
  lastLevelTime: 0,
  lastIsNewBest: false,
  lastUnlockedNext: false,
  isGrandFinale: false,
  activePowerUps: [],
  hasShield: false,
  audioSettings: {
    muted: false,
    musicVolume: 0.36,
    sfxVolume: 0.85,
    voiceEnabled: true,
  },
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<EarnOSGameEngine | null>(null);
  const [snap, setSnap] = useState<GameSnapshot>(INITIAL_SNAPSHOT);
  const [showTouchPad, setShowTouchPad] = useState(true);
  const [showLevelSelect, setShowLevelSelect] = useState(false);
  const [showAudioMenu, setShowAudioMenu] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const [pressedBtns, setPressedBtns] = useState({ left: false, right: false, jump: false });
  const audioMenuRef = useRef<HTMLDivElement | null>(null);
  const leftPointersRef = useRef<Set<number>>(new Set());
  const rightPointersRef = useRef<Set<number>>(new Set());
  const jumpPointersRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new EarnOSGameEngine(container, (next) => {
      setSnap(next);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!showAudioMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (audioMenuRef.current && !audioMenuRef.current.contains(e.target as Node)) {
        setShowAudioMenu(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [showAudioMenu]);

  useEffect(() => {
    const clearTouchControls = () => {
      leftPointersRef.current.clear();
      rightPointersRef.current.clear();
      jumpPointersRef.current.clear();
      engineRef.current?.setVirtualDirection('left', false);
      engineRef.current?.setVirtualDirection('right', false);
      engineRef.current?.triggerJump(false);
      setPressedBtns({ left: false, right: false, jump: false });
    };
    window.addEventListener('blur', clearTouchControls);
    document.addEventListener('visibilitychange', clearTouchControls);
    return () => {
      window.removeEventListener('blur', clearTouchControls);
      document.removeEventListener('visibilitychange', clearTouchControls);
      clearTouchControls();
    };
  }, []);

  useEffect(() => {
    if (snap.phase !== 'playing') {
      leftPointersRef.current.clear();
      rightPointersRef.current.clear();
      jumpPointersRef.current.clear();
      setPressedBtns({ left: false, right: false, jump: false });
    }
  }, [snap.phase]);

  const runWithTransition = (action: () => void) => {
    setTransitioning(true);
    window.setTimeout(() => {
      action();
      window.setTimeout(() => {
        setTransitioning(false);
      }, 90);
    }, 180);
  };

  const isTitle = snap.phase === 'title';
  const isPlaying = snap.phase === 'playing';
  const isPaused = snap.phase === 'paused';
  const isComplete = snap.phase === 'level_complete';
  const isGameOver = snap.phase === 'game_over';

  const isUnlocked = (idx: number) => idx === 0 || Boolean(snap.records[idx - 1]?.completed);
  const currentUnlocked = isUnlocked(snap.levelIndex);
  const completedCount = snap.records.filter((r) => r.completed).length;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950 text-white select-none">
      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Smooth Crossfade Overlay on Level Transitions */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-40 bg-slate-950 transition-opacity duration-200 ${
          transitioning ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Graceful Fallback if WebGL unavailable */}
      {snap.webglError && (
        <div className="relative z-30 flex h-full w-full flex-col items-center justify-center gap-6 bg-slate-950 px-6 text-center">
          <div className="flex items-center gap-5">
            <img
              src={PLAYER_IMG}
              alt="EarnOS official player character"
              referrerPolicy="no-referrer"
              className="h-28 w-28 rounded-2xl border border-white/15 object-cover"
            />
            <img
              src={COIN_IMG}
              alt="EarnOS official coin"
              referrerPolicy="no-referrer"
              className="h-24 w-24 rounded-full border border-white/25 object-cover"
            />
          </div>
          <div className="max-w-md space-y-2">
            <h1
              className="text-2xl font-bold tracking-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              EarnOS 3D World
            </h1>
            <p className="text-sm text-slate-300">
              WebGL could not initialize on this device ({snap.webglError}).
            </p>
          </div>
        </div>
      )}

      {/* Top HUD */}
      {!snap.webglError && (
        <header className="pointer-events-none absolute top-0 right-0 left-0 z-10 flex items-start justify-between px-4 pt-3.5 sm:px-6 sm:pt-4">
          <div className="pointer-events-auto flex flex-col gap-2">
            <div className="flex items-center gap-2.5">
              <img
                src={COIN_IMG}
                alt="EarnOS"
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-full border border-white/40 object-cover shadow-sm"
              />
              <span
                className="text-lg font-extrabold tracking-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] whitespace-nowrap shrink-0"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                EarnOS
              </span>
              <span className="text-white/60 drop-shadow" aria-hidden="true">
                ·
              </span>
              <span className="text-sm font-semibold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] whitespace-nowrap">
                Level {snap.levelIndex + 1}: {snap.levelName}
              </span>
            </div>

            {!isTitle && (
              <div
                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-white/15 bg-slate-950/78 px-3.5 py-2 text-xs text-white"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                <div className="flex items-center gap-1.5">
                  <img
                    src={COIN_IMG}
                    alt="EarnOS coins"
                    referrerPolicy="no-referrer"
                    className="h-4 w-4 rounded-full border border-white/30 object-cover"
                  />
                  <span
                    className="font-bold"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {snap.coinsCollected}/{snap.coinsTotal}
                  </span>
                </div>

                <span className="text-white/25" aria-hidden="true">
                  ·
                </span>

                <div className="flex items-center gap-1.5">
                  <span className="text-slate-300">Score</span>
                  <span
                    className="font-bold"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {snap.score.toLocaleString()}
                  </span>
                  {snap.combo > 1 && (
                    <span className="font-bold text-amber-300">
                      ×{snap.combo}
                    </span>
                  )}
                </div>

                <span className="text-white/25" aria-hidden="true">
                  ·
                </span>

                <span
                  className="font-medium text-slate-200"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {formatTime(snap.elapsed)}
                </span>

                <span className="text-white/25" aria-hidden="true">
                  ·
                </span>

                <div
                  className="flex items-center gap-1"
                  aria-label={`Lives: ${snap.lives} of ${snap.maxLives}`}
                >
                  {Array.from({ length: snap.maxLives }).map(
                    (_, i) => (
                      <Heart
                        key={i}
                        className={`h-3.5 w-3.5 ${
                          i < snap.lives
                            ? 'fill-sky-400 text-sky-300'
                            : 'text-white/25'
                        }`}
                      />
                    ),
                  )}
                </div>

                {snap.tokensTotal > 0 && (
                  <>
                    <span className="text-white/25" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className="flex items-center gap-1 font-bold text-emerald-300"
                      style={{ fontFamily: 'var(--font-mono)' }}
                      title="Reward Tokens"
                    >
                      <Hexagon className="h-3 w-3 fill-emerald-500/40 text-emerald-300" />
                      {snap.tokensCollected}/{snap.tokensTotal}
                    </span>
                  </>
                )}

                {snap.missionsTotal > 0 && (
                  <>
                    <span className="text-white/25" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={`flex items-center gap-1 font-medium ${
                        snap.missionsCompleted === snap.missionsTotal
                          ? 'text-emerald-300'
                          : 'text-sky-200'
                      }`}
                      style={{ fontFamily: 'var(--font-mono)' }}
                      title="Brand Missions"
                    >
                      <Sparkles className="h-3 w-3" />
                      {snap.missionsCompleted}/{snap.missionsTotal}
                    </span>
                  </>
                )}

                {snap.gatesTotal > 0 && (
                  <>
                    <span className="text-white/25" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={`flex items-center gap-1 font-medium ${
                        snap.keysHeld > snap.gatesOpened ? 'text-sky-300' : 'text-slate-300'
                      }`}
                      style={{ fontFamily: 'var(--font-mono)' }}
                      title="Verification Keys"
                    >
                      <KeyRound className="h-3 w-3" />
                      {snap.keysHeld}
                    </span>
                    <span
                      className={`flex items-center gap-1 font-medium ${
                        snap.gatesOpened === snap.gatesTotal
                          ? 'text-emerald-300'
                          : 'text-slate-300'
                      }`}
                      style={{ fontFamily: 'var(--font-mono)' }}
                      title="zkTLS Gates"
                    >
                      <ShieldCheck className="h-3 w-3" />
                      {snap.gatesOpened}/{snap.gatesTotal}
                    </span>
                  </>
                )}

                {snap.chestsTotal > 0 && (
                  <>
                    <span className="text-white/25" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={`flex items-center gap-1 font-medium ${
                        snap.chestsOpened > 0 ? 'text-amber-300' : 'text-slate-300'
                      }`}
                      style={{ fontFamily: 'var(--font-mono)' }}
                      title="Reward Chests"
                    >
                      <Gift className="h-3 w-3" />
                      {snap.chestsOpened}/{snap.chestsTotal}
                    </span>
                  </>
                )}

                {snap.checkpointsTotal > 0 && (
                  <>
                    <span className="text-white/25" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={`flex items-center gap-1 font-medium ${
                        snap.checkpointsReached > 0 ? 'text-sky-300' : 'text-slate-400'
                      }`}
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      <Flag className="h-3 w-3" />
                      {snap.checkpointsReached}/{snap.checkpointsTotal}
                    </span>
                  </>
                )}
              </div>
            )}

            {/* Active EarnOS Power-Up Timers */}
            {!isTitle && snap.activePowerUps.length > 0 && (
              <div
                className="flex flex-wrap items-center gap-2"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {snap.activePowerUps.map((pu) => {
                  const pct = Math.max(0, Math.min(100, (pu.remaining / pu.duration) * 100));
                  const isGold = pu.kind === 'magnet' || pu.kind === 'reward_boost';
                  const isCyan = pu.kind === 'double_jump';
                  return (
                    <div
                      key={pu.kind}
                      className={`flex min-w-[118px] flex-col gap-1 rounded-xl border bg-slate-950/88 px-2.5 py-1.5 text-[11px] font-bold shadow-md ${
                        isGold
                          ? 'border-amber-400/55 text-amber-200'
                          : isCyan
                            ? 'border-cyan-400/55 text-cyan-200'
                            : 'border-emerald-400/55 text-emerald-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1 whitespace-nowrap">
                          {renderPowerUpIcon(pu.kind, 'h-3 w-3 shrink-0')}
                          {pu.label}
                        </span>
                        <span
                          className="text-[10px] text-white/90"
                          style={{ fontFamily: 'var(--font-mono)' }}
                        >
                          {pu.remaining.toFixed(1)}s
                        </span>
                      </div>
                      <div className="h-1 w-full overflow-hidden rounded-full bg-white/12">
                        <div
                          className={`h-full transition-[width] duration-75 ${
                            isGold
                              ? 'bg-amber-400'
                              : isCyan
                                ? 'bg-cyan-400'
                                : 'bg-emerald-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Utility Buttons */}
          <div className="pointer-events-auto flex items-center gap-2">
            {isPlaying && (
              <button
                type="button"
                onClick={() => setShowTouchPad((v) => !v)}
                aria-label={showTouchPad ? 'Hide touch controls' : 'Show touch controls'}
                className={`flex h-10 w-10 items-center justify-center rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                  showTouchPad
                    ? 'border-sky-400/50 bg-slate-950/78 text-sky-300'
                    : 'border-white/15 bg-slate-950/72 text-slate-200 hover:bg-slate-900'
                }`}
              >
                <Gamepad2 className="h-4 w-4" />
              </button>
            )}

            <div ref={audioMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setShowAudioMenu((v) => !v)}
                aria-label="Audio settings"
                aria-expanded={showAudioMenu}
                className={`flex h-10 w-10 items-center justify-center rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  showAudioMenu
                    ? 'border-emerald-400/60 bg-slate-900 text-emerald-300'
                    : 'border-white/15 bg-slate-950/72 text-white hover:bg-slate-900'
                }`}
              >
                {snap.muted ? (
                  <VolumeX className="h-4 w-4 text-slate-300" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>

              {showAudioMenu && (
                <div className="absolute top-12 right-0 z-30 flex w-64 flex-col gap-3.5 rounded-2xl border border-white/18 bg-slate-950/96 p-4 text-xs text-white shadow-2xl">
                  <div className="flex items-center justify-between">
                    <span
                      className="text-xs font-extrabold uppercase tracking-wider text-emerald-300"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Audio & Voice
                    </span>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.toggleMute()}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                        snap.audioSettings.muted
                          ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                          : 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                      }`}
                    >
                      {snap.audioSettings.muted ? 'Muted' : 'Sound On'}
                    </button>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-slate-200">
                      <span className="flex items-center gap-1.5 font-semibold">
                        <Music className="h-3.5 w-3.5 text-emerald-400" />
                        Music Volume
                      </span>
                      <span style={{ fontFamily: 'var(--font-mono)' }}>
                        {Math.round(snap.audioSettings.musicVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(snap.audioSettings.musicVolume * 100)}
                      onChange={(e) =>
                        engineRef.current?.setMusicVolume(Number(e.target.value) / 100)
                      }
                      className="h-1.5 w-full cursor-pointer accent-emerald-400"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-slate-200">
                      <span className="flex items-center gap-1.5 font-semibold">
                        <Volume2 className="h-3.5 w-3.5 text-amber-400" />
                        SFX Volume
                      </span>
                      <span style={{ fontFamily: 'var(--font-mono)' }}>
                        {Math.round(snap.audioSettings.sfxVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(snap.audioSettings.sfxVolume * 100)}
                      onChange={(e) =>
                        engineRef.current?.setSfxVolume(Number(e.target.value) / 100)
                      }
                      className="h-1.5 w-full cursor-pointer accent-amber-400"
                    />
                  </label>

                  <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                      <MessageSquare className="h-3.5 w-3.5 text-cyan-400" />
                      Character Voice
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        engineRef.current?.setVoiceEnabled(!snap.audioSettings.voiceEnabled)
                      }
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                        snap.audioSettings.voiceEnabled
                          ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                          : 'border-white/15 bg-white/5 text-slate-400'
                      }`}
                    >
                      {snap.audioSettings.voiceEnabled ? 'On' : 'Off'}
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={!snap.audioSettings.voiceEnabled || snap.audioSettings.muted}
                    onClick={() => engineRef.current?.testVoice()}
                    className="h-9 rounded-xl border border-emerald-400/40 bg-emerald-500/18 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Test Voice (&ldquo;EarnOS!&rdquo;)
                  </button>
                </div>
              )}
            </div>

            {(isPlaying || isPaused) && (
              <button
                type="button"
                onClick={() => runWithTransition(() => engineRef.current?.restartLevel())}
                aria-label="Restart level"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-slate-950/72 text-white transition hover:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}

            {(isPlaying || isPaused) && (
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                aria-label={isPaused ? 'Resume game' : 'Pause game'}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-slate-950/72 text-white transition hover:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                {isPaused ? (
                  <Play className="h-4 w-4" />
                ) : (
                  <Pause className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
        </header>
      )}

      {/* Brief EarnOS Event Banner */}
      {isPlaying && snap.eventBanner && (
        <div className="pointer-events-none fixed top-20 left-1/2 z-20 -translate-x-1/2">
          <div
            className={`flex items-center gap-2 rounded-xl border bg-slate-950/90 px-4 py-2 text-xs font-bold shadow-lg ${
              snap.eventBanner.tone === 'emerald'
                ? 'border-emerald-400/55 text-emerald-200'
                : snap.eventBanner.tone === 'amber'
                  ? 'border-amber-400/55 text-amber-200'
                  : 'border-sky-400/55 text-sky-200'
            }`}
          >
            {snap.eventBanner.tone === 'emerald' ? (
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            ) : snap.eventBanner.tone === 'amber' ? (
              <Gift className="h-3.5 w-3.5 text-amber-400" />
            ) : (
              <Flag className="h-3.5 w-3.5 text-sky-400" />
            )}
            {snap.eventBanner.text}
          </div>
        </div>
      )}

      {/* Title Screen Lower Band (Unobstructed live 3D world behind!) */}
      {!snap.webglError && isTitle && !showLevelSelect && (
        <div className="pointer-events-none absolute right-0 bottom-5 left-0 z-10 flex flex-col items-center px-4 sm:bottom-7">
          <div className="pointer-events-auto flex w-full max-w-3xl flex-col items-center gap-4 rounded-2xl border border-white/18 bg-slate-950/84 px-5 py-4 sm:flex-row sm:justify-between sm:px-6">
            <div className="flex flex-col items-center gap-1 text-center sm:items-start sm:text-left">
              <h1
                className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                EarnOS 3D World
              </h1>
              <p className="text-xs text-slate-300 sm:text-sm">
                Level {snap.levelIndex + 1} · {snap.levelName} — {completedCount}/
                {LEVELS.length} cleared · {snap.totalCoinsEarned} coins
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowLevelSelect(true)}
                className="inline-flex h-11 whitespace-nowrap shrink-0 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 text-sm font-semibold text-white transition hover:bg-white/18 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <Map className="h-4 w-4" />
                Levels
              </button>

              <button
                type="button"
                disabled={!currentUnlocked}
                onClick={() =>
                  runWithTransition(() => engineRef.current?.startGame(snap.levelIndex))
                }
                className="inline-flex h-11 whitespace-nowrap shrink-0 items-center gap-2 rounded-xl bg-emerald-500 px-7 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
              >
                <Play className="h-4 w-4 fill-current" />
                Play
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Level Selection Screen (5 Unique Playable Worlds + Unlock Progression) */}
      {!snap.webglError && showLevelSelect && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/68 px-4 py-6">
          <div className="flex max-h-full w-full max-w-4xl flex-col gap-5 overflow-y-auto rounded-2xl border border-white/18 bg-slate-950/94 p-5 sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h2
                  className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Select Level
                </h2>
                <p className="text-xs text-slate-300 sm:text-sm">
                  {completedCount}/{LEVELS.length} worlds completed ·{' '}
                  {snap.totalCoinsEarned} EarnOS coins earned
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLevelSelect(false)}
                aria-label="Close level select"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/6 text-slate-200 transition hover:bg-white/14 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {LEVELS.map((lvl, idx) => {
                const unlocked = isUnlocked(idx);
                const rec = snap.records[idx];
                const isSelected = idx === snap.levelIndex;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => {
                      if (!unlocked) return;
                      setShowLevelSelect(false);
                      runWithTransition(() => engineRef.current?.selectLevel(idx, true));
                    }}
                    disabled={!unlocked}
                    className={`group flex flex-col justify-between gap-3 rounded-2xl border p-4 text-left transition ${
                      unlocked
                        ? isSelected
                          ? 'border-white/55 bg-slate-900/95 hover:bg-slate-800/95'
                          : 'border-white/15 bg-slate-900/75 hover:border-white/35 hover:bg-slate-800/85'
                        : 'cursor-not-allowed border-white/8 bg-slate-950/75 opacity-60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-950 shadow-sm"
                        style={{
                          backgroundColor: unlocked ? lvl.theme.accentHex : '#334155',
                        }}
                      >
                        {unlocked ? (
                          renderWorldIcon(lvl.theme.themeId, 'h-5 w-5 text-white')
                        ) : (
                          <Lock className="h-4 w-4 text-slate-300" />
                        )}
                      </div>

                      {rec?.completed ? (
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      ) : unlocked ? (
                        <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                          Open
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-slate-500">
                          Locked
                        </span>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Level {lvl.id}
                      </div>
                      <div
                        className="text-sm font-extrabold leading-snug text-white"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        {lvl.theme.name}
                      </div>
                      <div className="text-[11px] leading-snug text-slate-400">
                        {unlocked ? lvl.theme.subtitle : `Clear Level ${idx} to unlock`}
                      </div>
                    </div>

                    <div
                      className="flex items-center justify-between border-t border-white/10 pt-2.5 text-[11px]"
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      <div className="flex items-center gap-1 font-bold text-amber-300">
                        <img
                          src={COIN_IMG}
                          alt="coins"
                          referrerPolicy="no-referrer"
                          className="h-3.5 w-3.5 rounded-full object-cover"
                        />
                        <span style={{ fontFamily: 'var(--font-mono)' }}>
                          {rec?.bestCoins ?? 0}/{lvl.coins.length}
                        </span>
                      </div>
                      <span
                        className="font-medium text-slate-300"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        {rec?.bestTime != null ? formatTime(rec.bestTime) : '--:--'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Always-Accessible Multi-Touch Mobile Controls (~30% larger, rounded dark + neon green!) */}
      {!snap.webglError && isPlaying && showTouchPad && (
        <div className="pointer-events-none fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 z-10 flex items-end justify-between sm:right-6 sm:bottom-6 sm:left-6">
          <div className="pointer-events-auto flex items-center gap-4">
            <button
              type="button"
              aria-label="Move Left"
              onContextMenu={(e) => e.preventDefault()}
              style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore synthetic pointer errors
                }
                leftPointersRef.current.add(e.pointerId);
                engineRef.current?.setVirtualDirection('left', true);
                setPressedBtns((p) => (p.left ? p : { ...p, left: true }));
              }}
              onPointerUp={(e) => {
                leftPointersRef.current.delete(e.pointerId);
                if (leftPointersRef.current.size === 0) {
                  engineRef.current?.setVirtualDirection('left', false);
                  setPressedBtns((p) => (!p.left ? p : { ...p, left: false }));
                }
              }}
              onPointerCancel={(e) => {
                leftPointersRef.current.delete(e.pointerId);
                if (leftPointersRef.current.size === 0) {
                  engineRef.current?.setVirtualDirection('left', false);
                  setPressedBtns((p) => (!p.left ? p : { ...p, left: false }));
                }
              }}
              className={`flex h-[74px] w-[74px] select-none touch-none items-center justify-center rounded-2xl border-2 transition-transform sm:h-[82px] sm:w-[82px] ${
                pressedBtns.left
                  ? 'scale-95 border-emerald-300 bg-emerald-500 text-slate-950 shadow-[0_0_22px_rgba(52,211,153,0.6)]'
                  : 'border-emerald-400/80 bg-slate-950/88 text-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.28)]'
              }`}
            >
              <ArrowLeft className="h-8 w-8 stroke-[2.5] sm:h-9 sm:w-9" />
            </button>
            <button
              type="button"
              aria-label="Move Right"
              onContextMenu={(e) => e.preventDefault()}
              style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore synthetic pointer errors
                }
                rightPointersRef.current.add(e.pointerId);
                engineRef.current?.setVirtualDirection('right', true);
                setPressedBtns((p) => (p.right ? p : { ...p, right: true }));
              }}
              onPointerUp={(e) => {
                rightPointersRef.current.delete(e.pointerId);
                if (rightPointersRef.current.size === 0) {
                  engineRef.current?.setVirtualDirection('right', false);
                  setPressedBtns((p) => (!p.right ? p : { ...p, right: false }));
                }
              }}
              onPointerCancel={(e) => {
                rightPointersRef.current.delete(e.pointerId);
                if (rightPointersRef.current.size === 0) {
                  engineRef.current?.setVirtualDirection('right', false);
                  setPressedBtns((p) => (!p.right ? p : { ...p, right: false }));
                }
              }}
              className={`flex h-[74px] w-[74px] select-none touch-none items-center justify-center rounded-2xl border-2 transition-transform sm:h-[82px] sm:w-[82px] ${
                pressedBtns.right
                  ? 'scale-95 border-emerald-300 bg-emerald-500 text-slate-950 shadow-[0_0_22px_rgba(52,211,153,0.6)]'
                  : 'border-emerald-400/80 bg-slate-950/88 text-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.28)]'
              }`}
            >
              <ArrowRight className="h-8 w-8 stroke-[2.5] sm:h-9 sm:w-9" />
            </button>
          </div>

          <div className="hidden items-center gap-2.5 rounded-xl border border-white/12 bg-slate-950/65 px-3.5 py-2 text-xs text-slate-200 md:flex">
            <span>A / D or Arrows Move</span>
            <span className="text-white/30" aria-hidden="true">
              ·
            </span>
            <span>Space / Up Jump ×2</span>
          </div>

          <button
            type="button"
            aria-label="Jump"
            onContextMenu={(e) => e.preventDefault()}
            style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore synthetic pointer errors
              }
              jumpPointersRef.current.add(e.pointerId);
              engineRef.current?.triggerJump(true);
              setPressedBtns((p) => (p.jump ? p : { ...p, jump: true }));
            }}
            onPointerUp={(e) => {
              jumpPointersRef.current.delete(e.pointerId);
              if (jumpPointersRef.current.size === 0) {
                engineRef.current?.triggerJump(false);
                setPressedBtns((p) => (!p.jump ? p : { ...p, jump: false }));
              }
            }}
            onPointerCancel={(e) => {
              jumpPointersRef.current.delete(e.pointerId);
              if (jumpPointersRef.current.size === 0) {
                engineRef.current?.triggerJump(false);
                setPressedBtns((p) => (!p.jump ? p : { ...p, jump: false }));
              }
            }}
            className={`pointer-events-auto flex h-[84px] w-[106px] select-none touch-none flex-col items-center justify-center rounded-2xl border-2 text-sm font-extrabold tracking-wide transition-transform sm:h-[92px] sm:w-[116px] sm:text-base ${
              pressedBtns.jump
                ? 'scale-95 border-emerald-200 bg-emerald-400 text-slate-950 shadow-[0_0_26px_rgba(52,211,153,0.72)]'
                : 'border-emerald-400 bg-slate-950/90 text-emerald-300 shadow-[0_0_18px_rgba(16,185,129,0.38)]'
            }`}
          >
            <ArrowUp className="h-8 w-8 stroke-[2.75]" />
            Jump
          </button>
        </div>
      )}

      {/* Pause Modal */}
      {isPaused && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/48 px-4">
          <div className="flex w-full max-w-sm flex-col gap-5 rounded-2xl border border-white/16 bg-slate-950/94 p-6 text-center">
            <div className="space-y-1">
              <h2
                className="text-2xl font-bold tracking-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Paused
              </h2>
              <p className="text-sm text-slate-300">
                Level {snap.levelIndex + 1} · {snap.levelName}
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="h-11 rounded-xl bg-[#0c8df5] text-sm font-bold text-white transition hover:bg-[#1999ff]"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => runWithTransition(() => engineRef.current?.restartLevel())}
                className="h-10 rounded-xl border border-white/15 bg-white/6 text-sm font-semibold text-white transition hover:bg-white/12"
              >
                Restart Level
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.returnToTitle();
                  setShowLevelSelect(true);
                }}
                className="h-10 rounded-xl border border-white/15 bg-white/6 text-sm font-semibold text-white transition hover:bg-white/12"
              >
                Level Select
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="h-10 rounded-xl text-sm font-medium text-slate-300 transition hover:text-white"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* World Complete / Grand Finale Victory Modal */}
      {isComplete && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/38 px-4">
          <div className="flex w-full max-w-md flex-col gap-5 rounded-2xl border border-white/18 bg-slate-950/90 p-7 text-center">
            <div className="flex flex-col items-center gap-2">
              <div className="relative">
                <img
                  src={COIN_IMG}
                  alt="EarnOS emblem"
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 rounded-full border-2 border-amber-300/70 object-cover"
                />
                {snap.isGrandFinale && (
                  <Crown className="absolute -top-3 left-1/2 h-6 w-6 -translate-x-1/2 fill-amber-400 text-amber-200" />
                )}
              </div>
              <h2
                className="text-2xl font-extrabold tracking-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {snap.isGrandFinale ? 'Grand Victory!' : 'World Cleared'}
              </h2>
              <p className="text-sm text-slate-300">
                Level {snap.levelIndex + 1}: {snap.levelName}
                {snap.lastIsNewBest ? ' · New Best!' : ''}
              </p>
              {snap.lastUnlockedNext && (
                <p className="text-xs font-bold text-emerald-400">
                  Level {snap.levelIndex + 2} Unlocked!
                </p>
              )}
              {snap.isGrandFinale && (
                <p className="text-xs font-semibold text-amber-300">
                  EarnOS Headquarters Activated!
                </p>
              )}
            </div>

            <div
              className="grid grid-cols-3 gap-3 border-y border-white/10 py-4"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              <div>
                <div className="text-xs text-slate-400">Coins</div>
                <div
                  className="mt-1 text-lg font-bold text-white"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {snap.lastLevelCoins}/{snap.lastLevelTotal}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Score</div>
                <div
                  className="mt-1 text-lg font-bold text-white"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {snap.lastLevelScore.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Time</div>
                <div
                  className="mt-1 text-lg font-bold text-white"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {formatTime(snap.lastLevelTime)}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => runWithTransition(() => engineRef.current?.restartLevel())}
                className="h-11 rounded-xl border border-white/15 bg-white/6 px-5 text-sm font-semibold text-white transition hover:bg-white/12"
              >
                Replay
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.returnToTitle();
                  setShowLevelSelect(true);
                }}
                className="h-11 rounded-xl border border-white/15 bg-white/6 px-5 text-sm font-semibold text-white transition hover:bg-white/12"
              >
                Levels
              </button>
              <button
                type="button"
                onClick={() => runWithTransition(() => engineRef.current?.nextLevel())}
                className="h-11 rounded-xl bg-[#0c8df5] px-7 text-sm font-bold text-white transition hover:bg-[#1999ff]"
              >
                {snap.levelIndex + 1 < snap.totalLevels
                  ? `Next Level`
                  : 'Play Again'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {isGameOver && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/60 px-4">
          <div className="flex w-full max-w-sm flex-col gap-5 rounded-2xl border border-white/18 bg-slate-950/94 p-7 text-center">
            <div className="space-y-1">
              <h2
                className="text-2xl font-extrabold tracking-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Game Over
              </h2>
              <p className="text-xs text-slate-300">
                Level {snap.levelIndex + 1} · {snap.levelName}
              </p>
            </div>

            <div
              className="grid grid-cols-2 gap-3 border-y border-white/10 py-4"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              <div>
                <div className="text-xs text-slate-400">Final Score</div>
                <div
                  className="mt-1 text-lg font-bold text-white"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {snap.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">EarnOS Coins</div>
                <div
                  className="mt-1 text-lg font-bold text-emerald-300"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {snap.coinsCollected}/{snap.coinsTotal}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => runWithTransition(() => engineRef.current?.retryFromCheckpoint())}
                className="h-11 rounded-xl bg-emerald-500 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
              >
                Retry Level
              </button>
              <button
                type="button"
                onClick={() => runWithTransition(() => engineRef.current?.restartLevel())}
                className="h-10 rounded-xl border border-white/15 bg-white/8 text-sm font-semibold text-white transition hover:bg-white/14"
              >
                Restart Level
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.returnToTitle();
                  setShowLevelSelect(true);
                }}
                className="h-10 rounded-xl text-sm font-medium text-slate-300 transition hover:text-white"
              >
                Level Select
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
