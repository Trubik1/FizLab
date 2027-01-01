// Pure Web Audio API synthesizer — zero external audio files required (offline-ready)

class LabAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private voices = new Map<AudioScheduledSourceNode, () => void>();
  private idleTimer: number | null = null;
  private suspension: Promise<void> | null = null;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(value: boolean): void {
    this.enabled = value;
    if (value) return;
    this.cancelIdle();
    // Stop the remainder of an already scheduled effect too (for example
    // the next notes of a success chime). Unmuting must not replay it.
    for (const [source, dispose] of this.voices) {
      dispose();
      try { source.stop(); } catch { /* source already ended */ }
    }
    this.voices.clear();
    this.suspend();
  }

  private cancelIdle(): void {
    if (this.idleTimer === null) return;
    window.clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }

  private suspend(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') return;
    const pending = ctx.suspend().catch(() => { /* audio is optional */ });
    this.suspension = pending;
    void pending.then(() => {
      if (this.suspension === pending) this.suspension = null;
    });
  }

  private track(source: AudioScheduledSourceNode, ...nodes: AudioNode[]): void {
    const dispose = () => {
      source.onended = null;
      source.disconnect();
      for (const node of nodes) node.disconnect();
    };
    this.voices.set(source, dispose);
    source.onended = () => {
      if (!this.voices.delete(source)) return;
      dispose();
      if (this.voices.size === 0 && this.enabled) {
        this.cancelIdle();
        // Avoid keeping the audio device active indefinitely between clicks.
        // Leave short gaps (e.g. pendulum ticks) uninterrupted.
        this.idleTimer = window.setTimeout(() => {
          this.idleTimer = null;
          if (!this.voices.size) this.suspend();
        }, 1000);
      }
    };
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    this.cancelIdle();
    // A previous suspend may still be queued. Resume behind it rather than
    // scheduling audio on a context that is about to be suspended.
    if (this.ctx.state !== 'running' || this.suspension) {
      void this.ctx.resume().catch(() => { /* browser denied playback */ });
    }
    return this.ctx;
  }

  public playClick(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    this.track(osc, gain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playRecord(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.setValueAtTime(659.25, now + 0.06);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    this.track(osc, gain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playPluck(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.16);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    this.track(osc, gain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playSplash(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.18);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.16);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    this.track(noise, filter, gain);
    noise.start(now);
  }

  public playSnap(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.22);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    this.track(osc, gain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playTick(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(gain);
    gain.connect(ctx.destination);
    this.track(osc, gain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playSuccess(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.07;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.07, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      this.track(osc, gain);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }
}

export const labAudio = new LabAudioEngine();
