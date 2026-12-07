/**
 * Procedural Web Audio Sound Engine for Realistic Truck Simulator
 * Zero external audio file dependencies. Everything synthesized procedurally in real-time.
 */

class SoundEngine {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;

  // Engine synthesizers
  private oscLow: OscillatorNode | null = null;
  private oscMid: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private turboNoiseNode: AudioBufferSourceNode | null = null;
  private turboGain: GainNode | null = null;
  private turboFilter: BiquadFilterNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  // Rain ambience
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;

  // Beepers & indicators
  private reverseBeeperTimer: number | null = null;
  private indicatorTimer: number | null = null;
  private isBrakingLast: boolean = false;
  private isInitialized: boolean = false;

  public init() {
    if (this.isInitialized) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      // Master output
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.8, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);

      // Bus gains
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.setValueAtTime(0, this.ctx.currentTime);
      this.engineGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(0.7, this.ctx.currentTime);
      this.sfxGain.connect(this.masterGain);

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.setValueAtTime(0.3, this.ctx.currentTime);
      this.ambientGain.connect(this.masterGain);

      this.setupEngineNodes();
      this.setupTurboNodes();
      this.setupRainAmbience();
      this.isInitialized = true;
    } catch {
      // AudioContext blocked until user interaction
    }
  }

  public resume() {
    if (!this.isInitialized) {
      this.init();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public suspend() {
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  private setupEngineNodes() {
    if (!this.ctx || !this.engineGain) return;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.setValueAtTime(400, this.ctx.currentTime);
    this.engineFilter.Q.setValueAtTime(2.0, this.ctx.currentTime);
    this.engineFilter.connect(this.engineGain);

    // Deep sub cylinder rumble
    this.oscSub = this.ctx.createOscillator();
    this.oscSub.type = 'sawtooth';
    this.oscSub.frequency.setValueAtTime(28, this.ctx.currentTime);

    // Mid piston thrum
    this.oscMid = this.ctx.createOscillator();
    this.oscMid.type = 'triangle';
    this.oscMid.frequency.setValueAtTime(56, this.ctx.currentTime);

    // Low pulse
    this.oscLow = this.ctx.createOscillator();
    this.oscLow.type = 'sawtooth';
    this.oscLow.frequency.setValueAtTime(42, this.ctx.currentTime);

    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.4, this.ctx.currentTime);
    this.oscSub.connect(subGain);
    subGain.connect(this.engineFilter);

    const midGain = this.ctx.createGain();
    midGain.gain.setValueAtTime(0.3, this.ctx.currentTime);
    this.oscMid.connect(midGain);
    midGain.connect(this.engineFilter);

    const lowGain = this.ctx.createGain();
    lowGain.gain.setValueAtTime(0.3, this.ctx.currentTime);
    this.oscLow.connect(lowGain);
    lowGain.connect(this.engineFilter);

    this.oscSub.start();
    this.oscMid.start();
    this.oscLow.start();
  }

  private setupTurboNodes() {
    if (!this.ctx || !this.engineGain) return;

    // Procedural white noise buffer for turbocharger
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    this.turboNoiseNode = this.ctx.createBufferSource();
    this.turboNoiseNode.buffer = noiseBuffer;
    this.turboNoiseNode.loop = true;

    this.turboFilter = this.ctx.createBiquadFilter();
    this.turboFilter.type = 'bandpass';
    this.turboFilter.frequency.setValueAtTime(1800, this.ctx.currentTime);
    this.turboFilter.Q.setValueAtTime(6.0, this.ctx.currentTime);

    this.turboGain = this.ctx.createGain();
    this.turboGain.gain.setValueAtTime(0, this.ctx.currentTime);

    this.turboNoiseNode.connect(this.turboFilter);
    this.turboFilter.connect(this.turboGain);
    this.turboGain.connect(this.engineGain);

    this.turboNoiseNode.start();
  }

  private setupRainAmbience() {
    if (!this.ctx || !this.ambientGain) return;

    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.5;
    }

    this.rainSource = this.ctx.createBufferSource();
    this.rainSource.buffer = buffer;
    this.rainSource.loop = true;

    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.frequency.setValueAtTime(1200, this.ctx.currentTime);

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.setValueAtTime(0, this.ctx.currentTime);

    this.rainSource.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.ambientGain);

    this.rainSource.start();
  }

  /**
   * Update continuous engine acoustics based on physics telemetry
   */
  public updateEngineTelemetry(rpm: number, throttle: number, isRunning: boolean, brake: number) {
    if (!this.ctx || !this.isInitialized || this.isMuted) return;

    const now = this.ctx.currentTime;

    if (!isRunning) {
      if (this.engineGain) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.15);
      }
      if (this.turboGain) {
        this.turboGain.gain.setTargetAtTime(0, now, 0.1);
      }
      return;
    }

    // Engine volume: base idle hum + load factor
    const loadFactor = Math.max(0.2, 0.3 + throttle * 0.7);
    if (this.engineGain) {
      this.engineGain.gain.setTargetAtTime(0.45 * loadFactor, now, 0.05);
    }

    // RPM frequencies: 600 RPM ~ 20Hz fundamental to 2200 RPM ~ 75Hz fundamental
    const normRpm = Math.max(0.1, (rpm - 500) / 1800);
    const baseFreq = 18 + normRpm * 45;

    if (this.oscSub) {
      this.oscSub.frequency.setTargetAtTime(baseFreq, now, 0.05);
    }
    if (this.oscLow) {
      this.oscLow.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.05);
    }
    if (this.oscMid) {
      this.oscMid.frequency.setTargetAtTime(baseFreq * 2.2, now, 0.05);
    }

    // Engine filter opens up as throttle is applied
    if (this.engineFilter) {
      const targetFilterFreq = 250 + normRpm * 400 + throttle * 550;
      this.engineFilter.frequency.setTargetAtTime(targetFilterFreq, now, 0.08);
    }

    // Turbocharger whistle when throttle is high and RPM > 1200
    if (this.turboGain && this.turboFilter) {
      const turboBoost = Math.max(0, (rpm - 1100) / 1100) * throttle;
      this.turboGain.gain.setTargetAtTime(turboBoost * 0.16, now, 0.1);
      this.turboFilter.frequency.setTargetAtTime(1400 + turboBoost * 1600, now, 0.1);
    }

    // Air brake release hiss when releasing the brake pedal
    if (brake > 0.4) {
      this.isBrakingLast = true;
    } else if (this.isBrakingLast && brake < 0.1) {
      this.isBrakingLast = false;
      this.playAirBrakeHiss();
    }
  }

  /**
   * Air brake release sound ("PSSSHHH-chhk")
   */
  public playAirBrakeHiss() {
    if (!this.ctx || !this.sfxGain || this.isMuted) return;

    const now = this.ctx.currentTime;
    const duration = 0.45;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(800, now + duration);
    filter.Q.setValueAtTime(1.8, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    noise.start(now);
    noise.stop(now + duration);
  }

  /**
   * Dual-tone Heavy Air Horn blast
   */
  public playAirHorn(active: boolean) {
    if (!this.ctx || !this.sfxGain || this.isMuted) return;

    if (!active) {
      // stop logic can be handled or instant short blast
      return;
    }

    const now = this.ctx.currentTime;
    const duration = 0.8;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';

    // Classic locomotive / heavy semi dual chime: ~277 Hz (C#4) and ~330 Hz (E4)
    osc1.frequency.setValueAtTime(277, now);
    osc2.frequency.setValueAtTime(330, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1200, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.65, now);
    gain.gain.setValueAtTime(0.65, now + duration - 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration);
    osc2.stop(now + duration);
  }

  /**
   * Gear shift pneumatic actuation sound
   */
  public playGearShift() {
    if (!this.ctx || !this.sfxGain || this.isMuted) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.15);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.15);

    // Subtle air puff
    setTimeout(() => {
      this.playMiniAirPuff();
    }, 40);
  }

  private playMiniAirPuff() {
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const now = this.ctx.currentTime;
    const duration = 0.12;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + duration);
  }

  /**
   * Engine ignition starter crank and combustion roar
   */
  public playIgnition(startSuccess: boolean) {
    if (!this.ctx || !this.sfxGain || this.isMuted) return;

    const now = this.ctx.currentTime;

    // Starter motor pulse
    const starterOsc = this.ctx.createOscillator();
    starterOsc.type = 'sawtooth';
    starterOsc.frequency.setValueAtTime(22, now);
    starterOsc.frequency.linearRampToValueAtTime(38, now + 0.5);

    const starterGain = this.ctx.createGain();
    starterGain.gain.setValueAtTime(0.4, now);
    starterGain.gain.exponentialRampToValueAtTime(0.01, now + 0.55);

    starterOsc.connect(starterGain);
    starterGain.connect(this.sfxGain);
    starterOsc.start(now);
    starterOsc.stop(now + 0.55);

    if (startSuccess) {
      setTimeout(() => {
        if (!this.ctx || !this.sfxGain) return;
        const roarNow = this.ctx.currentTime;
        const roarOsc = this.ctx.createOscillator();
        roarOsc.type = 'triangle';
        roarOsc.frequency.setValueAtTime(80, roarNow);
        roarOsc.frequency.exponentialRampToValueAtTime(32, roarNow + 0.4);

        const roarGain = this.ctx.createGain();
        roarGain.gain.setValueAtTime(0.5, roarNow);
        roarGain.gain.exponentialRampToValueAtTime(0.01, roarNow + 0.4);

        roarOsc.connect(roarGain);
        roarGain.connect(this.sfxGain);
        roarOsc.start(roarNow);
        roarOsc.stop(roarNow + 0.4);
      }, 500);
    }
  }

  /**
   * Trailer hitch coupling "CLANG-LOCK"
   */
  public playCoupling() {
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.3);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.7, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.35);
  }

  /**
   * Cash earned / mission success jingle
   */
  public playCashReward() {
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const now = this.ctx.currentTime;

    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);

      gain.gain.setValueAtTime(0, now + idx * 0.08);
      gain.gain.linearRampToValueAtTime(0.3, now + idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.3);

      osc.connect(gain);
      gain.connect(this.sfxGain!);

      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.35);
    });
  }

  /**
   * Collision crash impact
   */
  public playCollision(intensity: number) {
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const now = this.ctx.currentTime;
    const duration = Math.min(0.6, 0.2 + intensity * 0.4);

    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(450, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.min(0.9, 0.3 + intensity * 0.6), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    noise.start(now);
    noise.stop(now + duration);
  }

  /**
   * Rain weather ambience
   */
  public setRainActive(active: boolean) {
    if (!this.ctx || !this.rainGain) return;
    const target = active ? 0.35 : 0;
    this.rainGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.5);
  }

  /**
   * Volume Controls
   */
  public setVolumes(master: number, engine: number) {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(master, this.ctx.currentTime, 0.05);
    }
  }

  public setMute(muted: boolean) {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.8, this.ctx.currentTime, 0.05);
    }
  }
}

export const soundEngine = new SoundEngine();
