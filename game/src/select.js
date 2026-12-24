// Character screen: who is in the party, what each one does, and a live look at them.
import { CAST, WHO } from './cast.js'; import { MAX } from './party.js';
const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
export class Select {
  constructor(g) {
    this.g = g; this.on = false; this.cur = 'chae'; const on = (s, f) => $(s).addEventListener('click', () => { g.audio.start(); g.audio.pg = 1; g.audio.play('ui'); f(); });
    on('#bCrew', () => this.open()); on('#cClose', () => this.close()); on('#cIn2', () => this.toggle(this.cur)); on('#cLead', () => this.first(this.cur));
    $('#cList').append(...WHO.map(w => { const b = el('button', 'cc'), im = el('img'); im.src = `face-${w}.webp`; im.alt = ''; b.style.setProperty('--c', CAST[w].tint); b.append(im, el('b', '', CAST[w].name), el('span', '', CAST[w].role)); b.dataset.w = w; b.setAttribute('role', 'option'); b.addEventListener('click', () => { g.audio.play('ui'); this.show(w); }); return b; }));
    try { const L = JSON.parse(localStorage.getItem('crimson.party') || '[]'); if (Array.isArray(L)) this.want = L.filter(w => CAST[w]).slice(0, MAX); } catch {}
  }
  // free duels and co-op may use anyone; the story uses whoever has joined
  open(from = 'title') { const g = this.g; this.from = from; this.on = true; this.ids = [...g.party.ids]; $('#title').hidden = true; $('#menu').hidden = true; $('#crew').hidden = false; this.show(g.me.who); }
  may(w) { return this.from !== 'story' || this.g.party.own.includes(w); }
  async show(w) {
    const g = this.g, D = CAST[w], ok = this.may(w); this.cur = w; $('#crew').style.setProperty('--c', D.tint); $('#cEl').textContent = `${D.element} · ${D.role}`; $('#cN').textContent = D.name; $('#cT').textContent = `${D.title}. 무기는 ${D.arm}.`; const n = { b: '평타 · 강공', e: 'E', r: 'R 궁극기', p: '특성' }; $('#cS').replaceChildren(...Object.keys(n).flatMap(k => { const d = el('dd'); d.append(el('b', '', D.skills[k][0]), D.skills[k][1]); return [el('dt', '', n[k]), d]; }));
    for (const b of $('#cList').children) { b.classList.toggle('sel', b.dataset.w === w); b.classList.toggle('in', this.ids.includes(b.dataset.w)); b.classList.toggle('off', !this.may(b.dataset.w)); b.setAttribute('aria-selected', b.dataset.w === w); } this.buttons(); $('#cNote').textContent = ok ? '불러오는 중' : '아직 만나지 못했다';
    if (this.from === 'title') { const t = this.tok = (this.tok ?? 0) + 1; try { const p = await g.party.load(w); if (t !== this.tok || !this.on) return; g.party.put(p); p.dead = false; p.reset(); p.pos.set(0, 0, 0); p.yaw = 0; p.play(w === 'chae' ? 'open_' : 'win', { silent: 1 }); $('#cNote').textContent = ''; } catch { $('#cNote').textContent = '모델을 받지 못했다. 연결을 확인하고 다시 눌러 주세요.'; } } else if (ok) $('#cNote').textContent = '';
  }
  buttons() { const w = this.cur, i = this.ids.indexOf(w), ok = this.may(w); $('#cIn2').textContent = i >= 0 ? '편성에서 뺀다' : '편성에 넣는다'; $('#cIn2').disabled = !ok || i >= 0 && this.ids.length === 1; $('#cLead').textContent = i === 0 ? '선봉' : '선봉으로 세운다'; $('#cLead').disabled = !ok || i === 0; for (const b of $('#cList').children) { const n = this.ids.indexOf(b.dataset.w); b.dataset.n = n >= 0 ? n + 1 : ''; b.classList.toggle('in', n >= 0); } }
  toggle(w) { const i = this.ids.indexOf(w); if (i >= 0) this.ids.splice(i, 1); else { if (this.ids.length >= MAX) this.ids.pop(); this.ids.push(w); } this.buttons(); }
  first(w) { this.ids = [w, ...this.ids.filter(q => q !== w)].slice(0, MAX); this.buttons(); }
  async close() { const g = this.g; $('#cNote').textContent = '준비하는 중'; try { await g.party.set(this.ids); } catch { $('#cNote').textContent = '모델을 받지 못했다. 연결을 확인하고 다시 눌러 주세요.'; return; } this.on = false; this.tok = (this.tok ?? 0) + 1; $('#crew').hidden = true; if (this.from === 'title') { try { localStorage.setItem('crimson.party', JSON.stringify(this.ids)); } catch {} g.toTitle(); } else { this.g.story.crew?.(); $('#menu').hidden = false; } }
}
