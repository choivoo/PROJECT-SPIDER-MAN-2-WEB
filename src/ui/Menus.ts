import type { Game } from '../engine/Game';
import { HEROES, type HeroId } from '../characters/heroes';
import { SKILLS } from '../combat/skills';
import { DIFFICULTY } from '../combat/data';
import { ABILITIES } from '../abilities/AbilitySystem';
import { GADGETS } from '../combat/CombatSystem';
import { MISSIONS } from '../missions/data';
import { settingsStore, type Settings } from '../core/profile';
import { SLOTS, type Slot } from '../save/SaveManager';
import { ICON } from './icons';
import { MAP_HALF, MAP_PX, toMap } from './MapImage';
import { V } from '../core/math';
import { DISTRICT_NAME, blockCoord } from '../city/types';

type Tab = 'map' | 'missions' | 'skills' | 'suits' | 'save' | 'settings' | 'controls';
const TABS: [Tab, string][] = [['map', '지도'], ['missions', '임무'], ['skills', '기술'], ['suits', '슈트'], ['save', '저장'], ['settings', '설정'], ['controls', '조작']];
const SLOT_NAME: Record<Slot, string> = { auto: '자동 저장', slot1: '저장 1', slot2: '저장 2', slot3: '저장 3' };
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export class Menus {
  screen: 'title' | 'pause' | 'photo' | 'none' = 'none'; private tab: Tab = 'map'; private fromTitle = false;
  constructor(readonly root: HTMLElement, private g: Game) {}
  close() { this.screen = 'none'; this.root.replaceChildren(); }
  async title() {
    this.screen = 'title'; const last = await this.g.saves.latest(); if (this.screen !== 'title') return;
    this.root.innerHTML = `<section class="title"><h1>테더라인</h1><h2>미르항</h2><p>크레인 불빛 아래, 줄 하나로 도시를 건넌다. 무게를 다루는 도하와 소리를 모으는 라온의 이야기.</p><nav>${last ? '<button data-k="cont" class="pri">이어하기</button>' : ''}<button data-k="new" ${last ? '' : 'class="pri"'}>새 게임</button><button data-k="load">불러오기</button><button data-k="set">설정</button><button data-k="full">전체 화면</button><button data-k="quit">종료</button></nav><small>이 브라우저 저장 방식: ${this.g.saves.backend}. 렌더러: ${this.g.backendName}</small></section>`;
    this.on({ cont: () => last && this.g.startWith(last), new: () => (last ? this.confirm('새 게임을 시작할까요? 자동 저장은 새 진행으로 덮어씁니다. 수동 저장은 그대로 남습니다.', '시작', () => this.g.newGame()) : this.g.newGame()), load: () => this.open('save', true), set: () => this.open('settings', true), full: () => this.g.fullscreen(), quit: () => this.confirm('게임을 끝낼까요? 진행 상황은 저장되어 있습니다.', '종료', () => { window.close(); this.root.innerHTML = '<div class="dlg"><div><h3>저장을 마쳤습니다</h3><p>이제 이 탭을 닫아도 됩니다.</p><div class="r"><button class="btn" data-k="back">처음 화면으로</button></div></div></div>'; this.on({ back: () => this.title() }); }) });
  }
  private on(m: Record<string, (el: HTMLElement) => void>, host: HTMLElement = this.root) { host.querySelectorAll<HTMLElement>('[data-k]').forEach((b) => { const f = m[b.dataset.k!]; if (f) b.onclick = () => { this.g.audio.unlock(); this.g.audio.play('ui'); f(b); }; }); }
  confirm(text: string, yes: string, f: () => void) { const d = document.createElement('div'); d.className = 'dlg'; d.innerHTML = `<div role="dialog" aria-modal="true"><p></p><div class="r"><button class="btn alt" data-k="no">취소</button><button class="btn" data-k="yes">${yes}</button></div></div>`; d.querySelector('p')!.textContent = text; this.root.append(d); this.on({ no: () => d.remove(), yes: () => { d.remove(); f(); } }, d); (d.querySelector('[data-k=yes]') as HTMLElement).focus(); }
  open(tab: Tab = this.tab, fromTitle = false) {
    this.tab = tab; this.fromTitle = fromTitle; this.screen = 'pause'; const tabs = fromTitle ? TABS.filter(([t]) => t === 'save' || t === 'settings' || t === 'controls') : TABS;
    this.root.innerHTML = `<section class="panel"><div class="tabs" role="tablist">${tabs.map(([t, n]) => `<button role="tab" data-k="tab" data-t="${t}" aria-selected="${t === tab}">${n}</button>`).join('')}<button class="x" data-k="x">${fromTitle ? '뒤로' : '계속하기'}</button></div><div class="body"></div></section>`;
    this.on({ tab: (e) => this.open(e.dataset.t as Tab, fromTitle), x: () => this.back() }); this.render();
  }
  back() { if (this.screen === 'photo') { this.g.exitPhoto(); return; } if (this.fromTitle) { this.fromTitle = false; void this.title(); } else this.g.resume(); }
  private render() { const b = this.root.querySelector<HTMLElement>('.body')!; b.scrollTop = 0; ({ map: () => this.map(b), missions: () => this.missions(b), skills: () => this.skills(b), suits: () => this.suits(b), save: () => void this.save(b), settings: () => this.settings(b), controls: () => this.controls(b) })[this.tab](); }

  private map(b: HTMLElement) {
    b.innerHTML = `<p>지도를 누르면 길잡이 깃발을 꽂는다. 바람길(하늘색 원)에서는 활공만으로 솟아오른다.</p><div class="mapw"><canvas width="${MAP_PX}" height="${MAP_PX}"></canvas></div>`; const c = b.querySelector('canvas')!, g = c.getContext('2d')!, w = this.g.world;
    const draw = () => {
      g.drawImage(this.g.mapImage, 0, 0); g.textAlign = 'center'; g.font = '400 25px "Black Han Sans",sans-serif'; const label = (t: string, i: number, j: number) => { const x = toMap(blockCoord(i)), y = toMap(blockCoord(j)); g.lineWidth = 6; g.strokeStyle = '#0a2627'; g.strokeText(t, x, y); g.fillStyle = '#f3ead8'; g.fillText(t, x, y); };
      label(DISTRICT_NAME.downtown, 8, 12); label(DISTRICT_NAME.residential, 2, 2); label(DISTRICT_NAME.residential, 1, 12); label(DISTRICT_NAME.industrial, 12, 2); label(DISTRICT_NAME.midtown, 12, 8); label(DISTRICT_NAME.park, 7, 9); label(DISTRICT_NAME.harbor, 6, 15); label(DISTRICT_NAME.river, 8, 5);
      for (const t of w.city.winds) { g.beginPath(); g.arc(toMap(t.x), toMap(t.z), 13, 0, 7); g.strokeStyle = '#4fc3d0'; g.lineWidth = 6; g.stroke(); }
      const dot = (x: number, z: number, col: string, r = 13) => { g.beginPath(); g.arc(toMap(x), toMap(z), r, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 4; g.strokeStyle = '#0a2627'; g.stroke(); };
      for (const m of w.missions.markers()) dot(m.at.x, m.at.z, m.kind === 'main' || m.kind === 'goal' ? '#f08a35' : m.kind === 'crime' ? '#ff6b4a' : '#8fd6c4'); if (this.g.hud.waypoint) dot(this.g.hud.waypoint.x, this.g.hud.waypoint.z, '#fff', 10);
      const h = w.hero; g.save(); g.translate(toMap(h.pos.x), toMap(h.pos.z)); g.rotate(Math.PI - h.yaw); g.beginPath(); g.moveTo(0, -22); g.lineTo(14, 15); g.lineTo(-14, 15); g.closePath(); g.fillStyle = '#f3ead8'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#0a2627'; g.stroke(); g.restore();
    }; draw(); c.onclick = (e) => { const r = c.getBoundingClientRect(), k = MAP_HALF * 2 / r.width; this.g.hud.waypoint = V((e.clientX - r.left) * k - MAP_HALF, 0, (e.clientY - r.top) * k - MAP_HALF); draw(); };
  }
  private missions(b: HTMLElement) {
    const w = this.g.world, act = w.missions.active, av = new Set(w.missions.available().map((m) => m.id)), done = w.profile.done;
    const list = (k: 'main' | 'side') => MISSIONS.filter((m) => m.kind === k).map((m) => { const d = done[m.id], open = av.has(m.id); return `<div class="sk ${d ? 'own' : open ? '' : 'lock'}"><b>${m.name}</b><span>${m.desc} ${d ? `완료 ${d}회` : open ? '시작 가능' : '앞선 임무를 먼저 끝내야 한다'}</span>${d || open ? `<div style="margin-top:7px"><button class="btn ${d ? 'alt' : ''}" data-k="go" data-id="${m.id}">${d ? '다시 하기' : '바로 시작'}</button></div>` : ''}</div>`; }).join(''); const s = w.profile.stats;
    b.innerHTML = `${act ? `<div class="row"><b>진행 중: ${act.name}</b><span><button class="btn" data-k="retry">체크포인트부터</button> <button class="btn warnb" data-k="quit">포기</button></span></div><br>` : ''}<div class="cols"><div><h3>메인 임무</h3>${list('main')}</div><div><h3>사이드 임무</h3>${list('side')}</div><div><h3>기록</h3><div class="row"><span>해결한 범죄</span><b>${s.crimes}</b></div><div class="row"><span>쓰러뜨린 적</span><b>${s.enemies}</b></div><div class="row"><span>스윙 횟수</span><b>${s.swings}</b></div><div class="row"><span>이동 거리</span><b>${(s.distance / 1000).toFixed(1)}km</b></div><div class="row"><span>플레이 시간</span><b>${Math.floor(w.profile.playtime / 60)}분</b></div></div></div>`;
    this.on({ go: (e) => { const d = w.missions.byId(e.dataset.id!)!; const go = () => { this.g.resume(); w.missions.start(d); w.hero.teleport(w.clearSpot(w.missions.place(d.at), 5)); this.g.rig.reset(); }; if (act) this.confirm('진행 중인 임무를 그만두고 이동할까요?', '이동', go); else go(); }, retry: () => { this.g.resume(); w.missions.retry(); }, quit: () => { w.missions.abandon(); this.g.resume(); } }, b);
  }
  private skills(b: HTMLElement) {
    const p = this.g.world.profile, tree = (t: 'common' | HeroId, n: string) => `<div><h3>${n}</h3>${SKILLS.filter((s) => s.tree === t).map((s) => { const own = p.skills[s.id], ok = !s.req || p.skills[s.req]; return `<button class="sk ${own ? 'own' : ok ? '' : 'lock'}" data-k="buy" data-id="${s.id}"><b>${s.name} ${own ? '(습득)' : `(${s.cost}점)`}</b><span>${s.desc}${ok ? '' : `. 먼저 필요: ${SKILLS.find((r) => r.id === s.req)!.name}`}</span></button>`; }).join('')}</div>`;
    b.innerHTML = `<h3>남은 기술 점수 ${p.points}</h3><div class="cols">${tree('doha', '도하: 무게')}${tree('raon', '라온: 소리')}${tree('common', '공통')}</div>`;
    this.on({ buy: (e) => { const s = SKILLS.find((x) => x.id === e.dataset.id)!; if (p.skills[s.id] || (s.req && !p.skills[s.req]) || p.points < s.cost) return; p.points -= s.cost; p.skills[s.id] = true; this.g.world.refreshMods(); this.g.audio.play('level'); const y = b.scrollTop; this.skills(b); b.scrollTop = y; } }, b);
  }
  private suits(b: HTMLElement) {
    const p = this.g.world.profile; b.innerHTML = `<div class="cols">${(['doha', 'raon'] as HeroId[]).map((h) => `<div><h3>${HEROES[h].name}, ${HEROES[h].code}</h3><p>${HEROES[h].desc}</p>${HEROES[h].suits.map((s, i) => `<button class="suit ${p.suit[h] === i ? 'sel' : ''} ${p.level < s.level ? 'lock' : ''}" data-k="suit" data-h="${h}" data-i="${i}"><i class="sw">${[0, 1, 2, 6].map((c) => `<i style="background:${hex(s.colors[c])}"></i>`).join('')}</i><div><b>${s.name}</b><br><span>${p.level < s.level ? `레벨 ${s.level}에 열림` : s.desc}</span></div></button>`).join('')}<div class="row"><label for="ac-${h}">포인트 색</label><span><input type="color" id="ac-${h}" data-h="${h}" value="${hex(p.accent[h] ?? HEROES[h].suits[p.suit[h]].colors[2])}"> <button class="btn alt" data-k="rst" data-h="${h}">기본색</button></span></div></div>`).join('')}</div>`;
    const upd = () => { this.g.refreshSuits(); const y = b.scrollTop; this.suits(b); b.scrollTop = y; }; this.on({ suit: (e) => { const h = e.dataset.h as HeroId, i = +e.dataset.i!; if (p.level < HEROES[h].suits[i].level) return; p.suit[h] = i; upd(); }, rst: (e) => { p.accent[e.dataset.h as HeroId] = null; upd(); } }, b); b.querySelectorAll<HTMLInputElement>('input[type=color]').forEach((c) => (c.onchange = () => { p.accent[c.dataset.h as HeroId] = parseInt(c.value.slice(1), 16); this.g.refreshSuits(); }));
  }
  private async save(b: HTMLElement) {
    const data = await Promise.all(SLOTS.map((s) => this.g.saves.load(s))); if (this.tab !== 'save') return;
    b.innerHTML = `<h3>저장과 불러오기</h3>${SLOTS.map((s, i) => { const p = data[i]; return `<div class="row"><span><b>${SLOT_NAME[s]}</b><br>${p ? `레벨 ${p.level} ${HEROES[p.hero].name}, 메인 ${MISSIONS.filter((m) => m.kind === 'main' && p.done[m.id]).length}/4, ${new Date(p.savedAt).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })}` : '비어 있음'}</span><span>${!this.fromTitle && s !== 'auto' ? `<button class="btn" data-k="sv" data-s="${s}">저장</button> ` : ''}${p ? `<button class="btn alt" data-k="ld" data-s="${s}">불러오기</button>` : ''}</span></div>`; }).join('')}${this.fromTitle ? '' : '<br><button class="btn warnb" data-k="title">저장하고 처음 화면으로</button>'}`;
    this.on({ sv: async (e) => { const ok = await this.g.saves.save(e.dataset.s as Slot, this.g.world.profile); this.g.hud.toast(ok ? '저장했다' : '저장하지 못했다. 브라우저 저장 공간을 확인해 달라.', ok ? 'good' : 'bad'); void this.save(b); }, ld: async (e) => { const p = await this.g.saves.load(e.dataset.s as Slot); if (p) this.g.startWith(p); }, title: async () => { await this.g.autosave(); this.g.toTitle(); } }, b);
  }
  private settings(b: HTMLElement) {
    const s = settingsStore.getState(), sel = (k: keyof Settings, n: string, o: [string | number, string][]) => `<div class="row"><label for="s-${k}">${n}</label><select id="s-${k}" data-s="${k}">${o.map(([v, t]) => `<option value="${v}" ${String(s[k]) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`, rng = (k: keyof Settings, n: string, a: number, z: number, st: number) => `<div class="row"><label for="s-${k}">${n}</label><input type="range" id="s-${k}" data-s="${k}" min="${a}" max="${z}" step="${st}" value="${s[k]}"></div>`, chk = (k: keyof Settings, n: string) => `<div class="row"><label for="s-${k}">${n}</label><input type="checkbox" id="s-${k}" data-s="${k}" ${s[k] ? 'checked' : ''}></div>`;
    b.innerHTML = `<div class="cols"><div><h3>게임</h3>${sel('difficulty', '난이도', Object.entries(DIFFICULTY).map(([k, v]) => [k, v.name]))}${chk('autoChain', '스윙 버튼을 누르고 있으면 자동으로 이어 걸기')}${sel('weather', '날씨', [['auto', '자동'], ['clear', '맑음'], ['rain', '비'], ['fog', '안개']])}${chk('timeFlow', '시간 흐름')}</div><div><h3>그래픽</h3>${sel('quality', '품질', [['auto', '자동'], ['low', '낮음'], ['medium', '보통'], ['high', '높음'], ['ultra', '최고']])}${sel('renderer', '그래픽 장치 (다음 실행부터)', [['auto', '자동 (WebGPU 우선)'], ['webgl', '호환 (WebGL2)']])}${sel('fpsCap', '프레임 제한', [[0, '제한 없음'], [30, '30 (배터리 절약)'], [60, '60']])}${rng('fov', '시야각', 50, 85, 1)}</div><div><h3>소리</h3>${rng('master', '전체', 0, 1, 0.05)}${rng('music', '음악', 0, 1, 0.05)}${rng('sfx', '효과음', 0, 1, 0.05)}</div><div><h3>조작과 접근성</h3>${rng('sens', '시점 감도', 0.3, 2.5, 0.1)}${chk('invertY', '상하 반전')}${rng('shake', '카메라 흔들림', 0, 1, 0.1)}${chk('flashes', '화면 번쩍임과 속도선')}${rng('subtitle', '자막 크기', 0.8, 1.6, 0.1)}${chk('vibration', '터치 진동')}</div></div>`;
    b.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-s]').forEach((e) => (e.oninput = () => { const k = e.dataset.s as keyof Settings, cur = settingsStore.getState()[k]; const v = typeof cur === 'boolean' ? (e as HTMLInputElement).checked : typeof cur === 'number' ? Number(e.value) : e.value; settingsStore.setState({ [k]: v } as Partial<Settings>); }));
  }
  private controls(b: HTMLElement) {
    const k = (r: [string, string][]) => `<div class="keys">${r.map(([a, t]) => `<kbd>${a}</kbd><span>${t}</span>`).join('')}</div>`, ab = (h: HeroId) => ABILITIES[h].map((a, i) => `<div class="sk"><b>${i + 1}. ${a.name}</b><span>${a.desc}</span></div>`).join('');
    b.innerHTML = `<div class="cols"><div><h3>이동</h3>${k([['WASD', '이동'], ['마우스', '시점'], ['Space', '점프, 벽에서 도약'], ['Shift', '달리기, 공중에서 누르고 있으면 스윙'], ['E', '테더 집. 도착 직후 Space 로 포인트 런치'], ['G', '활공 날개 펴기와 접기'], ['C', '공중 급강하, 벽·천장 붙기와 떼기'], ['V', '공중에서 곡예']])}</div><div><h3>전투</h3>${k([['왼쪽 클릭', '공격 콤보'], ['V', '띄우기, 공중에서는 내려찍기'], ['오른쪽 클릭', '테더 묶기'], ['R', '당기기, 상자 던지기'], ['Q', '회피. 고리가 희게 변할 때면 완벽 회피'], ['F', '패링, 조사, 임무 시작'], ['X', '필살기 (집중 50)'], ['H', '회복 (집중 25)'], ['1~4', '고유 능력'], ['T / Y', '도구 사용과 교체, 라온은 은신'], ['Tab', '히어로 교대']])}</div><div><h3>게임패드</h3>${k([['RT', '스윙, 달리기'], ['A / B', '점프 / 회피'], ['X / Y', '공격 / 패링'], ['LB / RB', '묶기 / 집'], ['LB+ABXY', '능력 1~4'], ['RB+Y', '띄우기'], ['LT', '당기기'], ['L3 / R3', '활공 / 필살기'], ['십자키', '회복, 교대, 급강하, 도구']])}<br>${k([['M / P', '지도 / 포토 모드'], ['Esc', '일시정지'], ['F3', '개발자 정보']])}</div><div><h3>도하의 능력</h3>${ab('doha')}${Object.values(GADGETS).map((g) => `<div class="sk"><b>도구: ${g.name}</b><span>${g.desc}</span></div>`).join('')}</div><div><h3>라온의 능력</h3>${ab('raon')}</div></div>`;
  }
  photo() {
    this.screen = 'photo'; this.root.innerHTML = `<div class="photo"><label>화각<input type="range" data-p="fov" min="18" max="95" value="50"></label><label>기울기<input type="range" data-p="roll" min="-0.6" max="0.6" step="0.02" value="0"></label><label>시각<input type="range" data-p="time" min="0" max="23.9" step="0.1" value="${this.g.world.profile.time}"></label><button class="btn" data-k="shot">촬영</button><button class="btn alt" data-k="x">나가기</button></div>`;
    this.root.querySelectorAll<HTMLInputElement>('[data-p]').forEach((e) => (e.oninput = () => { const p = this.g.rig.photo; if (!p) return; if (e.dataset.p === 'time') this.g.world.profile.time = +e.value; else (p as any)[e.dataset.p!] = +e.value; })); this.on({ shot: () => this.g.capture(), x: () => this.g.exitPhoto() });
  }
  shot(url: string) { const d = document.createElement('div'); d.className = 'shot'; d.innerHTML = '<img alt="촬영한 사진"><p>사진을 길게 누르거나 오른쪽 클릭하면 저장할 수 있다.</p><button class="btn" data-k="x">닫기</button>'; d.querySelector('img')!.src = url; this.root.append(d); this.on({ x: () => d.remove() }, d); }
  get icons() { return ICON; }
}
