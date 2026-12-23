import { AudioSettings, PowerUpKind } from './types';

export type VoiceLineKey =
  | 'earnos'
  | 'amazing'
  | 'lets_go'
  | 'checkpoint'
  | 'victory';

const STORAGE_KEY = 'earnos_audio_settings_v1';

const DEFAULT_SETTINGS: AudioSettings = {
  muted: false,
  musicVolume: 0.36,
  sfxVolume: 0.85,
  voiceEnabled: true,
};

const VOICE_TEXT: Record<VoiceLineKey, { speak: string; rate: number; pitch: number }> = {
  earnos: { speak: 'Earn O S!', rate: 1.06, pitch: 1.18 },
  amazing: { speak: 'Amazing!', rate: 1.04, pitch: 1.2 },
  lets_go: { speak: "Let's go!", rate: 1.08, pitch: 1.18 },
  checkpoint: { speak: 'Checkpoint!', rate: 1.05, pitch: 1.12 },
  victory: { speak: 'Earn O S Victory!', rate: 1.02, pitch: 1.22 },
};

function loadAudioSettings(): AudioSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    return {
      muted: Boolean(parsed.muted),
      musicVolume:
        typeof parsed.musicVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.musicVolume))
          : DEFAULT_SETTINGS.musicVolume,
      sfxVolume:
        typeof parsed.sfxVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.sfxVolume))
          : DEFAULT_SETTINGS.sfxVolume,
      voiceEnabled:
        typeof parsed.voiceEnabled === 'boolean'
          ? parsed.voiceEnabled
          : DEFAULT_SETTINGS.voiceEnabled,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveAudioSettings(settings: AudioSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private settings: AudioSettings =
    typeof window !== 'undefined' ? loadAudioSettings() : { ...DEFAULT_SETTINGS };

  // Procedural background music scheduler
  private musicTimer: number | null = null;
  private musicActive = false;
  private musicStep = 0;
  private musicDuckedUntil = 0;

  // Preloaded & cached character voice system (strict anti-overlap!)
  private selectedVoice: SpeechSynthesisVoice | null = null;
  private cachedUtterances: Partial<Record<VoiceLineKey, SpeechSynthesisUtterance>> = {};
  private lastVoiceAt = 0;
  private lastVoiceKey: VoiceLineKey | null = null;
  private voicesBound = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.bindVoices();
    }
  }

  private bindVoices(): void {
    if (this.voicesBound || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    this.voicesBound = true;
    const refresh = () => {
      try {
        const list = window.speechSynthesis.getVoices();
        if (!list.length) return;
        const preferred =
          list.find((v) => /google us english/i.test(v.name)) ||
          list.find((v) => /samantha|ava|allison|aaron|karen|aria|jenny|natural|neural/i.test(v.name) && /^en/i.test(v.lang)) ||
          list.find((v) => /^en-US/i.test(v.lang)) ||
          list.find((v) => /^en/i.test(v.lang)) ||
          list[0];
        this.selectedVoice = preferred ?? null;
        this.preloadVoiceCache();
      } catch {
        // Ignore synthesis access issues
      }
    };
    refresh();
    try {
      window.speechSynthesis.addEventListener('voiceschanged', refresh);
    } catch {
      window.speechSynthesis.onvoiceschanged = refresh;
    }
  }

  private preloadVoiceCache(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    (Object.keys(VOICE_TEXT) as VoiceLineKey[]).forEach((key) => {
      const cfg = VOICE_TEXT[key];
      const u = new SpeechSynthesisUtterance(cfg.speak);
      u.lang = 'en-US';
      u.rate = cfg.rate;
      u.pitch = cfg.pitch;
      u.volume = this.settings.sfxVolume;
      if (this.selectedVoice) u.voice = this.selectedVoice;
      this.cachedUtterances[key] = u;
    });
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public isMuted(): boolean {
    return this.settings.muted;
  }

  public setMuted(mute: boolean): void {
    this.settings.muted = mute;
    this.syncGainNodes();
    if (mute) this.stopSpeech();
    saveAudioSettings(this.settings);
  }

  public toggleMute(): boolean {
    this.setMuted(!this.settings.muted);
    return this.settings.muted;
  }

  public setMusicVolume(v: number): void {
    this.settings.musicVolume = Math.max(0, Math.min(1, v));
    this.syncGainNodes();
    saveAudioSettings(this.settings);
  }

  public setSfxVolume(v: number): void {
    this.settings.sfxVolume = Math.max(0, Math.min(1, v));
    this.syncGainNodes();
    saveAudioSettings(this.settings);
  }

  public setVoiceEnabled(enabled: boolean): void {
    this.settings.voiceEnabled = enabled;
    if (!enabled) this.stopSpeech();
    saveAudioSettings(this.settings);
  }

  private syncGainNodes(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const duck = now < this.musicDuckedUntil ? 0.35 : 1.0;
    this.masterGain.gain.setTargetAtTime(this.settings.muted ? 0 : 1, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume, now, 0.03);
    this.musicGain.gain.setTargetAtTime(
      this.settings.musicVolume * 0.42 * duck,
      now,
      0.06,
    );
  }

  public unlock(): void {
    this.bindVoices();
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain.connect(this.masterGain);
        this.musicGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.syncGainNodes();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.resume();
      } catch {
        // Ignore mobile unlock quirk
      }
    }
  }

  private getSfxDest(): { ctx: AudioContext; dest: AudioNode } | null {
    if (this.settings.muted || this.settings.sfxVolume <= 0.005) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return null;
    return { ctx: this.ctx, dest: this.sfxGain };
  }

  // ─── BACKGROUND GAME MUSIC (upbeat dark-arcade emerald synth groove) ───────

  public startMusic(): void {
    if (this.musicActive || typeof window === 'undefined') return;
    this.musicActive = true;
    const bassNotes = [
      65.41, 65.41, 98.0, 65.41,
      73.42, 73.42, 110.0, 73.42,
      82.41, 82.41, 123.47, 82.41,
      73.42, 65.41, 98.0, 110.0,
    ];
    const arpNotes = [
      261.63, 329.63, 392.0, 523.25,
      293.66, 392.0, 493.88, 587.33,
      329.63, 392.0, 493.88, 659.25,
      293.66, 329.63, 392.0, 493.88,
    ];

    this.musicTimer = window.setInterval(() => {
      if (!this.musicActive || this.settings.muted || this.settings.musicVolume <= 0.005) {
        return;
      }
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
      this.syncGainNodes();
      const now = this.ctx.currentTime;
      const idx = this.musicStep % 16;

      // Soft warm bass pulse
      if (idx % 2 === 0) {
        const bOsc = this.ctx.createOscillator();
        const bGain = this.ctx.createGain();
        const bFilter = this.ctx.createBiquadFilter();
        bOsc.type = 'sawtooth';
        bOsc.frequency.setValueAtTime(bassNotes[idx], now);
        bFilter.type = 'lowpass';
        bFilter.frequency.setValueAtTime(320, now);
        bGain.gain.setValueAtTime(0.001, now);
        bGain.gain.linearRampToValueAtTime(0.24, now + 0.02);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        bOsc.connect(bFilter);
        bFilter.connect(bGain);
        bGain.connect(this.musicGain);
        bOsc.start(now);
        bOsc.stop(now + 0.24);
      }

      // Shimmering synth arpeggio pluck
      const aOsc = this.ctx.createOscillator();
      const aGain = this.ctx.createGain();
      aOsc.type = 'triangle';
      const freq = arpNotes[idx] * (this.musicStep % 32 >= 16 ? 1.5 : 1.0);
      aOsc.frequency.setValueAtTime(freq, now);
      aGain.gain.setValueAtTime(0.001, now);
      aGain.gain.linearRampToValueAtTime(0.11, now + 0.015);
      aGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      aOsc.connect(aGain);
      aGain.connect(this.musicGain);
      aOsc.start(now);
      aOsc.stop(now + 0.21);

      this.musicStep++;
    }, 165);
  }

  public stopMusic(): void {
    this.musicActive = false;
    if (this.musicTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  // ─── CHARACTER VOICE SYSTEM (preloaded, cached, non-overlapping!) ──────────

  private stopSpeech(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }

  private playVoiceSting(key: VoiceLineKey): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const notes =
      key === 'victory'
        ? [523.25, 659.25, 783.99, 1046.5]
        : key === 'earnos'
        ? [587.33, 880, 1174.66]
        : key === 'amazing'
        ? [659.25, 987.77, 1318.5]
        : [523.25, 783.99];
    notes.forEach((freq, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      const t = now + i * 0.045;
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.075, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      o.connect(g);
      g.connect(dest);
      o.start(t);
      o.stop(t + 0.22);
    });
  }

  public playVoice(key: VoiceLineKey, priority = false): void {
    if (this.settings.muted || !this.settings.voiceEnabled) return;
    const nowMs = Date.now();
    // Prevent overlapping or spamming repeated voice triggers!
    if (!priority && nowMs - this.lastVoiceAt < 950) return;
    if (!priority && key === this.lastVoiceKey && nowMs - this.lastVoiceAt < 1600) {
      return;
    }
    this.lastVoiceAt = nowMs;
    this.lastVoiceKey = key;

    // Duck background music briefly for crystal-clear voice clarity
    if (this.ctx) {
      this.musicDuckedUntil = this.ctx.currentTime + 1.15;
      this.syncGainNodes();
    }

    // Play short energetic harmonic voice sting under speech
    this.playVoiceSting(key);

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (priority || synth.speaking || synth.pending) {
        synth.cancel();
      }
      const cfg = VOICE_TEXT[key];
      const base = this.cachedUtterances[key];
      const u = new SpeechSynthesisUtterance(base ? base.text : cfg.speak);
      u.lang = 'en-US';
      u.rate = cfg.rate;
      u.pitch = cfg.pitch;
      u.volume = Math.max(0.2, Math.min(1, this.settings.sfxVolume));
      if (this.selectedVoice) u.voice = this.selectedVoice;
      synth.speak(u);
    } catch {
      // Ignore synthesis playback failures cleanly
    }
  }

  // ─── SOUND EFFECTS ─────────────────────────────────────────────────────────

  public playJump(isDouble = false): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isDouble ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isDouble ? 340 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(isDouble ? 760 : 520, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playLand(intensity = 0.6): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.08);
    const vol = Math.min(0.1, Math.max(0.02, intensity * 0.095));
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playStep(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.032);
    gain.gain.setValueAtTime(0.022, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.042);
  }

  public playCoin(combo = 1): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const semi = Math.min(combo - 1, 8);
    const base = 987.77 * Math.pow(2, semi / 24);

    const osc1 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(base, now);
    osc1.frequency.setValueAtTime(base * 1.3348, now + 0.065);

    const osc2 = ctx.createOscillator();
    const sub = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(base * 2, now);
    osc2.frequency.setValueAtTime(base * 2.6696, now + 0.065);
    sub.gain.setValueAtTime(0.26, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    osc1.connect(gain);
    osc2.connect(sub);
    sub.connect(gain);
    gain.connect(dest);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.36);
    osc2.stop(now + 0.36);
  }

  public playBoxBonk(hasReward = true): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.08);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, now);

    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.11);

    if (hasReward) {
      const notes = [587.33, 880, 1174.66, 1567.98];
      notes.forEach((f, idx) => {
        const ro = ctx.createOscillator();
        const rg = ctx.createGain();
        ro.type = 'triangle';
        const t = now + 0.055 + idx * 0.05;
        ro.frequency.setValueAtTime(f, t);
        rg.gain.setValueAtTime(0.001, t);
        rg.gain.linearRampToValueAtTime(0.095, t + 0.01);
        rg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        ro.connect(rg);
        rg.connect(dest);
        ro.start(t);
        ro.stop(t + 0.24);
      });
    }
  }

  public playPowerUpCollect(kind: PowerUpKind): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const baseSeq =
      kind === 'shield'
        ? [392.0, 523.25, 659.25, 783.99, 1046.5]
        : kind === 'magnet'
        ? [329.63, 440.0, 554.37, 659.25, 880.0]
        : kind === 'reward_boost'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : [440.0, 554.37, 659.25, 880.0, 1108.73];
    baseSeq.forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = i % 2 === 0 ? 'triangle' : 'sine';
      const t = now + i * 0.05;
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.115, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      o.connect(g);
      g.connect(dest);
      o.start(t);
      o.stop(t + 0.34);
    });
  }

  public playShieldBreak(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    [987.77, 659.25, 440.0].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      const t = now + i * 0.045;
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.72, t + 0.16);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
      o.connect(g);
      g.connect(dest);
      o.start(t);
      o.stop(t + 0.2);
    });
  }

  public playStomp(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.1);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.18);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playHeart(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const seq = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    seq.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playCheckpoint(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  public playHurt(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.26);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(800, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + 0.26);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.29);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.31);
  }

  public playGameOver(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    [392.0, 349.23, 311.13, 261.63].forEach((freq, idx) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      const t = now + idx * 0.14;
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      o.connect(g);
      g.connect(dest);
      o.start(t);
      o.stop(t + 0.38);
    });
  }

  public playLevelComplete(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5, 987.77, 1174.66, 1567.98];
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      const t = now + idx * 0.085;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }
}

export const soundEngine = new SoundEngine();
