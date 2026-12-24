// Levels, skills, traits, equipment and materials.  Everything is kept in the save; this file only knows the rules.
import { CAST, WHO } from './cast.js';
export const LV = 40, SK = 6, UP = 10;
export const MATS = { dust: ['잔향 가루', '쓰러진 잔향이 남기는 먼지. 어디에나 쓰인다'], red: ['심홍 조각', '거꾸로 매달린 도시의 벽에서 떨어진 조각'], leaf: ['천 년 잎', '기록의 숲에서 줍는, 글씨가 비치는 잎'], oil: ['검은 기름', '바다 밑 기계가 흘린 기름'], star: ['별 조각', '하늘 쪽으로 떨어지다 멈춘 돌'], core: ['봉인핵', '커다란 잔향의 심장. 장비를 끝까지 벼릴 때 쓴다'] };
export const HOME = { A: 'red', B: 'leaf', C: 'oil', D: 'star' };
export const SETS = {
  lamp: ['등불지기', 'red', { hp: .12 }, '체력 12% 증가', { regen: .004 }, '매초 체력 0.4% 회복'], clock: ['멈춘 시각', 'red', { cdr: .10 }, 'E 대기 시간 10% 감소', { eye: .25 }, '간파한 뒤 5초 동안 피해 25% 증가'],
  leaf: ['되울림', 'leaf', { crit: .08 }, '치명 확률 8% 증가', { critD: .30 }, '치명 피해 30% 증가'], tide: ['깊은 물', 'oil', { armor: .08 }, '받는 피해 8% 감소', { low: .22 }, '체력이 절반보다 낮으면 받는 피해 22% 감소'],
  gear: ['쉬지 않는 톱니', 'oil', { stag: .20 }, '강인도 깎기 20% 증가', { chain: .35 }, '연계 피해 35% 증가'], dawn: ['여명', 'star', { en: .15 }, '기운 15% 더 얻음', { reso: .50 }, '공명 피해 50% 증가'],
};
const SLOT = { a: ['매듭', { hp: .10 }], b: ['방울', { crit: .035 }], c: ['부적', { pow: .07 }] }; export const SLOTS = { w: '무기', a: '매듭', b: '방울', c: '부적' };
// [name, attack, extra, line]
export const WEAPONS = {
  chae1: ['낡은 열쇠창', .0, {}, '처음부터 들고 있던 창. 누구 것이었는지는 모른다'], chae2: ['등지기의 열쇠창', .16, { hp: .06 }, '창끝에 작은 등불이 달렸다'], chae3: ['잠긴 밤의 열쇠창', .30, { critD: .20 }, '펴면 그날 밤의 소리가 난다'],
  yurian1: ['낡은 회중시계', .0, {}, '다섯 시에서 멈춰 있다'], yurian2: ['열세 번째 바늘', .16, { cdr: .06 }, '없는 시각을 가리킨다'], yurian3: ['거꾸로 가는 시계', .30, { en: .12 }, '감을수록 느려진다'],
  ria1: ['나뭇결 쌍검', .0, {}, '숲이 빚은 칼'], ria2: ['사서의 책갈피', .16, { crit: .05 }, '얇고, 끝이 없다'], ria3: ['뿌리 사슴의 뿔', .30, { crit: .08 }, '아직 자라고 있다'],
  kaela1: ['녹슨 닻칼', .0, {}, '배보다 오래된 칼'], kaela2: ['성녀의 닻', .16, { armor: .05 }, '물속에서 더 가볍다'], kaela3: ['고래 갈비', .30, { hp: .12 }, '휘두르면 노래가 난다'],
  theon1: ['정비용 장갑', .0, {}, '꿈꾸기 전부터 끼고 있던 장갑'], theon2: ['꿈의 피스톤', .16, { stag: .12 }, '심장과 같은 박자로 뛴다'], theon3: ['폭풍 기중기의 손', .30, { stag: .20 }, '번개를 쥘 수 있다'],
  serein1: ['수정 가지', .0, {}, '빛이 조금 샌다'], serein2: ['판결의 지팡이', .16, { en: .08 }, '더는 아무도 재지 않는다'], serein3: ['유리 거미의 눈', .30, { reso: .25 }, '여덟 번 갈라진 빛'],
};
export const REWARD = { keeper: ['chae2', 2], toller: ['yurian2', 2], librarian: ['ria2', 2], saint: ['kaela2', 2], dreamer: ['theon2', 2], judge: ['serein2', 2], mirror: ['chae3', 3], lock: ['dawn_c', 4], general: ['yurian3', 3], weeper: ['clock_a', 4], deer: ['ria3', 3], spider: ['serein3', 3], whale: ['kaela3', 3], crane: ['theon3', 3] };
export const TRAITS = [
  ['edge', 1, '날 선 손', '공격력 8% 증가', { pow: .08 }], ['breath', 1, '질긴 숨', '체력 10% 증가', { hp: .10 }], ['wrist', 1, '빠른 손목', 'E 대기 시간 8% 감소', { cdr: .08 }],
  ['deep', 2, '깊은 울림', '기운을 12% 더 얻는다', { en: .12 }], ['eye', 2, '끝을 보는 눈', '치명 확률 6% 증가', { crit: .06 }], ['crack', 2, '틈을 여는 법', '강인도를 15% 더 깎는다', { stag: .15 }],
  ['lamp', 3, '마지막 등불', '쓰러질 공격을 한 번 버틴다. 90초마다 다시 켜진다', { last: 1 }], ['ring', 3, '공명체', '공명 피해 25% 증가', { reso: .25 }], ['mark', 3, '깊은 새김', '큰 공격이 새기는 표식이 하나 늘어난다', { mark: 1 }],
];
const need = l => 120 + 55 * l; // from level l to the next
export const gearName = g => WEAPONS[g.id]?.[0] ?? `${SETS[g.id.split('_')[0]][0]}의 ${SLOT[g.id.split('_')[1]][0]}`;
export const slotOf = id => WEAPONS[id] ? 'w' : id.split('_')[1];
export const gearLine = g => { const m = gearStat(g); return Object.entries(m).filter(([, v]) => v).map(([k, v]) => `${{ pow: '공격력', hp: '체력', crit: '치명 확률', critD: '치명 피해', cdr: 'E 대기 시간 감소', armor: '받는 피해 감소', en: '기운', reso: '공명 피해', stag: '강인도 깎기' }[k]} +${(v * 100).toFixed(1).replace(/\.0$/, '')}%`).join(', '); };
export function gearStat(g) { const u = 1 + .12 * g.u, W = WEAPONS[g.id]; if (W) return { pow: (.04 + W[1]) * u, ...W[2] }; const [, s] = g.id.split('_'), [k, v] = Object.entries(SLOT[s][1])[0]; return { [k]: v * (.55 + .45 * g.r) * u }; }
export class Growth {
  constructor(g) { this.g = g; this.s = null; }
  open(s) { this.s = s; for (const w of s.own) this.man(w); this.tune(); }
  close() { this.s = null; for (const w in this.g.party.men) { const p = this.g.party.men[w]; p.maxHp = 0; p.shield = 0; } this.tune(); }
  tune() { this.g.party.tuneAll(); }
  man(w) { const m = this.s.grow[w] ??= {}; m.lv = Math.min(LV, Math.max(1, m.lv | 0 || this.start())); m.xp ??= 0; if (!Array.isArray(m.sk) || m.sk.length !== 3) m.sk = [1, 1, 1]; if (!Array.isArray(m.tr)) m.tr = []; m.eq ??= {}; if (!m.eq.w) { const id = w + '1'; let g = this.gear.find(q => q.id === id); if (!g) g = this.item(id, 1, true); m.eq.w = g.n; } return m; }
  // somebody who joins late does not start as a beginner
  start() { const L = Object.values(this.s.grow).map(m => m.lv ?? 1); return L.length ? Math.max(1, Math.max(...L) - 1) : 1; }
  get gear() { return this.s.bag.gear; } get mat() { return this.s.bag.mat; }
  by(n) { return this.gear.find(g => g.n === n); }
  wearer(n) { for (const w in this.s.grow) for (const k in this.s.grow[w].eq ?? {}) if (this.s.grow[w].eq[k] === n) return w; return null; }
  // ---- numbers
  stats(w) {
    const D = CAST[w], o = { hp: 0, pow: 0, crit: 0, critD: 0, cdr: 0, armor: 0, regen: 0, en: 0, reso: 0, stag: 0, chain: 0, eye: 0, low: 0, last: 0, mark: 0 }; if (!this.s || !D) return { hp: D.hp, pow: D.atk ?? 1, armor: D.armor ?? 1, crit: .18, critD: 1.6, cdr: 1, regen: 0, set: {}, x: o, sk: [1, 1, 1] };
    const m = this.man(w), add = q => { for (const k in q) o[k] = (o[k] ?? 0) + q[k]; }; const n = {}; for (const k in m.eq) { const g = this.by(m.eq[k]); if (!g) continue; add(gearStat(g)); const t = g.id.split('_')[0]; if (SETS[t]) n[t] = (n[t] ?? 0) + 1; } for (const t in n) { if (n[t] >= 2) add(SETS[t][2]); if (n[t] >= 3) add(SETS[t][4]); } for (const t of TRAITS) if (m.tr.includes(t[0])) add(t[4]);
    const L = m.lv - 1, sh = Math.floor(this.s.frags.length / 3) * 900; return { hp: Math.round(D.hp * (1 + .035 * L) * (1 + o.hp) + sh), pow: (D.atk ?? 1) * (1 + .04 * L) * (1 + o.pow - (.04)), armor: (D.armor ?? 1) * (1 - Math.min(.4, o.armor)), crit: .18 + o.crit, critD: 1.6 + o.critD, cdr: 1 - Math.min(.4, o.cdr), regen: o.regen, set: n, x: o, sk: m.sk.map(v => 1 + .09 * (v - 1)) };
  }
  // ---- gaining
  xp(n) { if (!this.s) return; n = Math.round(n * (1 + .35 * ((this.s.main?.ch ?? this.s.ch) - 1))); let up = null; for (const w of this.s.own) { const m = this.man(w), k = this.s.party.includes(w) ? 1 : .7; if (m.lv >= LV) continue; m.xp += n * k; while (m.lv < LV && m.xp >= need(m.lv)) { m.xp -= need(m.lv); m.lv++; if (w === this.g.me.who || !up) up = [w, m.lv]; } } if (up) { this.tune(); const g = this.g, p = g.me; for (const q of g.party.alive) q.hp = Math.min(q.maxHp, q.hp + q.maxHp * .25); g.vfx.beam(p.pos, 1.1, 5, .7, p.col); g.vfx.ring(p.at(0, .1, 0), 2.6, .6, p.col); g.audio.play('shard'); g.hud.toast(`레벨 ${this.man(up[0] === p.who ? p.who : up[0]).lv}`); } }
  give(k, n = 1, quiet) { if (!this.s || !MATS[k]) return; this.mat[k] = (this.mat[k] ?? 0) + n; if (!quiet) this.g.story.note(`${MATS[k][0]} ${n}`); }
  item(id, r = 1, quiet) { const g = { n: (this.s.bag.next = (this.s.bag.next ?? 0) + 1), id, r, u: 0 }; this.gear.push(g); if (!quiet) this.g.story.note(gearName(g), 1); return g; }
  // something has fallen
  reward(b) { if (!this.s) return; const boss = b.kind && REWARD[b.kind], e = b.o?.elite, h = HOME[this.g.town.id] ?? 'red'; this.xp(boss ? 900 : e ? 260 : 24); this.give('dust', boss ? 20 : e ? 8 : 1 + (Math.random() < .5), true); if (!boss && Math.random() < (e ? 1 : .28)) this.give(h, e ? 4 : 1, true); if (boss) { this.give(h, 6, true); const first = !this.s.slain[b.kind]; this.s.slain[b.kind] = (this.s.slain[b.kind] ?? 0) + 1; this.give('core', first ? 2 : 1); if (first) this.item(...boss); } }
  // thanks for a favour
  favour(q) { const r = q.prize ?? {}; for (const k in r) if (MATS[k]) this.give(k, r[k]); if (r.item) this.item(r.item, r.r ?? 3); this.xp(r.xp ?? 300); this.g.audio.play('shard'); this.g.hud.toast(`${q.name}, 마침`); }
  // materials that come with the end of a chapter, once
  gift(ch) { const k = 'ch' + ch; if (this.s.got.includes(k)) return; this.s.got.push(k); this.give('dust', 20 + ch * 4, true); this.give('core', 1, true); this.item(Object.keys(SETS)[(ch - 1) % 6] + '_' + 'abc'[(ch - 1) % 3], Math.min(3, 1 + (ch >> 1)), true); }
  // ---- spending.  can: what is still missing, or null
  lack(cost) { for (const k in cost) if ((this.mat[k] ?? 0) < cost[k]) return k; return null; }
  pay(cost) { if (this.lack(cost)) return false; for (const k in cost) this.mat[k] -= cost[k]; return true; }
  skCost(w, i) { const l = this.man(w).sk[i]; if (l >= SK) return null; const h = Object.values(HOME)[Math.min(3, l >> 1)]; return { dust: 6 + 8 * l, [h]: 2 + 2 * l, ...(l >= 4 ? { core: l - 3 } : {}) }; }
  skill(w, i) { const c = this.skCost(w, i); if (!c || !this.pay(c)) return false; this.man(w).sk[i]++; this.done(); return true; }
  upCost(g) { if (g.u >= UP) return null; const t = SETS[g.id.split('_')[0]], h = t ? t[1] : 'red'; return { dust: 4 + g.u * 4, ...(g.u >= 3 ? { [h]: g.u - 1 } : {}), ...(g.u >= 7 ? { core: g.u - 6 } : {}) }; }
  upgrade(n) { const g = this.by(n), c = g && this.upCost(g); if (!c || !this.pay(c)) return false; g.u++; this.done(); return true; }
  points(w) { const m = this.man(w); return Math.floor(m.lv / 4) - m.tr.length; }
  mayTrait(w, id) { const m = this.man(w), T = TRAITS.find(t => t[0] === id); return !!T && !m.tr.includes(id) && this.points(w) > 0 && (T[1] === 1 || m.tr.filter(q => TRAITS.find(t => t[0] === q)[1] === T[1] - 1).length >= 1); }
  trait(w, id) { if (!this.mayTrait(w, id)) return false; this.man(w).tr.push(id); this.done(); return true; }
  retrait(w) { this.man(w).tr = []; this.done(); }
  equip(w, n) { const g = this.by(n); if (!g) return false; const k = slotOf(g.id); if (k === 'w' && g.id.slice(0, -1) !== w) return false; const o = this.wearer(n); if (o === w) return true; const m = this.man(w); if (o) this.s.grow[o].eq[k] = undefined; m.eq[k] = n; this.done(); return true; }
  strip(w, k) { if (k === 'w') return false; delete this.man(w).eq[k]; this.done(); return true; }
  recipes() { return Object.keys(SETS).flatMap(t => ['a', 'b', 'c'].map(k => ({ id: t + '_' + k, r: 2, cost: { dust: 16, [SETS[t][1]]: 8, core: 1 } }))); }
  craft(id) { const r = this.recipes().find(q => q.id === id); if (!r || this.gear.length > 90 || !this.pay(r.cost)) return false; this.item(r.id, r.r); this.done(); return true; }
  melt(n) { const g = this.by(n); if (!g || this.wearer(n) || /1$/.test(g.id)) return false; this.s.bag.gear = this.gear.filter(q => q !== g); this.give('dust', 6 + g.r * 4 + g.u * 5, true); this.done(); return true; }
  done() { this.tune(); this.g.story.on && this.g.story.save(); }
  frac(w) { const m = this.man(w); return m.lv >= LV ? 1 : m.xp / need(m.lv); }
}
export { WHO };
