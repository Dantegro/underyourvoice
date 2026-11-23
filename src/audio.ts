import type { Camera, Vector3 } from "@babylonjs/core";

// All sounds are synthesized, so there are no audio files to load.
// Web Audio is right-handed and Babylon left-handed: z is negated at this boundary.
export class GameAudio {
  readonly ctx = new AudioContext();
  readonly master = this.ctx.createGain();
  readonly output = this.ctx.createGain();
  /** How much the house blocks a sound made at a point: 0 is the same room, 1 is about one shut door. */
  soundLoss: (at: Vector3) => number = () => 0;
  /** Long-running sounds, whose muffling has to follow the player around. */
  private continuous: { at: Vector3; muffle: (loss: number) => void }[] = [];
  private noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);

  constructor() {
    // Limiter keeps loud scares from clipping. The output gain offsets its built-in makeup gain.
    const limiter = new DynamicsCompressorNode(this.ctx, { threshold: -6, knee: 0, ratio: 20, attack: 0.001, release: 0.2 });
    this.output.gain.value = 0.65;
    this.master.connect(limiter).connect(this.output).connect(this.ctx.destination);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.startAmbience();
  }

  /** Browsers keep audio suspended until a user gesture. */
  resume() {
    return this.ctx.resume();
  }

  /** Freezes every sound in place until resume. */
  suspend() {
    return this.ctx.suspend();
  }

  updateListener(camera: Camera) {
    const p = camera.globalPosition;
    const f = camera.getForwardRay().direction;
    // Deprecated, but Firefox has no AudioListener.positionX.
    this.ctx.listener.setPosition(p.x, p.y, -p.z);
    this.ctx.listener.setOrientation(f.x, f.y, -f.z, 0, 1, 0);
    for (const { at, muffle } of this.continuous) muffle(this.soundLoss(at));
  }

  footstep() {
    this.burst(this.master, 0.12, 180 + Math.random() * 80, 1.4);
  }

  /** Slower and heavier than the player's. */
  ghostStep(at: Vector3) {
    const out = this.at(at);
    this.burst(out, 0.18, 140 + Math.random() * 40, 3);
    this.drop(out, 90, 45, 0.15, 0.5);
  }

  impact(at: Vector3, strength: number) {
    const out = this.at(at);
    this.burst(out, 0.08, 2500, 1.2 * strength);
    this.drop(out, 420, 180, 0.12, 0.5 * strength);
  }

  click(at: Vector3) {
    this.burst(this.at(at), 0.03, 4000, 0.8);
  }

  /** Looping static at a fixed spot, silent until switched on. */
  createRadio(at: Vector3) {
    const { input: out, muffle } = this.spatial(at);
    this.continuous.push({ at, muffle });
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.noise;
    hiss.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1800;
    const volume = this.ctx.createGain();
    volume.gain.value = 0;
    hiss.connect(filter).connect(volume).connect(out);
    hiss.start();

    return {
      setOn: (on: boolean) => volume.gain.setTargetAtTime(on ? 0.18 : 0, this.ctx.currentTime, 0.03),
      /** Garbled speech: a buzz through a vowel-like filter that keeps jumping. */
      voice: () => {
        const t = this.ctx.currentTime;
        const duration = 1.5 + Math.random() * 1.5;
        const buzz = this.ctx.createOscillator();
        buzz.type = "sawtooth";
        const vowel = this.ctx.createBiquadFilter();
        vowel.type = "bandpass";
        vowel.Q.value = 5;
        const level = this.ctx.createGain();
        level.gain.setValueAtTime(0, t);
        for (let s = 0; s < duration - 0.15; s += 0.12 + Math.random() * 0.15) {
          buzz.frequency.setValueAtTime(75 + Math.random() * 35, t + s);
          vowel.frequency.setTargetAtTime(350 + Math.random() * 1400, t + s, 0.03);
          level.gain.setTargetAtTime(Math.random() < 0.2 ? 0 : 1.2, t + s, 0.02);
        }
        level.gain.setTargetAtTime(0, t + duration - 0.15, 0.03);
        buzz.connect(vowel).connect(level).connect(out);
        buzz.start(t);
        buzz.stop(t + duration);
      },
    };
  }

  /** `strength` 0..1. */
  heartbeat(strength: number) {
    this.drop(this.master, 85, 45, 0.16, 0.5 * strength);
    const second = this.ctx.currentTime + 0.22;
    const osc = this.ctx.createOscillator();
    osc.frequency.value = 60;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, second);
    g.gain.linearRampToValueAtTime(0.35 * strength, second + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, second + 0.16);
    osc.connect(g).connect(this.master);
    osc.start(second);
    osc.stop(second + 0.16);
  }

  thud(at: Vector3) {
    this.burst(this.at(at), 0.2, 300, 2);
  }

  knock(at: Vector3) {
    const out = this.at(at);
    this.burst(out, 0.12, 500, 1.4);
    this.drop(out, 160, 70, 0.15, 0.6);
  }

  slam(at: Vector3) {
    const out = this.at(at);
    this.burst(out, 0.5, 1800, 2.5);
    this.drop(out, 140, 35, 0.6, 1.5);
  }

  creak(at: Vector3) {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(70, t);
    for (let i = 1; i <= 8; i++) osc.frequency.linearRampToValueAtTime(60 + Math.random() * 70, t + i * 0.13);
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 900;
    filter.Q.value = 6;
    osc.connect(filter).connect(this.fade(2, 1.1, 0.1)).connect(this.at(at));
    osc.start(t);
    osc.stop(t + 1.1);
  }

  sting() {
    const t = this.ctx.currentTime;
    const out = this.fade(0.3, 2.2, 0.02);
    out.connect(this.master);
    for (const freq of [233, 247, 349, 370, 988, 1047]) {
      const osc = this.ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.linearRampToValueAtTime(freq * 0.94, t + 2.2);
      const g = this.ctx.createGain();
      g.gain.value = 0.2;
      osc.connect(g).connect(out);
      osc.start(t);
      osc.stop(t + 2.2);
    }
    this.drop(this.master, 110, 30, 1.2, 0.8);
  }

  private startAmbience() {
    for (const freq of [55, 58.3, 110.7]) {
      const osc = this.ctx.createOscillator();
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.value = 0.025;
      osc.connect(g).connect(this.master);
      osc.start();
    }
    // Wind: looped noise whose filter drifts slowly.
    const wind = this.ctx.createBufferSource();
    wind.buffer = this.noise;
    wind.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 350;
    filter.Q.value = 2;
    const drift = this.ctx.createOscillator();
    drift.frequency.value = 0.07;
    const depth = this.ctx.createGain();
    depth.gain.value = 150;
    drift.connect(depth).connect(filter.frequency);
    const g = this.ctx.createGain();
    g.gain.value = 0.06;
    wind.connect(filter).connect(g).connect(this.master);
    wind.start();
    drift.start();
  }

  /** Destination for a short sound at a point, muffled by whatever is in between when it starts. */
  private at(p: Vector3) {
    const { input, muffle } = this.spatial(p);
    muffle(this.soundLoss(p));
    return input;
  }

  private spatial(p: Vector3) {
    const filter = this.ctx.createBiquadFilter();
    const volume = this.ctx.createGain();
    const panner = new PannerNode(this.ctx, {
      panningModel: "HRTF",
      refDistance: 2,
      positionX: p.x,
      positionY: p.y,
      positionZ: -p.z,
    });
    filter.connect(volume).connect(panner).connect(this.master);

    let first = true;
    const muffle = (loss: number) => {
      const cutoff = 300 + 19700 * Math.exp(-4 * loss);
      const gain = Math.exp(-0.45 * loss);
      if (first) {
        filter.frequency.value = cutoff;
        volume.gain.value = gain;
        first = false;
        return;
      }
      filter.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.1);
      volume.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.1);
    };
    return { input: filter, muffle };
  }

  /** Gain that rises over `attack` seconds, then decays to silence by `duration`. */
  private fade(peak: number, duration: number, attack: number) {
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    return g;
  }

  private burst(out: AudioNode, duration: number, cutoff: number, volume: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.frequency.value = cutoff;
    src.connect(filter).connect(this.fade(volume, duration, 0.005)).connect(out);
    src.start(0, Math.random());
    src.stop(this.ctx.currentTime + duration);
  }

  private drop(out: AudioNode, from: number, to: number, duration: number, volume: number) {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    osc.connect(this.fade(volume, duration, 0.005)).connect(out);
    osc.start(t);
    osc.stop(t + duration);
  }
}
