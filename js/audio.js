const MELODY = [261.63, 293.66, 349.23, 392, 349.23, 293.66, 220, 261.63];

export class AudioManager {
  constructor(onError) {
    this.onError = onError;
    this.context = null;
    this.musicBus = null;
    this.effectsBus = null;
    this.musicMuted = false;
    this.effectsMuted = false;
    this.musicTimer = null;
    this.musicIndex = 0;
    this.startPromise = null;
    this.winding = false;
    this.mechanicalActivity = 0;
    this.windingGain = null;
    this.machineGain = null;
  }

  async start() {
    if (this.startPromise) return this.startPromise;
    this.startPromise = this.initialize();
    try {
      await this.startPromise;
    } finally {
      this.startPromise = null;
    }
  }

  async initialize() {
    try {
      if (!this.context) {
        const AudioContextConstructor =
          window.AudioContext || window.webkitAudioContext;
        if (!AudioContextConstructor) {
          throw new Error("Web Audio is not available in this browser.");
        }
        this.context = new AudioContextConstructor();
        this.musicBus = this.context.createGain();
        this.effectsBus = this.context.createGain();
        this.musicBus.connect(this.context.destination);
        this.effectsBus.connect(this.context.destination);
        this.createAmbientBed();
        this.createActivityLoops();
      }
      if (this.context.state === "suspended") await this.context.resume();
      this.syncMix();
      this.syncActivity();
      if (!this.musicTimer) {
        this.scheduleMusic();
        this.musicTimer = window.setInterval(() => this.scheduleMusic(), 3100);
      }
    } catch (error) {
      console.error("Unable to start Gondola Bobbin audio.", error);
      this.onError(`Audio could not start: ${error.message}`);
    }
  }

  createAmbientBed() {
    const context = this.context;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 620;
    filter.connect(this.musicBus);

    [110, 164.81, 220].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = index === 1 ? "sine" : "triangle";
      oscillator.frequency.value = frequency;
      gain.gain.value = index === 0 ? 0.032 : 0.014;
      oscillator.connect(gain);
      gain.connect(filter);
      oscillator.start();
    });

    const swell = context.createOscillator();
    const swellGain = context.createGain();
    swell.type = "sine";
    swell.frequency.value = 0.075;
    swellGain.gain.value = 0.008;
    swell.connect(swellGain);
    swellGain.connect(filter.frequency);
    swell.start();
  }

  createActivityLoops() {
    const context = this.context;
    const winding = context.createOscillator();
    this.windingGain = context.createGain();
    winding.type = "sine";
    winding.frequency.value = 390;
    this.windingGain.gain.value = 0.0001;
    winding.connect(this.windingGain);
    this.windingGain.connect(this.effectsBus);
    winding.start();

    const machine = context.createOscillator();
    const machineFilter = context.createBiquadFilter();
    this.machineGain = context.createGain();
    machine.type = "triangle";
    machine.frequency.value = 92;
    machineFilter.type = "lowpass";
    machineFilter.frequency.value = 210;
    this.machineGain.gain.value = 0.0001;
    machine.connect(machineFilter);
    machineFilter.connect(this.machineGain);
    this.machineGain.connect(this.effectsBus);
    machine.start();
  }

  scheduleMusic() {
    if (!this.context || this.context.state !== "running" || this.musicMuted) return;
    const note = MELODY[this.musicIndex % MELODY.length];
    this.musicIndex += 1;
    this.playTone(note, note * 1.5, 2.45, 0.013, "sine", this.musicBus);
  }

  playTone(startFrequency, endFrequency, duration, volume, type, bus, delay = 0) {
    if (!this.context || !bus) return;
    const context = this.context;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(startFrequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(
      Math.max(1, endFrequency),
      start + duration,
    );
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + 0.025);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(bus);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  }

  playNoise(duration, volume, cutoff, delay = 0) {
    if (!this.context || !this.effectsBus) return;
    const context = this.context;
    const sampleCount = Math.ceil(context.sampleRate * duration);
    const buffer = context.createBuffer(1, sampleCount, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) {
      samples[index] = (Math.random() * 2 - 1) * (1 - index / samples.length);
    }
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    const start = context.currentTime + delay;
    source.buffer = buffer;
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + 0.06);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.effectsBus);
    source.start(start);
    source.stop(start + duration + 0.03);
  }

  playEffect(name) {
    if (!this.context || this.effectsMuted) return;
    const bus = this.effectsBus;
    if (name === "bobbin") {
      this.playTone(210, 135, 0.17, 0.045, "triangle", bus);
      this.playTone(620, 420, 0.055, 0.018, "square", bus, 0.025);
    } else if (name === "thread") {
      this.playTone(370, 520, 0.2, 0.035, "sine", bus);
    } else if (name === "spool") {
      this.playTone(420, 560, 0.16, 0.04, "sine", bus);
      this.playTone(560, 720, 0.2, 0.035, "sine", bus, 0.09);
    } else if (name === "empty") {
      this.playTone(330, 145, 0.42, 0.065, "triangle", bus);
    } else if (name === "gear") {
      this.playTone(92, 130, 0.3, 0.055, "sawtooth", bus);
      this.playTone(185, 140, 0.22, 0.025, "triangle", bus, 0.06);
    } else if (name === "wind") {
      this.playNoise(0.7, 0.035, 680);
    } else if (name === "seam") {
      this.playTone(523.25, 659.25, 0.2, 0.04, "sine", bus);
      this.playTone(659.25, 783.99, 0.28, 0.035, "sine", bus, 0.12);
    } else if (name === "victory") {
      [392, 493.88, 587.33, 783.99].forEach((frequency, index) => {
        this.playTone(frequency, frequency * 1.01, 0.48, 0.04, "sine", bus, index * 0.16);
      });
    } else if (name === "gameOver") {
      [392, 329.63, 261.63, 196].forEach((frequency, index) => {
        this.playTone(frequency, frequency * 0.92, 0.3, 0.04, "triangle", bus, index * 0.15);
      });
    }
  }

  setMusicMuted(muted) {
    this.musicMuted = muted;
    this.syncMix();
  }

  setEffectsMuted(muted) {
    this.effectsMuted = muted;
    this.syncMix();
    this.syncActivity();
  }

  setWinding(active) {
    if (this.winding === active) return;
    this.winding = active;
    this.syncActivity();
  }

  setMechanicalActivity(activity) {
    const nextActivity = Math.max(0, Math.min(1, activity));
    if (Math.abs(nextActivity - this.mechanicalActivity) < 0.08) return;
    this.mechanicalActivity = nextActivity;
    this.syncActivity();
  }

  syncMix() {
    if (!this.context || !this.musicBus || !this.effectsBus) return;
    const now = this.context.currentTime;
    this.musicBus.gain.setTargetAtTime(this.musicMuted ? 0 : 0.72, now, 0.12);
    this.effectsBus.gain.setTargetAtTime(this.effectsMuted ? 0 : 0.8, now, 0.035);
  }

  syncActivity() {
    if (!this.context || !this.windingGain || !this.machineGain) return;
    const now = this.context.currentTime;
    const muted = this.effectsMuted ? 0 : 1;
    this.windingGain.gain.setTargetAtTime(
      this.winding && !this.effectsMuted ? 0.012 : 0.0001,
      now,
      0.08,
    );
    this.machineGain.gain.setTargetAtTime(
      Math.max(0.0001, this.mechanicalActivity * muted * 0.012),
      now,
      0.16,
    );
  }
}
