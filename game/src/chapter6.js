// Chapter 6, "붉은 월식".  A court above the clouds, a judge who was asked to be merciless, and what the heroine did on the night the line broke.
import { WHITE, GOLD, RED } from './vfx.js'; import { V, PI, key } from './kit.js'; import { chant, gather, light, valves } from './puzzle.js';
const ORDER = ['open', 'landing', 'files', 'scales', 'bells', 'gate', 'trial', 'boss', 'end'];
function stage(st, step) {
  const T = st.g.town, i = ORDER.indexOf(step); st.clearFolk(); st.undouble(); st.sol = null; st.grey = false; if (T.id !== 'D' || step === 'end') return;
  st.crowd([['folk6', -8.6, -140.4, 2.2, '하늘 선착장지기', ['선이 끊어진 뒤로 배가 한 척도 안 왔소. 당신들이 열흘 만의 손님이오.', '재판이 끝나면 돌아가는 표도 끊어 드리지. 돌아갈 사람이 있으면.']],
    ['folk8', 9.4, -89.6, -2.3, '기다리는 사람', i < 7 ? ['다음 차례가 나라고 했는데, 백 년째 다음이래.', '저울이 고장 난 게 아니야. 저울은 원래 저래.'] : ['내 차례가 없어졌대. 이제 뭘 하지? …집에 가도 되나?']]]);
}
function props(st) {
  const s = st.s; if (st.g.town.id !== 'D') return; const note = (k, x, z, yaw, lines) => { if (!s.flags[k]) st.thing('stele', x, st.gy(x, z), z, { yaw, label: '비석을 읽는다', use: () => { s.flags[k] = 1; st.aside(st.talk(lines)); } }); };
  note('ns1', 7.6, -160, -.8, [['P', '하늘 관청 안내. 하늘은 땅에 매달려 있다. 땅은 하늘에 매달려 있다. 둘 가운데 하나가 손을 놓으면 둘 다 떨어진다.']]);
  note('ns2', -10.6, -22, .9, [['P', '선은 줄이 아니다. 선은 사람이다. 천 년마다 한 사람.', { c: 1 }], ['S', '…한 사람?', { m: { Surprised: .4 } }]]);
  note('ns3', 11.6, 86, -1.8, [['P', '피고는 가운데에 설 것. 증인은 거짓을 말하지 않을 것. 재판관은 울지 않을 것.']]);
}
const STEPS = {
  *open(st) {
    const g = st.g, p = g.me; g.audio.lv = 0; st.goal(''); p.pos.set(0, 0, -158); p.yaw = 0; yield* st.show(0, 94); yield* st.show(0, -150); st.cast('yurian', -1.7, -159, 0); st.cast('ria', 1.7, -159.4, 0); st.cast('kaela', -3, -160.6, 0); st.cast('theon', 3.1, -160.6, 0);
    yield* st.cut({ len: 33, yaw: 0, ev: [[0, () => g.audio.play('wind')], [7, () => g.audio.play('toll')], [13, () => { p.gazeAt = V(0, 40, 100); }], [20, () => { p.gazeAt = null; }], [27.4, () => { st.T.area('제6장', '붉은 월식'); g.audio.play('toll'); g.audio.lv = 1; }, 1]],
      shots: [[0, [-60, 30, -170], [-40, 22, -160], [0, 6, -90], [0, 8, -60], 54, 48], [7, [0, 20, 40], [0, 18, 52], [0, 22, 94], [0, 34, 150], 50, 44], [13.2, [-1.6, 1.4, -154.6], [-1, 1.5, -155], [0, 1.42, -158], [0, 1.42, -158], 32, 28], [19.6, [4.6, 1.7, -155.4], [4, 1.7, -156], [2.4, 1.3, -160.4], [2.2, 1.3, -160.4], 38], [27.4, [-3, 5, -168], [-2, 4, -165], [0, 6, -110], [0, 8, -110], 54]],
      subs: [[.8, 5.4, 'N', '부서진 계단은 빛으로 이어져 있었다. 그 끝에, 땅에서 떨어져 나온 도시가 떠 있었다.'], [7.4, 5, 'N', '달이 해를 덮은 채 멎어 있었다. 열흘째 같은 월식이었다.'], [13.6, 4.4, 'S', '여기, 조금씩 내려앉고 있어. 발밑이 숨 쉬듯이.'], [20, 4.2, 'Te', '계산해 봤어. 오늘 밤이면 바다에 닿아. 재판 받을 시간이 빠듯하네.'], [27.8, 3.4, 'Se', '피고, 앞으로.']], end: () => { p.stop(); p.gazeAt = null; p.pos.set(0, 0, -156); g.audio.lv = 1; } }); return 'landing';
  },
  *landing(st) {
    const g = st.g, s = st.s; st.goal('기다리는 뜰로 간다', '선착장의 문을 지나', [0, -112]); yield st.until(0, -110, 5); if (!s.flags.g1) { yield* st.fight({ x: 0, z: -98, r: 19, toast: '출석을 확인하러 온 집행관', waves: [[['bailiff', -6, 8], ['bailiff', 6, 8]], [['mote', -7, 6], ['mote', 7, 6], ['bailiff', 0, 12]]] }); s.flags.g1 = 1; s.at = [0, 2, -108]; st.save(); }
    yield* st.talk([['N', '분수의 물이 위로 흘렀다. 물방울마다 작은 목소리가 들어 있었다.', { c: 1 }], ['Se', '변론할 것이 있다면 세 곳을 거쳐 와라. 기록, 저울, 종. 증거 없는 피고는 문을 지날 수 없다.'], ['Yu', '세레인! 너 우리 알잖아. 같이 약속한 사이잖아!', { m: { angry: .5, sad: .3 } }], ['Se', '…안다. 그래서 묻는 것이다.'], ['S', '저 목소리, 떨렸어.', { m: { sad: .4 }, c: .95 }], ['Ka', '칼을 든 채 우는 사람의 목소리다. 들어 본 적 있다.', { m: { sad: .3 } }]]); s.at = [-14, 2, -98]; return 'files';
  },
  *files(st) {
    const g = st.g, s = st.s, L = [[['P', '수선 기록. 하늘 줄이 닳았다. 내일 정오에 교체한다.'], ['Yu', '종소리가 멈춘 그날 밤이네.', { m: { sad: .3 } }]], [['P', '교체 품목. 사람 하나. 이름, 채운.', { c: 1 }], ['S', '…내가, 줄이 될 사람이었어.', { m: { Surprised: .6, sad: .4 } }]], [['P', '회수 품목. 사람 하나. 천 년 사용. 이름, 하월. 회수 후 폐기.', { c: 1 }], ['Ri', '폐기래. 사람한테.', { m: { angry: .5, sad: .5 } }]], [['P', '교체 실패. 채운이 줄을 끊음. 이유, 진술 거부.'], ['Te', '진술 거부라. 너답네.', { m: { sad: .3 } }]]];
    st.goal('기록 서고로 간다', '서쪽 테라스', [-52, -98]); yield st.until(-52, -98, 5); st.goal('그날 밤의 기록을 모은다', '흩어진 쪽지 넷'); yield* gather(st, [[-60, -88], [-72, -100], [-66, -110], [-78, -94]], '기록', { label: '쪽지를 읽는다', mark: 1, title: '그날 밤의 기록을 모은다', each: i => st.aside(st.talk(L[i])) }); yield () => !st.side;
    yield* st.fight({ x: -66, z: -98, r: 15, toast: '기록을 지우러 온 자들', waves: [[['mote', -5, 5], ['mote', 5, 5], ['bailiff', 0, 9]], [['bailiff', -6, 4], ['bailiff', 6, 4], ['mote', 0, -8]]] });
    yield* st.talk([['S', '하월을 구하려고 끊은 거야. 그 사람이 버려지기 전날 밤에.', { m: { sad: .6 }, c: .95 }], ['Yu', '…그래. 너는 그 말만은 우리한테도 안 했어. 「내가 끊을 거야. 이유는 묻지 마」라고만.', { m: { sad: .6 } }], ['S', '그 바람에 모두가 떨어졌고요.', { m: { sad: .8 } }]]); s.at = [-54, 4, -98]; return 'scales';
  },
  *scales(st) {
    const g = st.g, s = st.s; st.goal('저울 뜰로 간다', '동쪽 테라스', [54, -98]); yield st.until(54, -98, 5); if (!s.flags.v) yield* st.talk([['N', '금빛 저울이 한쪽으로 기운 채 삐걱거렸다.'], ['Te', '추를 옮기는 지렛대가 있어. 등 다섯이 다 켜지면 균형이야. 공장이랑 같은 놈이 만들었나 본데.', { m: { relaxed: .4 } }]]);
    st.goal('저울의 균형을 맞춘다', '지렛대 넷, 등 다섯'); yield* valves(st, { levers: [[56, -88, .8, [0, 1]], [64, -84.6, .1, [1, 2, 3]], [64, -111.4, PI, [2, 4]], [56, -108, 2.4, [0, 3, 4]]], lamps: [[54, -93], [59, -86], [66, -88], [66, -108], [59, -110]], on: [0, 1, 0, 0, 1], done: '저울이 처음으로 수평이 되었다' }); s.flags.v = 1; g.audio.play('chime2');
    yield* st.talk([['N', '접시 한쪽에는 도시 하나, 다른 쪽에는 사람 하나가 새겨져 있었다. 저울은 수평이었다.', { c: 1 }], ['Ka', '같은 무게인가.', { c: .95 }], ['S', '누가 재느냐에 따라 다르겠죠. 저는 그날 밤… 이렇게 재었나 봐요.', { m: { sad: .5 } }]]); s.at = [54, 4, -98]; return 'bells';
  },
  *bells(st) {
    const g = st.g, s = st.s; st.goal('여명 광장으로 올라간다', '뜰의 북쪽 길', [0, -52]); st.sol = { path: [[36, -98], [18, -96], [0, -80], [0, -54]], x: 0, z: -52 }; yield st.until(0, -52, 5); st.sol = null; if (!s.flags.g2) { yield* st.fight({ x: 0, z: -32, r: 21, toast: '광장을 지키는 전령', waves: [[['bailiff', -7, 6], ['bailiff', 7, 6], ['mote', 0, 10]], [['herald', 0, 9]], [['mote', -8, 0], ['mote', 8, 0], ['bailiff', 0, 11]]] }); s.flags.g2 = 1; s.at = [0, 6, -44]; st.save(); }
    st.goal('종의 정원으로 간다', '광장의 동쪽', [58, -32]); yield st.until(58, -32, 5); yield* st.talk([['Ri', '이 종들, 거짓말을 싫어해. 들은 대로만 울려야 해.', { m: { relaxed: .3 } }]]); st.goal('증언의 종을 울린다', '들은 순서대로 친다'); yield* chant(st, [[72, -25], [77, -32], [72, -39]], [[0, 2, 1], [1, 0, 2, 1], [2, 1, 1, 0, 2]]);
    yield* st.talk([['X', '…세레인. 나중에 내가 다 잊고 돌아오면, 봐주지 말고 재판해 줘.'], ['X', '…왜 나한테.'], ['X', '너는 뭐든 기억하니까. 그리고 나를 제일 오래 미워해 줄 수 있으니까.'], ['Yu', '채운, 너 정말….', { m: { sad: .7 } }], ['S', '재판도 내가 부탁한 거였네.', { m: { sad: .6, relaxed: .2 }, c: .95 }]]); s.at = [58, 9, -32]; return 'gate';
  },
  *gate(st) {
    const g = st.g, s = st.s; st.goal('재판소 앞으로 간다', '광장의 북쪽 길', [0, 20]); st.sol = { path: [[40, -32], [14, -28], [0, -8], [0, 16]], x: 0, z: 20 }; yield st.until(0, 20, 5); st.sol = null; s.at = [0, 10, 18]; st.save(); yield* st.fight({ x: 0, z: 31, r: 14, toast: '증거를 심사한다', waves: [[['herald', 0, 7]], [['bailiff', -6, 4], ['bailiff', 6, 4], ['mote', 0, -8], ['mote', 0, 9]]] }); st.T.tip(key(g, '향로에서 준비를 마치고 북쪽 문으로 올라가세요', '향로에서 준비를 마치고 북쪽 문으로 올라가세요')); st.goal('재판정에 선다', '열린 하늘 아래', [0, 72]); yield st.until(0, 72, 5); st.T.tip(''); return 'trial';
  },
  *trial(st) {
    const g = st.g, s = st.s; s.at = [0, 13, 72]; st.save(); yield* st.fetch_('serein'); st.cutting = true; st.T.fade(1, .5); yield .7; yield* st.show(0, 94); st.put(0, 88, 0); const e = st.cast('serein', 0, 104, PI, 13, 1); e.yaw0 = PI; st.cast('yurian', -3, 84.4, .3, 13, 1); st.cast('kaela', 3.2, 84.4, -.3, 13, 1); st.cast('ria', -4.8, 83, .4, 13, 1); st.cast('theon', 5, 83, -.4, 13, 1); st.T.fade(0, 1); g.audio.play('toll');
    yield* st.talk([['N', '검은 달 아래에 한 사람이 서 있었다. 수정 지팡이가 발치를 하얗게 비췄다.', { cam: [[5, 15.6, 82], [0, 15, 104], 46] }], ['Se', '피고 채운. 하늘의 선을 끊어 네 도시를 떨어뜨린 죄. 인정하는가.', { c: 1 }], ['S', '인정해요. 제가 끊었어요.', { m: { sad: .5 }, c: .95 }], ['Se', '이유는.', { c: .95 }], ['S', '하월을 버린다고 해서요.', { m: { sad: .5, angry: .2 } }], ['Se', '한 사람과 모두를 바꾸었다는 말인가.', { c: .95 }],
      { flag: 'plea', ask: [['바꾼 게 아니에요.', [['S', '바꾼 게 아니에요. 한 사람을 버려야 버티는 하늘이라면, 이미 떨어지고 있던 거예요.', { m: { angry: .3, sad: .3 } }], ['Se', '…그 말. 그날 밤에도 똑같이 했다.', { m: { sad: .4 }, c: .9 }]]], ['네. 잘못했어요.', [['S', '네. 더 좋은 방법을 못 찾았어요. 다친 사람들한테 평생 갚을게요.', { m: { sad: .8 } }], ['Se', '…그렇게 말하지 마라. 그러면 미워할 수가 없잖아.', { m: { sad: .6 }, c: .9 }]]]] },
      ['Se', '열흘 동안 매일 밤 선고문을 썼다. 매일 밤 지웠다. 나는 네 부탁을 못 들어주겠다.', { m: { sad: .7 }, c: .9 }], ['S', '세레인….', { m: { sad: .6 } }], ['N', '그때 저울이 울렸다. 재판관의 자리가 아니라, 그 위에서.', { do: () => { g.audio.play('groan'); g.camc.shake?.(.4); }, cam: [[-4, 14, 88], [0, 30, 112], 52] }], ['L5', '재판관이 울었다. 재판관을 해임한다.'], ['L5', '선고한다. 피고는 끊은 줄을 대신하여, 천 년 동안 묶일 것.'], ['Se', '안 돼. 이 아이는 내 피고야!', { m: { angry: .7 }, c: .9 }], ['S', '같이 서 줄래요?', { m: { relaxed: .4 }, c: .95 }], ['Se', '…변호인석이 비어 있긴 하더군.', { m: { relaxed: .5 }, c: .9 }]]);
    for (const w of ['serein', 'yurian', 'kaela', 'ria', 'theon']) if (g.party.men[w]) g.party.men[w].stay = 0; st.uncast(true); st.join('serein'); yield 2; st.T.tip(key(g, '세레인의 E는 쓰러진 동료를 돕고 체력을 채웁니다', '세레인의 E는 동료의 체력을 채웁니다')); return 'boss';
  },
  *boss(st) {
    const g = st.g, s = st.s, X = 0, Z = 94, Y = 13; s.at = [0, 13, 72]; st.save(); st.cutting = false; yield* st.show(X, Z);
    yield* st.great({ abs: 1, kind: 'judge', x: X, z: Z + 6, r: 24, at: [X, Z - 12], goal: ['월식의 심판자', '선고를 거부한다'],
      intro: { len: 18, shots: [[0, [X + 11, Y + 1, Z - 14], [X + 7, Y + 2, Z - 10], [X, Y + 8, Z + 20], [X, Y + 4, Z + 6], 54, 46], [6, [X - 4, Y + .8, Z - .6], [X - 1.6, Y + 1.2, Z - 1], [X, Y + 3, Z + 6], [X, Y + 3.2, Z + 6], 44], [11.4, [X - .8, Y + 1.5, Z - 10.3], [X + .3, Y + 1.5, Z - 10.4], [X, Y + 1.42, Z - 12], [X, Y + 1.44, Z - 12], 30], [14.6, [X + 3, Y + .9, Z - 3], [X + 1.2, Y + 1.8, Z - 4], [X, Y + 3, Z + 6], [X, Y + 3.6, Z + 6], 50]], ev: [[.3, () => g.audio.play('toll')], [6, () => g.audio.play('light')], [14.8, () => { g.bosses.judge.play('roar'); g.audio.play('boom3'); }]], subs: [[.8, 4.6, 'N', '검은 해가 사람의 모습을 하고 내려섰다. 손에는 저울 대신 칼이 있었다.'], [6.2, 4.4, 'L5', '무게를 잰다. 하나와 모두. 언제나 하나가 가볍다.'], [11.6, 2.6, 'S', '재지 마. 사람이야.'], [14.8, 2.8, 'L5', '선고를 집행한다.']] },
      lines: [[.84, 'Se', '저울이 기우는 쪽부터 온다. 반대편으로 돌아!'], [.62, 'Se', '검은 해가 차오르면 저자의 발밑으로 들어가. 그늘은 거기뿐이다.'], [.42, 'L5', '피고는 왜 아직 가라앉지 않는가.'], [.20, 'S', '붙잡아 주는 사람이 다섯이나 있어서!']] }); return 'end';
  },
  *end(st) {
    const g = st.g, s = st.s, Y = 13; s.at = [0, 13, 72]; st.goal(''); st.T.fade(1, .8); yield 1; g.vfx.clear(); st.wipe(); st.cutting = true; st.clearFolk(); if (!s.clear.includes(6)) s.clear.push(6); if (g.me.who !== 'chae') g.party.put(g.party.men.chae); st.uncast(true); st.put(0, 92, 0); const e = st.cast('serein', 1.6, 94.4, PI + .5, Y, 1), y = st.cast('yurian', -1.8, 93.6, 2.4, Y, 1); st.T.fade(0, 1.4); g.audio.play('chime2');
    yield* st.talk([['N', '월식이 걷혔다. 열흘 만의 새벽이 구름 아래에서 올라왔다.', { cam: [[-5, 15, 84], [0, 20, 110], 52] }], ['Se', '도시가 멈췄다. 더는 가라앉지 않아. 잠시뿐이겠지만.', { c: .95 }], ['S', '하월은 어디에 있어요?'], ['Se', '선이 묶여 있던 자리. 이 위의 위. 끊어진 끝을 제 몸에 감고 혼자 버티고 있다.', { m: { sad: .5 }, c: .95 }], ['Se', '너를 찾고 있어. 이번에는 구하려는 게 아니라, 바꾸려고.', { m: { sad: .6 }, c: .9 }],
      ['Se', '이건 내 몫의 다섯 번째 열쇠. 지팡이 속의 빛이야. 네가 잊은 것을 내가 전부 기억하고 있었다.', { m: { relaxed: .3 }, c: .95 }], ['S', '그럼 여섯 번째는 누가 갖고 있어요?'], ['Yu', '…너.', { m: { sad: .5 }, c: .9 }], ['Yu', '네 기억이 마지막 열쇠야. 그래서 제일 먼저, 제일 단단히 잠근 거고.', { m: { sad: .5 } }],
      { flag: 'end', ask: [['지금 열어 주세요.', [['S', '열어 주세요. 이제 도망치지 않을래요.', { m: { sad: .2, angry: .2 } }], ['Se', '아플 거야.', { c: .9, m: { sad: .4 } }], ['S', '알아요. 제가 잠갔잖아요.', { m: { relaxed: .4 } }]]], ['조금 무서워요.', [['S', '…조금 무서워요. 그 안의 제가 저를 미워할까 봐.', { m: { sad: .7 } }], ['Se', '무서운 채로 가도 된다. 문밖에 다섯이 있어.', { m: { relaxed: .6 }, c: .9 }]]]] }]);
    s.sel.end6 = s.flags.end; st.cutting = true; g.vfx.sigil(V(0, Y, 92), 4, 3, WHITE, 0); g.audio.play('unlock'); st.T.fade(1, 1.2); yield 1.6; e.stay = y.stay = 0; st.T.area('다음 장', '마지막 열쇠'); yield 4; st.uncast(true); st.clearFolk(); st.T.fade(.55, .6); st.aim(V(-8, 18, 74), V(0, 24, 120), 52); st.finish(); return null;
  },
};
export default { id: 6, name: '붉은 월식', need: ['yurian', 'ria', 'kaela', 'theon'], lvl: 2.9, order: ORDER, steps: STEPS, stage, props, start: ['open', [0, 0, -156], 'D'], rows: st => [['채운의 진술', st.s.flags.plea === 0 ? '바꾼 게 아니다' : '잘못했다']] };
