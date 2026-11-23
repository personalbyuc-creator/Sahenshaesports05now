/**
 * Web Audio API synthesizer for Sahensha e-Sport sound effects
 */

class SoundController {
  private ctx: AudioContext | null = null;
  private muted: boolean = SoundController.loadMuted();

  private static loadMuted(): boolean {
    try { return typeof localStorage !== 'undefined' && localStorage.getItem('sahensha-sound') === 'off'; } catch { return false; }
  }

  private getContext(): AudioContext | null {
    if (this.muted) return null;
    try {
      if (!this.ctx && typeof window !== 'undefined') {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    try { localStorage.setItem('sahensha-sound', muted ? 'off' : 'on'); } catch { /* ignore */ }
    if (muted) this.stopVictory();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /**
   * Click sound when spinning the wheel past a peg
   */
  public playTick() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(600, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(200, ctx.currentTime + 0.04);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.04);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.04);
    } catch {}
  }

  /**
   * Sound when scratching a card
   */
  public playScratch() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150 + Math.random() * 80, ctx.currentTime);
      gain.gain.setValueAtTime(0.03, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.05);
    } catch {}
  }

  /**
   * Coin / win sound
   */
  public playCoin() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      [987.77, 1318.51].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.12, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.25);
      });
    } catch {}
  }

  /**
   * Major jackpot fanfare
   */
  public playJackpot() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.12);
        gain.gain.setValueAtTime(0.15, now + idx * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 0.4);
      });
    } catch {}
  }

  /**
   * UI button tap sound
   */
  public playTap() {
    /* intentionally silent: gaming sounds are only used in 4 places (intro, match join, spin/coins, level up) + Grand League victory */
  }

  /* ---------- tiny synth helper ---------- */
  private note(ctx: AudioContext, dest: AudioNode, freq: number, t: number, dur: number, type: OscillatorType, vol: number) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  /** 1) App open: short royal intro (~1.2 s) */
  public playIntro() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime + 0.05;
      [[392, 0], [523.25, 0.16], [659.25, 0.32], [783.99, 0.5]].forEach(([f, d]) => this.note(ctx, ctx.destination, f, t + d, 0.55, 'triangle', 0.12));
      [196, 261.63, 329.63].forEach((f) => this.note(ctx, ctx.destination, f, t + 0.5, 0.9, 'sine', 0.07));
    } catch {}
  }

  /** 2) Match join / slot booked: victory "lock" */
  public playLock() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      this.note(ctx, ctx.destination, 140, t, 0.12, 'square', 0.1); // metal clunk
      this.note(ctx, ctx.destination, 880, t + 0.1, 0.18, 'triangle', 0.12);
      this.note(ctx, ctx.destination, 1318.51, t + 0.2, 0.35, 'triangle', 0.12);
    } catch {}
  }

  /** 4) Level up celebration */
  public playLevelUp() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) => this.note(ctx, ctx.destination, f, t + i * 0.09, 0.4, 'triangle', 0.12));
      [1046.5, 1318.51, 1567.98].forEach((f) => this.note(ctx, ctx.destination, f, t + 0.6, 0.9, 'sine', 0.08));
    } catch {}
  }

  /* ---------- Grand League champion music (synthesised, copyright-free, ~5 s) ---------- */
  private victoryNodes: { stop: () => void }[] = [];
  public stopVictory() {
    this.victoryNodes.forEach((n) => { try { n.stop(); } catch { /* ignore */ } });
    this.victoryNodes = [];
  }
  public playVictory() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      this.stopVictory();
      const master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
      const t = ctx.currentTime + 0.05;
      // royal fanfare: C  C  C  E  G ... high C with drums + sustained chord
      const mel: [number, number, number][] = [
        [523.25, 0, 0.18], [523.25, 0.2, 0.18], [523.25, 0.4, 0.18], [659.25, 0.62, 0.3], [783.99, 0.95, 0.3],
        [659.25, 1.35, 0.2], [783.99, 1.6, 0.2], [1046.5, 1.9, 1.1], [987.77, 3.1, 0.25], [1046.5, 3.4, 1.4],
      ];
      mel.forEach(([f, d, l]) => { this.note(ctx, master, f, t + d, l + 0.15, 'sawtooth', 0.07); this.note(ctx, master, f / 2, t + d, l + 0.15, 'triangle', 0.08); });
      [[261.63, 1.9], [329.63, 1.9], [392, 1.9], [523.25, 3.4], [392, 3.4], [329.63, 3.4]].forEach(([f, d]) => this.note(ctx, master, f, t + d, 1.6, 'triangle', 0.07));
      // drum roll + hits
      for (let i = 0; i < 12; i++) this.note(ctx, master, 110 - i * 2, t + 0.0 + i * 0.075, 0.08, 'square', 0.05);
      [1.9, 3.4].forEach((d) => this.note(ctx, master, 70, t + d, 0.5, 'sine', 0.3));
      this.victoryNodes.push({ stop: () => master.disconnect() });
    } catch {}
  }
}

export const sound = new SoundController();
