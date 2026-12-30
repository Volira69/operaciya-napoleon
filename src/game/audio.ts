/**
 * Синтезатор на Web Audio: все звуки и лёгкая фоновая мелодия генерируются кодом.
 * Внешние файлы не используются. Звук можно выключить клавишей M или кнопкой в HUD.
 */
export class AudioEngine {
  enabled = true;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicOn = false;
  /** Отдельный переключатель музыки: звуки могут быть включены без мелодии. */
  musicEnabled = true;
  private schedulerId: number | null = null;
  private nextNoteTime = 0;
  private step = 0;

  private static readonly STEP_DURATION = 0.215;
  private static readonly MELODY: number[] = [
    523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.0, 698.46,
    523.25, 659.25, 783.99, 880.0, 698.46, 880.0, 1046.5, 0,
  ];
  private static readonly BASS: number[] = [
    130.81, 0, 146.83, 0, 164.81, 0, 174.61, 0,
    130.81, 0, 146.83, 0, 164.81, 0, 196.0, 0,
  ];

  /** Вызывать из первого жеста пользователя (клик или клавиша). */
  unlock(): void {
    if (!this.enabled) return;
    if (!this.ctx) {
      try {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.62;
        this.master.connect(this.ctx.destination);
        this.makeNoiseBuffer();
        this.schedulerId = window.setInterval(() => this.scheduleMusic(), 90);
      } catch {
        this.ctx = null;
        this.master = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    this.nextNoteTime = this.ctx.currentTime + 0.06;
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (on) {
      this.unlock();
      if (this.master && this.ctx) {
        this.master.gain.cancelScheduledValues(this.ctx.currentTime);
        this.master.gain.setTargetAtTime(0.62, this.ctx.currentTime, 0.03);
      }
      if (this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.06;
    } else if (this.master && this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.025);
    }
  }

  toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  setMusicActive(active: boolean): void {
    this.musicOn = active;
    if (active && this.ctx) {
      this.nextNoteTime = Math.max(this.nextNoteTime, this.ctx.currentTime + 0.06);
    }
  }

  setMusicEnabled(on: boolean): void {
    this.musicEnabled = on;
    if (on && this.ctx) {
      this.nextNoteTime = this.ctx.currentTime + 0.08;
    }
  }

  toggleMusic(): boolean {
    this.setMusicEnabled(!this.musicEnabled);
    return this.musicEnabled;
  }

  destroy(): void {
    if (this.schedulerId != null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
      this.master = null;
    }
  }

  // ───────────────────────── Базовые генераторы ─────────────────────────

  private makeNoiseBuffer(): void {
    if (!this.ctx) return;
    const length = Math.floor(this.ctx.sampleRate * 0.6);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
  }

  private ready(): boolean {
    return this.enabled && this.ctx != null && this.master != null && this.ctx.state === 'running';
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    slideTo?: number,
    attack = 0.008,
  ): void {
    if (!this.ready() || !this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (slideTo != null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.04);
  }

  private noise(duration: number, volume: number, freq: number, type: BiquadFilterType = 'lowpass', delay = 0): void {
    if (!this.ready() || !this.ctx || !this.master || !this.noiseBuffer) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t0);
    filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
    src.stop(t0 + duration + 0.03);
  }

  private scheduleMusic(): void {
    if (!this.ctx || !this.musicOn || !this.enabled || !this.musicEnabled || this.ctx.state !== 'running') {
      if (this.ctx) this.nextNoteTime = Math.max(this.nextNoteTime, this.ctx.currentTime + 0.05);
      return;
    }
    if (this.nextNoteTime < this.ctx.currentTime - 0.3) {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
    }
    while (this.nextNoteTime < this.ctx.currentTime + 0.32) {
      const i = this.step % AudioEngine.MELODY.length;
      const note = AudioEngine.MELODY[i]!;
      const bass = AudioEngine.BASS[i]!;
      const delay = Math.max(0, this.nextNoteTime - this.ctx.currentTime);
      if (note > 0) {
        this.musicTone(note, 0.19, 'triangle', 0.036, delay);
        this.musicTone(note * 2, 0.11, 'sine', 0.012, delay);
      }
      if (bass > 0) this.musicTone(bass, 0.24, 'sine', 0.05, delay);
      this.step++;
      this.nextNoteTime += AudioEngine.STEP_DURATION;
    }
  }

  private musicTone(freq: number, duration: number, type: OscillatorType, volume: number, delay: number): void {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  // ───────────────────────── Игровые звуки ─────────────────────────

  jump(spin = false): void {
    this.tone(spin ? 260 : 320, 0.15, 'triangle', 0.11, 0, spin ? 720 : 640);
    if (spin) this.tone(520, 0.09, 'sine', 0.05, 0.05, 880);
  }

  land(strength = 1): void {
    const v = Math.min(1, 0.45 + strength * 0.5);
    this.tone(130 + (1 - v) * 40, 0.09, 'sine', 0.12 * v, 0, 55);
    this.noise(0.06, 0.07 * v, 320, 'lowpass');
  }

  grab(): void {
    this.tone(520, 0.05, 'square', 0.055);
    this.tone(780, 0.07, 'triangle', 0.08, 0.04);
  }

  release(): void {
    this.tone(460, 0.11, 'triangle', 0.07, 0, 250);
  }

  slip(): void {
    this.tone(640, 0.22, 'square', 0.055, 0, 170);
    this.tone(880, 0.1, 'sine', 0.05, 0.02, 420);
  }

  impact(intensity = 1): void {
    const v = Math.min(1, 0.35 + intensity * 0.55);
    this.tone(105, 0.18, 'sine', 0.24 * v, 0, 44);
    this.noise(0.13, 0.15 * v, 520, 'lowpass');
  }

  crack(amount = 1): void {
    const v = Math.min(1, 0.4 + amount * 0.1);
    this.noise(0.11, 0.12 * v, 1900, 'bandpass');
    this.tone(260, 0.1, 'sawtooth', 0.045 * v, 0, 110);
  }

  plate(): void {
    this.tone(680, 0.07, 'square', 0.055, 0, 980);
  }

  gate(open: boolean): void {
    if (open) {
      this.tone(170, 0.28, 'sawtooth', 0.045, 0, 380);
      this.noise(0.22, 0.035, 280, 'lowpass');
    } else {
      this.tone(360, 0.24, 'sawtooth', 0.04, 0, 150);
      this.noise(0.16, 0.045, 230, 'lowpass');
    }
  }

  hookClang(): void {
    this.tone(880, 0.16, 'triangle', 0.09);
    this.tone(1320, 0.2, 'sine', 0.065, 0.02);
    this.tone(1760, 0.14, 'square', 0.028, 0.03);
    this.noise(0.05, 0.07, 2600, 'bandpass');
  }

  unhook(): void {
    this.tone(660, 0.11, 'triangle', 0.075, 0, 990);
  }

  checkpoint(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.tone(n, 0.16, 'triangle', 0.085, i * 0.075));
  }

  /** Секретная звезда: короткое искристое арпеджио. */
  secret(): void {
    const notes = [783.99, 987.77, 1174.66, 1567.98, 1975.53];
    notes.forEach((n, i) => {
      this.tone(n, 0.18, 'triangle', 0.085, i * 0.06);
      this.tone(n * 2, 0.1, 'sine', 0.03, i * 0.06 + 0.02);
    });
    this.noise(0.12, 0.025, 5200, 'highpass', 0.1);
  }

  splash(): void {
    this.noise(0.3, 0.16, 760, 'lowpass');
    this.tone(310, 0.2, 'sine', 0.1, 0, 85);
  }

  spike(): void {
    this.tone(940, 0.07, 'square', 0.045, 0, 220);
    this.noise(0.05, 0.05, 2400, 'bandpass');
  }

  uiClick(): void {
    this.tone(660, 0.055, 'triangle', 0.075);
  }

  start(): void {
    this.tone(392, 0.11, 'square', 0.055);
    this.tone(523.25, 0.11, 'square', 0.055, 0.09);
    this.tone(783.99, 0.2, 'triangle', 0.09, 0.18);
  }

  win(): void {
    this.medalFanfare();
    const melody: Array<[number, number]> = [
      [523.25, 0], [659.25, 0.12], [783.99, 0.24], [1046.5, 0.36],
      [1318.51, 0.52], [1046.5, 0.68], [1318.51, 0.78], [1567.98, 0.92],
    ];
    for (const [freq, delay] of melody) {
      this.tone(freq, 0.24, 'triangle', 0.11, delay);
      this.tone(freq / 2, 0.24, 'sine', 0.055, delay);
    }
    this.tone(523.25, 0.75, 'triangle', 0.06, 1.05);
    this.tone(659.25, 0.75, 'triangle', 0.06, 1.05);
    this.tone(783.99, 0.75, 'triangle', 0.06, 1.05);
  }

  /** Короткий звон медали перед победной мелодией. */
  medalFanfare(): void {
    this.tone(1567.98, 0.28, 'triangle', 0.075);
    this.tone(2093.0, 0.32, 'sine', 0.045, 0.04);
    this.noise(0.09, 0.03, 6000, 'highpass', 0.01);
  }

  lose(): void {
    const notes: Array<[number, number, number]> = [
      [392, 370, 0], [370, 349, 0.22], [349, 330, 0.44], [294, 185, 0.68],
    ];
    for (const [from, to, delay] of notes) {
      this.tone(from, delay > 0.6 ? 0.6 : 0.24, 'sawtooth', 0.065, delay, to);
      this.noise(0.08, 0.04, 180, 'lowpass', delay);
    }
  }
}
