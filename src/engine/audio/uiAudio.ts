// Sintetizador leve de feedback sonoro de interface via Web Audio API (sem assets externos sem licença).

class UiAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private masterVolume = 0.6;
  private uiVolume = 0.55;

  public configure(opts: { muted: boolean; masterVolume: number; uiVolume: number }) {
    this.enabled = !opts.muted;
    this.masterVolume = Math.max(0, Math.min(1, opts.masterVolume));
    this.uiVolume = Math.max(0, Math.min(1, opts.uiVolume));
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || this.masterVolume * this.uiVolume <= 0.005) return null;
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!this.ctx) {
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(freqStart: number, freqEnd: number, duration: number, type: OscillatorType = 'sine', gainScale = 0.12) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

      const peak = gainScale * this.masterVolume * this.uiVolume;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // ignora restrições de autoplay antes do primeiro gesto
    }
  }

  public playHover() {
    this.playTone(520, 620, 0.045, 'triangle', 0.07);
  }

  public playConfirm() {
    this.playTone(440, 660, 0.09, 'sine', 0.14);
  }

  public playBack() {
    this.playTone(420, 280, 0.08, 'triangle', 0.1);
  }

  public playError() {
    this.playTone(220, 150, 0.12, 'sawtooth', 0.08);
  }
}

export const uiAudio = new UiAudioEngine();
