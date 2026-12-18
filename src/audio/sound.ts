export type SoundEvent =
  | 'launch'
  | 'merge'
  | 'explode'
  | 'shatter'
  | 'blackhole'
  | 'click'
  | 'sand'
  | 'water'
  | 'fire'
  | 'acid'
  | 'zap'
  | 'boing'
  | 'wood'
  | 'chaos'
  | 'nuke'
  | 'combo'
  | 'fanfare';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientOsc1: OscillatorNode | null = null;
  private ambientOsc2: OscillatorNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;

  private enabled = true;
  private ambientEnabled = true;
  private volume = 0.45;
  private lastPlayed = new Map<string, number>();

  public unlock(): void {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? this.volume : 0;
      this.masterGain.connect(this.ctx.destination);
      this.setupAmbient();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private setupAmbient(): void {
    if (!this.ctx || !this.masterGain) return;
    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = this.ambientEnabled ? 0.08 : 0;

    this.ambientFilter = this.ctx.createBiquadFilter();
    this.ambientFilter.type = 'lowpass';
    this.ambientFilter.frequency.value = 260;

    this.ambientOsc1 = this.ctx.createOscillator();
    this.ambientOsc1.type = 'sine';
    this.ambientOsc1.frequency.value = 55; // A1 drone

    this.ambientOsc2 = this.ctx.createOscillator();
    this.ambientOsc2.type = 'triangle';
    this.ambientOsc2.frequency.value = 82.41; // E2 fifth

    this.ambientOsc1.connect(this.ambientFilter);
    this.ambientOsc2.connect(this.ambientFilter);
    this.ambientFilter.connect(this.ambientGain);
    this.ambientGain.connect(this.masterGain);

    this.ambientOsc1.start();
    this.ambientOsc2.start();
  }

  public setConfig(enabled: boolean, volume: number, ambientEnabled: boolean): void {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
    this.ambientEnabled = ambientEnabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.enabled ? this.volume : 0,
        this.ctx.currentTime,
        0.04
      );
    }
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(
        this.enabled && this.ambientEnabled ? 0.08 : 0,
        this.ctx.currentTime,
        0.1
      );
    }
  }

  public updateAmbientIntensity(activity: number, mode: 'orbit' | 'playpit' | 'pendulum'): void {
    if (!this.ctx || !this.ambientFilter || !this.ambientOsc1 || !this.ambientOsc2) return;
    const clamped = Math.max(0, Math.min(1, activity));
    const baseFreq = mode === 'orbit' ? 55 : mode === 'pendulum' ? 65.41 : 73.42;
    const filterFreq = 220 + clamped * 680;
    const now = this.ctx.currentTime;
    this.ambientOsc1.frequency.setTargetAtTime(baseFreq, now, 0.4);
    this.ambientOsc2.frequency.setTargetAtTime(baseFreq * 1.5 + clamped * 4, now, 0.4);
    this.ambientFilter.frequency.setTargetAtTime(filterFreq, now, 0.3);
  }

  public play(event: SoundEvent): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;

    const nowMs = performance.now();
    const minCooldown = event === 'sand' || event === 'water' || event === 'fire' || event === 'acid' ? 75 : 35;
    const prev = this.lastPlayed.get(event) ?? 0;
    if (nowMs - prev < minCooldown) return;
    this.lastPlayed.set(event, nowMs);

    const t = this.ctx.currentTime;

    switch (event) {
      case 'click':
        this.tone(580, 760, 0.05, 'sine', 0.12, t);
        break;
      case 'launch':
        this.tone(180, 520, 0.18, 'triangle', 0.22, t);
        break;
      case 'merge':
        this.tone(140, 75, 0.22, 'sine', 0.26, t);
        break;
      case 'boing':
        this.tone(240, 520, 0.16, 'sine', 0.22, t);
        break;
      case 'wood':
        this.tone(190, 110, 0.06, 'triangle', 0.15, t);
        break;
      case 'blackhole':
        this.tone(95, 42, 0.4, 'sawtooth', 0.14, t);
        break;
      case 'zap':
        this.tone(980, 260, 0.09, 'sawtooth', 0.14, t);
        break;
      case 'shatter':
        this.noiseBurst(0.16, 2400, 'highpass', 0.22, t);
        break;
      case 'explode':
      case 'chaos':
        this.tone(120, 32, 0.45, 'sawtooth', 0.35, t);
        this.noiseBurst(0.45, 500, 'lowpass', 0.35, t);
        break;
      case 'nuke':
        this.tone(90, 24, 0.9, 'sawtooth', 0.45, t);
        this.noiseBurst(0.95, 380, 'lowpass', 0.48, t);
        break;
      case 'combo':
        this.tone(520, 1040, 0.12, 'triangle', 0.14, t);
        break;
      case 'fanfare':
        this.tone(392, 392, 0.14, 'triangle', 0.2, t);
        this.tone(523, 523, 0.14, 'triangle', 0.2, t + 0.13);
        this.tone(659, 659, 0.14, 'triangle', 0.2, t + 0.26);
        this.tone(784, 1046, 0.5, 'triangle', 0.24, t + 0.39);
        break;
      case 'sand':
        this.noiseBurst(0.04, 1800, 'bandpass', 0.06, t);
        break;
      case 'water':
        this.tone(360 + Math.random() * 240, 640, 0.05, 'sine', 0.07, t);
        break;
      case 'fire':
        this.noiseBurst(0.06, 950, 'bandpass', 0.07, t);
        break;
      case 'acid':
        this.noiseBurst(0.08, 3200, 'highpass', 0.07, t);
        break;
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    startTime: number
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private noiseBurst(
    duration: number,
    filterFreq: number,
    filterType: BiquadFilterType,
    gainPeak: number,
    startTime: number
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const sampleCount = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(startTime);
  }
}
