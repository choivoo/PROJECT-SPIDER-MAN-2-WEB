// 파도 소리와 효과음. 음원 파일 없이 WebAudio 로 합성합니다.
export class Sound {
  constructor(on) { this.on = on; }

  // 브라우저는 사용자가 누른 뒤에만 소리를 허용하므로 시작 버튼에서 부릅니다
  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      try { this._build(new C()); } catch { this.ctx = null; return; }
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  _build(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.on ? .9 : 0;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);
    const n = ctx.sampleRate * 4, buf = this.noise = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const layer = (type, freq, q) => {
      const s = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = buf; s.loop = true; flt.type = type; flt.frequency.value = freq; flt.Q.value = q; g.gain.value = 0;
      s.connect(flt).connect(g).connect(this.master); s.start(0, Math.random() * 3);
      return { flt, g };
    };
    this.roar = layer('lowpass', 260, .4); this.wash = layer('bandpass', 1500, .3); this.wind = layer('bandpass', 700, 1.2);
  }

  setOn(on) { this.on = on; if (this.ctx) this.master.gain.setTargetAtTime(on ? .9 : 0, this.ctx.currentTime, .05); }
  suspend() { this.ctx?.suspend().catch(() => {}); }

  _burst(freq, secs, vol, type = 'lowpass', to = freq) {
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + secs);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + secs);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random() * 3, secs + .05);
  }

  _notes(list, gap, vol, type = 'triangle', len = .3) {
    const c = this.ctx;
    list.forEach((hz, i) => {
      const t = c.currentTime + i * gap, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = hz;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + len);
      o.connect(g).connect(this.master); o.start(t); o.stop(t + len + .02);
    });
  }

  update(g, paused) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, near = Math.max(0, Math.min(1, (4.5 - g.q) / 5)), live = paused ? 0 : 1, big = Math.min(1, g.height / 90);
    this.roar.g.gain.setTargetAtTime(live * (.35 + 1.1 * near), t, .12);
    this.roar.flt.frequency.setTargetAtTime(320 - 150 * big + 160 * near, t, .2);
    this.wash.g.gain.setTargetAtTime(live * (.03 + .13 * near), t, .12);
    this.wind.g.gain.setTargetAtTime(live * (g.air ? .22 : .05 * g.v), t, .1);
    if (g.mode === 'title') return;
    for (const e of g.events) {
      if (e.type === 'ring') { const up = 2 ** (Math.min(e.combo - 1, 9) / 12); this._notes([1047 * up, 1568 * up], .06, .16); }
      else if (e.type === 'jump') this._burst(900, .45, .35, 'bandpass', 2600);
      else if (e.type === 'land') this._burst(1800, .5, .5, 'lowpass', 300);
      else if (e.type === 'hit') { this._burst(700, .4, .9, 'lowpass', 90); this._notes([110, 82], .07, .4, 'square', .22); }
      else if (e.type === 'tube') this._notes([392, 523, 659, 784], .09, .15);
      else if (e.type === 'level') this._notes([262, 330, 392, 523], .11, .2, 'triangle', .5);
      else if (e.type === 'warn') this._notes([330, 294, 330, 294], .16, .22, 'sawtooth', .16);
      else if (e.type === 'wipeout') this._burst(1600, 3, 1.2, 'lowpass', 120);
    }
  }
}
