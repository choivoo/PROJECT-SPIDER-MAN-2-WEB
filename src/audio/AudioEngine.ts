import type { Vector3 } from 'three';
/** 모든 소리를 WebAudio 로 합성한다. 외부 음원 파일이 없다. */
export class AudioEngine {
  private ctx: AudioContext | null = null; private master!: GainNode; private sfx!: GainNode; private music!: GainNode; private windG!: GainNode; private windF!: BiquadFilterNode; private rainG!: GainNode; private noise!: AudioBuffer; private next = 0; private beat = 0; intensity = 0; listener: Vector3 | null = null;
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {}); return; }
    try {
      const c = (this.ctx = new AudioContext()); this.master = c.createGain(); const comp = c.createDynamicsCompressor(); this.master.connect(comp).connect(c.destination); this.sfx = c.createGain(); this.music = c.createGain(); this.sfx.connect(this.master); this.music.connect(this.master);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const loop = (type: BiquadFilterType, f: number) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.sfx); s.start(); return [g, fl] as const; };
      [this.windG, this.windF] = loop('bandpass', 400); [this.rainG] = loop('highpass', 2400); this.next = c.currentTime + 0.2; this.apply();
    } catch { this.ctx = null; }
  }
  private vols = [0.8, 0.5, 0.9]; setVolumes(m: number, mu: number, s: number) { this.vols = [m, mu, s]; this.apply(); }
  private apply() { if (!this.ctx) return; this.master.gain.value = this.vols[0]; this.music.gain.value = this.vols[1] * 0.5; this.sfx.gain.value = this.vols[2]; }
  private tone(f0: number, f1: number, dur: number, g: number, type: OscillatorType = 'sine', at = 0, out: AudioNode = this.sfx) { const c = this.ctx!, t = c.currentTime + at, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(g, t + 0.006); a.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(a).connect(out); o.start(t); o.stop(t + dur + 0.02); }
  private hiss(f: number, dur: number, g: number, type: BiquadFilterType = 'bandpass', f1 = f, at = 0, out: AudioNode = this.sfx) { const c = this.ctx!, t = c.currentTime + at, s = c.createBufferSource(), fl = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.noise; fl.type = type; fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl).connect(a).connect(out); s.start(t, Math.random()); s.stop(t + dur); }
  play(id: string, at?: Vector3, gain = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return; let g = gain; if (at && this.listener) g *= Math.max(0, 1 - at.distanceTo(this.listener) / 60); if (g < 0.02) return; const T = this.tone.bind(this), H = this.hiss.bind(this);
    switch (id) {
      case 'line': H(3000, 0.12, 0.28 * g, 'bandpass', 900); T(900, 240, 0.14, 0.12 * g, 'triangle'); break;
      case 'release': H(700, 0.18, 0.12 * g, 'bandpass', 1800); break;
      case 'shootTether': H(3600, 0.07, 0.2 * g, 'bandpass', 1500); break;
      case 'jump': T(180, 320, 0.12, 0.12 * g); break; case 'step': H(500, 0.06, 0.12 * g, 'lowpass'); break;
      case 'land': H(260, 0.2, 0.5 * g, 'lowpass', 80); T(90, 40, 0.18, 0.4 * g); break;
      case 'dodge': case 'whoosh': H(500, 0.17, 0.22 * g, 'bandpass', 1500); break; case 'dash': H(400, 0.3, 0.35 * g, 'bandpass', 2400); break;
      case 'wing': H(300, 0.25, 0.4 * g, 'lowpass', 900); T(140, 90, 0.16, 0.2 * g, 'triangle'); break;
      case 'launch': H(300, 0.4, 0.4 * g, 'bandpass', 2600); T(120, 420, 0.3, 0.2 * g, 'triangle'); break;
      case 'hit': H(900, 0.08, 0.5 * g, 'lowpass', 200); T(170, 60, 0.1, 0.5 * g); break;
      case 'heavyHit': H(700, 0.16, 0.6 * g, 'lowpass', 90); T(130, 34, 0.26, 0.8 * g); break;
      case 'slam': case 'crash': H(500, 0.5, 0.7 * g, 'lowpass', 60); T(95, 26, 0.5, 0.9 * g); if (id === 'crash') H(3000, 0.3, 0.3 * g, 'highpass'); break;
      case 'clang': T(820, 780, 0.35, 0.2 * g, 'square'); T(1240, 1200, 0.25, 0.12 * g, 'square'); break;
      case 'parry': T(1400, 1300, 0.4, 0.22 * g, 'triangle'); T(2100, 2050, 0.3, 0.12 * g); H(4000, 0.08, 0.3 * g, 'highpass'); break;
      case 'perfect': T(660, 660, 0.25, 0.14 * g); T(990, 990, 0.35, 0.14 * g, 'sine', 0.06); break;
      case 'hurt': H(300, 0.18, 0.5 * g, 'lowpass', 90); T(220, 90, 0.2, 0.25 * g, 'sawtooth'); break;
      case 'warn': T(520, 520, 0.09, 0.09 * g, 'square'); break; case 'shot': H(1800, 0.1, 0.4 * g, 'bandpass', 300); T(300, 80, 0.09, 0.25 * g, 'square'); break;
      case 'bind': H(2400, 0.2, 0.22 * g, 'bandpass', 500); T(300, 500, 0.15, 0.1 * g, 'triangle'); break; case 'down': T(140, 50, 0.22, 0.3 * g); break;
      case 'gravity': T(70, 30, 0.8, 0.7 * g); T(140, 48, 0.6, 0.3 * g, 'triangle'); H(200, 0.6, 0.3 * g, 'lowpass', 50); break;
      case 'sonic': T(220, 880, 0.22, 0.16 * g, 'sawtooth'); T(330, 1320, 0.26, 0.1 * g, 'sawtooth', 0.04); H(1200, 0.3, 0.2 * g, 'bandpass', 4000); break;
      case 'cloak': T(1200, 300, 0.6, 0.12 * g); break; case 'heal': T(440, 440, 0.2, 0.12 * g); T(660, 660, 0.3, 0.12 * g, 'sine', 0.1); break;
      case 'finisher': H(200, 0.5, 0.4 * g, 'bandpass', 2600); T(110, 55, 0.6, 0.5 * g); break; case 'switch': T(392, 392, 0.12, 0.13 * g, 'triangle'); T(587, 587, 0.2, 0.13 * g, 'triangle', 0.09); break;
      case 'level': [523, 659, 784, 1046].forEach((f, i) => T(f, f, 0.3, 0.13 * g, 'triangle', i * 0.09)); break; case 'alarm': T(620, 620, 0.12, 0.1 * g, 'square'); T(470, 470, 0.16, 0.1 * g, 'square', 0.15); break;
      case 'splash': H(900, 0.7, 0.6 * g, 'lowpass', 200); break; case 'ui': T(700, 700, 0.05, 0.07 * g, 'triangle'); break;
    }
  }
  /** 바람·비·생성 음악. D 도리안 베이스와 플럭, 전투 때만 타악기가 들어온다. */
  update(speed: number, rain: number, fight: boolean, dt: number) {
    if (!this.ctx || this.ctx.state !== 'running') return; const c = this.ctx, k = Math.min(1, speed / 55); this.windG.gain.setTargetAtTime(k * k * 0.42, c.currentTime, 0.1); this.windF.frequency.setTargetAtTime(280 + k * 900, c.currentTime, 0.1); this.rainG.gain.setTargetAtTime(rain * 0.045, c.currentTime, 0.4);
    this.intensity += ((fight ? 1 : 0) - this.intensity) * Math.min(1, dt * 0.8); if (this.vols[1] <= 0) { this.next = c.currentTime + 0.1; return; }
    if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.12) {
      const b = this.beat++, at = this.next - c.currentTime, bar = Math.floor(b / 16), root = [73.4, 73.4, 98, 87.3][Math.floor(bar / 2) % 4], sc = [1, 1.125, 1.2, 1.333, 1.5, 1.667, 1.8, 2], h = Math.abs(Math.sin(b * 91.7 + bar * 13.1)); const I = this.intensity;
      if (b % 8 === 0 || (I > 0.4 && b % 4 === 2)) this.tone(root, root, 0.42, 0.2 + I * 0.1, 'triangle', at, this.music);
      if (b % 32 === 0) for (const r of [2, 3, 3.6]) this.tone(root * r, root * r * 1.002, 3.6, 0.035, 'sine', at, this.music);
      if (h > 0.62 - I * 0.2 && b % 2 === 0) this.tone(root * 4 * sc[Math.floor(h * 97) % 8], root * 4 * sc[Math.floor(h * 97) % 8], 0.28, 0.05, 'triangle', at, this.music);
      if (I > 0.25) { if (b % 4 === 0) this.tone(120, 42, 0.14, 0.34 * I, 'sine', at, this.music); if (b % 8 === 4) this.hiss(1700, 0.11, 0.17 * I, 'bandpass', 900, at, this.music); if (b % 2) this.hiss(7000, 0.03, 0.07 * I, 'highpass', 7000, at, this.music); }
      this.next += 60 / (I > 0.4 ? 126 : 104) / 4;
    }
  }
}
