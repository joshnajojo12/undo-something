class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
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
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.08,
    endFreq?: number,
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playStep(running: boolean) {
    this.playTone(running ? 140 : 110, 0.06, 'triangle', 0.028, 65);
  }

  playJump() {
    this.playTone(190, 0.16, 'sine', 0.06, 360);
  }

  playCrash() {
    this.playTone(115, 0.45, 'sawtooth', 0.11, 38);
    setTimeout(() => this.playTone(82, 0.35, 'triangle', 0.09, 32), 90);
  }

  playPickup() {
    this.playTone(440, 0.12, 'triangle', 0.07, 660);
  }

  playRotate() {
    this.playTone(520, 0.05, 'sine', 0.035, 600);
  }

  playRelic() {
    this.playTone(587.33, 0.16, 'sine', 0.07);
    setTimeout(() => this.playTone(880, 0.25, 'sine', 0.07), 90);
  }

  playSuccess(accuracy: number) {
    const base = accuracy >= 88 ? 523.25 : 440;
    this.playTone(base, 0.22, 'triangle', 0.08);
    setTimeout(() => this.playTone(base * 1.25, 0.24, 'triangle', 0.08), 110);
    setTimeout(() => this.playTone(base * 1.5, 0.38, 'sine', 0.09), 220);
  }

  playError() {
    this.playTone(185, 0.2, 'sawtooth', 0.06, 120);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.45, 'triangle', 0.09), idx * 130);
    });
  }

  playUndoRewind() {
    this.playTone(280, 0.28, 'sine', 0.075, 640);
    setTimeout(() => this.playTone(420, 0.26, 'triangle', 0.065, 880), 85);
    setTimeout(() => this.playTone(660, 0.24, 'sine', 0.055, 990), 170);
  }

  playRewindTick(progress: number) {
    const freq = 260 + Math.max(0, Math.min(1.05, progress)) * 520;
    this.playTone(freq, 0.09, 'sine', 0.032, freq * 1.12);
  }

  playTimingRecoil() {
    this.playTone(240, 0.24, 'sawtooth', 0.065, 95);
    setTimeout(() => this.playTone(150, 0.2, 'triangle', 0.05, 85), 75);
  }

  playCompassPing() {
    this.playTone(740, 0.14, 'sine', 0.04, 880);
  }
}

export const soundEngine = new SoundEngine();
