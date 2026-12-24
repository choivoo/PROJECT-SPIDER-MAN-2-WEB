// Chapter 2, "종소리가 멈춘 밤".  The same city on the evening before the sky broke, held still by Yurian.
import { RED, WHITE, GOLD, CYAN } from './vfx.js'; import { V, PI, key } from './kit.js'; import { dials, light, gather, relay } from './puzzle.js';
const ORDER = ['open', 'meet', 'clocks', 'square', 'homes', 'mirrors', 'tower', 'avenue', 'boss', 'end'];
const HEAR = { label: '멈춘 생각을 듣는다', real: 1, still: 1 };
const at = (st, ...steps) => steps.includes(st.s.step);
function stage(st, step) {
  const s = st.s, i = ORDER.indexOf(step), T = st.g.town; T.setGate(0, i >= 7); st.clearFolk(); st.undouble(); st.sol = null; if (step === 'end') return; st.era(true, 'still'); st.grey = false;
  const L = [
    ['folk1', -4.6, -163, 1.4, '등잔 장수', ['여덟 시다. 파수꾼이 첫 등을 켜면 나는 덧문을 내린다. 오늘도 그 시각에 딱 맞췄다.'], HEAR],
    ['folk2', 4.4, -148.6, -1.5, '약방 주인', ['등이 켜지기 한 시간 전에 약을 달이기 시작한다. 물이 끓는 이 소리가 좋다.'], HEAR],
    ['folk3', -3.4, -130, 2.6, '막차를 기다리는 사람', ['막차는 열 시. 딸이 그걸 타고 온다. 십 년 만이다. 무슨 말부터 하지.'], HEAR],
    ['folk4', -10.5, -101, .9, '젊은 악사', ['내일 축제에서 켤 곡이 아직 끝이 안 났다. 마지막 두 마디만 있으면 되는데.'], HEAR],
    ['folk5', 9.8, -83, -2.4, '국수 장수', ['면 한 그릇에 동전 세 닢. 저 아이는 매일 두 닢만 낸다. 모르는 척한다.'], HEAR],
    ['seomun', 2.2, -101.6, PI, '서문 영감', ['내일이면 하늘 줄을 새로 매는 날이지. 백 년을 버틴 줄인데, 요즘 소리가 이상해. 아무도 내 말을 안 믿어.'], HEAR],
    ['dodam', -6.2, -112.4, .5, '도담', ['엄마 손은 따뜻하다. 내일 축제에 가면 제일 큰 등을 사 달라고 해야지. 빨간 거.'], HEAR],
    ['dodammom', -7.1, -113, .5, '도담 어머니', ['이 애는 걸음이 자꾸 빨라진다. 언젠가 내 손을 놓고 달려가겠지. 오늘은 아직 아니다.'], HEAR],
    ['moru', 15.6, -101, -1.9, '모루', ['종을 새로 부어 달란다. 열세 번째 종이라니. 시계는 열두 시까지밖에 없는데.'], HEAR],
    ['eunbi', -62, -96, .3, '은비', ['밥 두 그릇. 하나는 내 것, 하나는 그 애 것. 식기 전에 와야 할 텐데.'], HEAR],
    ['haeon', 1.6, -43, PI, '해온', ['등불 관이라니. 내가 이런 무거운 걸 쓸 일이 있을까. 그래도 닦아는 둔다.'], { label: '멈춘 생각을 듣는다', still: 1 }],
  ]; if (i >= 2) st.crowd(L);
}
function props(st) { const s = st.s; if (st.g.town.id !== 'A') return; if (!s.flags.note2) { const t = st.thing('stele', 23.6, 0, -92, { yaw: -PI / 2, label: '공고문을 읽는다', on: () => st.idx >= 3 && st.idx <= 6, use: () => st.aside(st.talk([['P', '공고. 내일 정오, 하늘 줄 교체 의식.'], ['P', '종은 평소대로 열두 번 울립니다. 열세 번째 종소리를 들으신 분은 즉시 하늘 관청으로 신고해 주십시오.'], ['S', '열세 번째 종소리…. 누가 이미 들었다는 얘기네.', { m: { angry: .2 } }], ['Yu', '들었지. 나도, 너도.', { m: { sad: .3 } }]])) }); t.note = 1; } }

const STEPS = {
  *open(st) {
    const g = st.g, p = g.me; g.audio.lv = 0; st.goal(''); p.pos.set(0, 1.1, -190); p.yaw = 0; const y = st.cast('yurian', 0, -164, PI);
    yield* st.cut({ len: 37, yaw: 0, ev: [[0, () => g.audio.play('tick')], [6, () => g.audio.play('tick')], [12, () => { g.audio.play('tick'); p.vrm.look.mood = { Surprised: .3 }; }], [19, () => { p.gazeAt = V(0, 24, -92); g.audio.play('tick'); }], [25, () => { p.gazeAt = null; p.vrm.look.mood = null; }], [28.5, () => { st.T.area('제2장', '종소리가 멈춘 밤'); g.audio.play('toll'); g.audio.lv = 1; }, 1]],
      shots: [[0, [-24, 26, -132], [-14, 22, -128], [0, 14, -92], [0, 14, -92], 46, 40], [7, [5, 2.0, -126], [3.4, 1.8, -127], [-3.4, 1.4, -130], [-3.4, 1.4, -130], 38, 34], [12.5, [-1.0, 2.4, -187.4], [.4, 2.5, -187.8], [0, 2.4, -190], [0, 2.46, -190], 30, 26], [19, [2.8, 2.2, -193.4], [2.0, 2.5, -192.6], [0, 6, -150], [0, 8, -150], 50, 44], [25, [-2.4, 1.2, -160], [-1.6, 1.4, -160.6], [0, 1.4, -164], [0, 1.45, -164], 34, 30], [29.5, [2, 4.5, -197], [.8, 3.4, -195], [0, 3.4, -160], [0, 3.0, -160], 50]],
      subs: [[1.0, 4.0, 'N', '문을 나서자, 매달린 도시가 보이지 않았다.'], [7.2, 4.2, 'N', '창에는 불이 켜져 있고, 사람들에게는 얼굴이 있었다.'], [12.8, 3.4, 'S', '떠오르지 않아…. 아무것도.'], [19.2, 4.6, 'S', '종탑이 서 있어. 땅에서부터, 똑바로.'], [25.4, 3.4, 'Yu', '늦었네. 아니, 이른 건가.']], end: () => { p.stop(); p.gazeAt = null; p.pos.set(0, 1.1, -188); g.audio.lv = 1; } });
    return 'meet';
  },
  *meet(st) {
    const g = st.g; st.goal('멈춘 거리로 내려간다', '시계를 든 사람에게 간다', [0, -164]); let y = st.cast('yurian', 0, -164, PI, 0, 1); yield st.until(0, -164, 3); y.stay = 0;
    yield* st.talk([
      ['Yu', '한 걸음도 흔들리지 않네. 보통은 여기서 넘어지는데.', { m: { relaxed: .4 } }], ['S', '문 위에 있던 사람이지. 종을 멈춘 사람.', { m: { angry: .3 }, c: 1 }], ['Yu', '유리안. 시간을 잠깐 붙들어 두는 일을 해.', { c: .95, m: { relaxed: .3 } }], ['S', '여기는 어디야.', { c: 'two' }], ['Yu', '어디냐면 네가 지나온 그 거리. 언제냐면 하늘이 끊어지기 전날 저녁.'], ['Yu', '내가 멈춰 둔 마지막 밤이야. 이 도시 사람들이 얼굴을 갖고 있던 마지막 시각이기도 하고.', { m: { sad: .3 } }],
      { flag: 'ask2', ask: [['왜 멈췄어.', [['S', '왜 멈췄어. 종이 멎어서 다들 얼굴을 잃었어.', { m: { angry: .4 } }], ['Yu', '그 답을 말로 하면 네가 안 믿을 거야. 그래서 데려왔어.', { m: { sad: .3 } }]]], ['나를 아는 얼굴이네.', [['S', '나를 아는 얼굴이네. 나는 너를 모르는데.', { m: { sad: .2 } }], ['Yu', '응. 그게 제일 섭섭한 부분이야.', { m: { sad: .5, relaxed: .2 } }]]], ['돌아가는 길은.', [['S', '돌아가는 길부터 말해.', { m: { angry: .2 } }], ['Yu', '종탑 꼭대기. 거기까지만 같이 걸어. 싫어지면 언제든 문을 열어 줄게.', { m: { relaxed: .3 } }]]]] },
      ['Yu', '그런데 문제가 하나 있어. 이 밤이 나를 밀어내기 시작했거든.', { c: 1.05 }], ['Yu', '오래 붙들려 있던 시간은 상해. 상한 시간에는 잔향이 꼬이고.', { m: { sad: .2 } }], ['S', '그래서 싸울 사람이 필요했다?', { m: { angry: .1 } }], ['Yu', '같이 걸을 사람이 필요했지. 싸우는 건 나도 해.', { m: { happy: .35 } }], ['S', '…종탑까지만이야.', { c: 'two' }]]);
    yield* st.fetch_('yurian'); st.join('yurian'); st.s.at = [0, 0, -162]; yield 2.6; st.T.tip(key(g, '1 · 2 키로 앞에 나설 사람을 바꿉니다. 바꾸는 순간 공격이 이어집니다', '왼쪽 얼굴을 누르면 앞에 나설 사람이 바뀝니다'));
    st.goal('상한 시간을 걷어 낸다', '잔향을 물리친다', [0, -152]); yield st.until(0, -153, 7); yield* st.fight({ x: 0, z: -150, r: 10, toast: '시간에 꼬인 잔향', waves: [[['soldier', -2, 4], ['soldier', 2, 4]], [['soldier', -3, 3], ['ringer', 0, 6], ['soldier', 3, 3]]] }); st.T.tip('');
    yield* st.talk([['Yu', '봤지. 나는 느리게 하고, 너는 정확하게 끊고.', { m: { happy: .3 } }], ['S', '손발이 맞는 게 이상할 정도네.', { m: { sad: .1 } }], ['Yu', '이상할 거 없어. 처음이 아니니까.', { m: { relaxed: .4 } }], ['Yu', '이 거리의 시계 셋이 저마다 다른 시각에 멈췄어. 사람들 생각을 들어 보고 제 시각에 맞춰 줘. 그래야 길이 풀려.']]); return 'clocks';
  },
  *clocks(st) {
    st.s.at = [0, 0, -160]; st.goal('시계 셋을 제 시각에 맞춘다', '멈춘 사람들의 생각을 듣는다'); const t = [['등잔집 시계', -5.2, -165.6, PI / 2, 8, 5], ['약방 시계', 5.3, -151, -PI / 2, 7, 4], ['역으로 가는 시계', -5.1, -128, PI / 2, 10, 8]];
    yield* dials(st, t.map(([name, x, z, yaw, want, from]) => ({ name, x, z, yaw, want, from }))); const g = st.g; for (const id of ['folk1', 'folk2', 'folk3']) if (st.folk[id]) { st.folk[id].frozen = false; } g.audio.play('toll');
    yield* st.talk([['N', '거리가 한 번, 숨을 쉬었다. 그리고 다시 멈췄다.', { cam: [[4.4, 2.3, -170], [0, 1.5, -150], 46] }], ['S', '방금 약방 주인이 웃었어.', { m: { relaxed: .3 } }], ['Yu', '한 박자만큼 돌려줬거든. 그 이상은 내 몫이 모자라.', { m: { sad: .2 } }], ['S', '네 몫?', { c: 1 }], ['Yu', '시간은 공짜로 멈추지 않아. 누군가 자기 걸로 대신 내야지.', { m: { sad: .35 } }]]);
    for (const id of ['folk1', 'folk2', 'folk3']) if (st.folk[id]) st.folk[id].frozen = true; return 'square';
  },
  *square(st) {
    const g = st.g; st.goal('광장으로 간다', '종탑 아래로 간다', [0, -108]); yield st.until(0, -108, 5); st.s.at = [0, 0, -112];
    yield* st.cut({ len: 11, yaw: 0, shots: [[0, [-9, 1.6, -116], [-6, 2, -115], [0, 9, -92], [0, 12, -92], 50, 44], [6, [-4.4, 1.5, -110.2], [-4.8, 1.4, -110.8], [-6.5, 1.0, -112.6], [-6.5, .95, -112.6], 34, 30]], ev: [[0, () => g.audio.play('tick')], [6, () => g.audio.play('chime0')]], subs: [[.8, 4.2, 'S', '이렇게 큰 종탑이었구나.'], [6.3, 4.0, 'S', '도담…. 저게 네 얼굴이었어.']] });
    yield* st.talk([['Yu', '아는 아이야?', { m: { sad: .2 } }], ['S', '열흘 뒤에 만날 아이. 그때는 종이 가면을 쓰고 있어.', { m: { sad: .5 } }], ['Yu', '…미안해.', { m: { sad: .5 }, c: .95 }], ['S', '사과는 이유를 듣고 나서 받을게.', { m: { angry: .2 } }]]);
    yield* st.fight({ x: 0, z: -109, r: 13, toast: '열세 번째 시각의 잔향', waves: [[['ringer', -4, 5], ['ringer', 4, 5], ['soldier', 0, 4]], [['soldier', -4, 4], ['soldier', 4, 4], ['soldier', 0, 6], ['ringer', 0, 8]], [['guard', 0, 6], ['ringer', -5, 5], ['ringer', 5, 5]]] });
    yield* st.talk([['Yu', '탑 문이 잠겨 있어. 이 밤의 빛이 셋으로 흩어져서 그래.'], ['S', '흩어진 건 어디 있는데.'], ['Yu', '집집마다. 서쪽 골목부터 보자. 저녁 불빛이 하나씩 빠져 있을 거야.', { m: { relaxed: .2 } }]]); return 'homes';
  },
  *homes(st) {
    const g = st.g, s = st.s; st.goal('서쪽 거주 구역으로 간다', '빠진 저녁 불빛을 찾는다', [-56, -92]); yield st.until(-56, -92, 6); s.at = [-50, 0, -94];
    if (!s.flags.got5) {
      yield* st.talk([['S', '집마다 창 하나씩이 비어 있어.', { m: { sad: .2 } }], ['Yu', '빠져나온 불빛이 골목에 떨어져 있어. 줍되, 서둘러. 상한 시간이 냄새를 맡으니까.']]);
      let k = 0; yield* gather(st, [[-60, -87], [-72, -96], [-86, -89], [-97, -99], [-91, -74.8], [-67, -112]], '저녁 불빛', { kind: 'herb', a: 0, mark: 1, title: '저녁 불빛을 줍는다', each: (i, n) => { if (n === 2 || n === 4) for (const [q, x, z] of n === 2 ? [['soldier', 3, 2], ['soldier', -3, 2]] : [['ringer', 4, 0], ['soldier', -3, 2], ['soldier', 0, 4]]) st.spawn(q, g.me.pos.x + x, g.me.pos.z + z, true); } });
      s.flags.got5 = 1; st.save(); }
    yield () => st.left === 0; st.goal('저녁을 켠다', '골목의 석등을 한꺼번에 잇는다'); yield* st.talk([['Yu', '주운 불빛을 석등에 옮기자. 하나라도 늦으면 전부 꺼져.'], ['S', '얼마나 버티는데.'], ['Yu', '내 숨이 닿는 만큼. 서른다섯까지는 셀 수 있어.', { m: { relaxed: .3 } }]]);
    yield* relay(st, [[-62, -98.4], [-70, -86], [-80, -97.4], [-92, -86.6], [-96, -98.6]], 35, { title: '골목의 저녁을 켠다', done: '골목에 저녁이 돌아왔다' });
    yield* st.talk([['N', '창문들이 차례로 노랗게 물들었다. 밥 짓는 냄새가 났다.', { cam: [[-56, 2.6, -88], [-80, 2.4, -96], 48] }], ['S', '은비 씨가 밥을 두 그릇 푸고 있어.', { m: { sad: .3, relaxed: .3 } }], ['S', '열흘 뒤에도 두 그릇을 퍼. 이유를 모르면서.', { m: { sad: .5 } }], ['Yu', '몸이 기억하는 건 못 뺏거든. 아무도.', { m: { relaxed: .4, sad: .2 } }]], st.folk.eunbi);
    return 'mirrors';
  },
  *mirrors(st) {
    const g = st.g; st.goal('광장으로 돌아간다', '탑의 문을 비출 빛을 잇는다', [-9, -100]); yield st.until(-9, -100, 6); st.s.at = [-6, 0, -108]; yield* st.fight({ x: 0, z: -106, r: 14, toast: '빛을 쫓아온 잔향', waves: [[['soldier', -4, 0], ['soldier', 4, 0], ['ringer', 0, -5]], [['ringer', -5, -3], ['ringer', 5, -3], ['guard', 0, -6]]] });
    yield* st.talk([['Yu', '골목의 저녁빛이 여기까지 닿았어. 프리즘을 돌려서 탑 문까지 이어 줘.']]); st.goal('빛을 탑의 문까지 잇는다', '프리즘을 돌려 빛의 방향을 바꾼다');
    yield* light(st, { from: [-12, -105, 2], to: [-11.5, -93.5], posts: [{ x: 11, z: -105, a: 3, want: 0 }, { x: 11, z: -81.5, a: 0, want: 6 }, { x: -11.5, z: -81.5, a: 1, want: 4 }], done: '탑의 문이 열렸다' }); return 'tower';
  },
  *tower(st) {
    const g = st.g, p = g.me, s = st.s; st.goal('종탑으로 간다', '탑 아래에 선다', [0, -99.4]); yield st.until(0, -99.4, 2.6); s.at = [0, 0, -106]; st.cutting = true; st.T.fade(1, .8); yield 1; st.clearFolk(); const d = yield* st.double(-1.1, -99.2, PI / 2), y = st.cast('yurian', 1.1, -99.2, -PI / 2, 0, 1); p.pos.set(-3.4, 0, -103.6); p.yaw = .6; p.stop(); st.grey = true;
    yield* st.cut({ len: 9, hold: 1, shots: [[0, [6, 5, -110], [4, 2.4, -106], [0, 2, -99], [0, 1.3, -99.2], 44, 36]], ev: [[.2, () => g.audio.play('tick')], [4, () => g.audio.play('tick')]], subs: [[.8, 3.6, 'N', '탑 아래에 두 사람이 서 있었다.'], [4.8, 3.8, 'N', '하나는 유리안. 다른 하나는, 나였다.']] });
    const two = { cam: [[.2, 1.55, -102.2], [0, 1.30, -99.2], 40] }, dn = { cam: [[.5, 1.5, -98.4], [-1.1, 1.36, -99.2], 30] }, yn = { cam: [[-.5, 1.5, -98.4], [1.1, 1.36, -99.2], 30] };
    yield* st.talk([
      ['S0', '종을 멈춰 줘, 유리안.', two], ['Yu', '멈추면 다들 얼굴을 잃어. 이름만 겨우 남을 거야.', { ...yn, m: { sad: .5 } }], ['S0', '떠올라서 사라지는 것보다는 나아. 내일 줄이 끊어지면 이 도시는 통째로 하늘에 삼켜져.', dn], ['S0', '열흘만 벌어 줘. 그 안에 내가 전부 잠글게.', dn], ['Yu', '너는? 너까지 잊으면 누가 열어.', { ...yn, m: { sad: .6 } }],
      ['S0', '그래서 여섯이잖아. 열쇠를 하나씩 나눠 갖자. 나, 너, 숲의 아이, 바다를 지키는 사람, 꿈꾸는 기계, 그리고 하늘의 심판관.', two], ['S0', '나는 제일 먼저 잠글 거야. 내가 기억하고 있으면 그 사람이 찾아오니까.', { ...dn }], ['Yu', '…하월이.', { ...yn, m: { sad: .4, angry: .2 } }], ['S0', '그 이름도 오늘까지만.', dn]], { hold: 1 });
    st.T.fade(1, .6); yield .8; st.grey = false; st.undouble(); y.stay = 0; p.pos.set(-.9, 0, -100.4); p.yaw = PI / 2; st.cast('yurian', .9, -100.4, -PI / 2); st.T.fade(0, .8);
    yield* st.talk([['S', '…내가 부탁했어.', { m: { sad: .5, Surprised: .2 }, c: .95 }], ['Yu', '응. 웃으면서. 그게 제일 얄미웠어.', { m: { sad: .4, relaxed: .3 } }], { flag: 'pact', ask: [['미안해. 혼자 들고 있게 해서.', [['S', '미안해. 혼자 들고 있게 해서.', { m: { sad: .6 } }], ['Yu', '…그 말 하나 들으려고 열흘을 서 있었나 봐.', { m: { sad: .3, relaxed: .5 } }]]], ['그래도 말해 줬어야지.', [['S', '그래도 처음부터 말해 줬어야지. 해온 씨 앞에서 나는 범인을 찾겠다고 했어.', { m: { angry: .4 } }], ['Yu', '말했으면 넌 문을 닫고 혼자 갔을 거야. 그런 사람이니까.', { m: { sad: .4 } }]]], ['하월이 누구야.', [['S', '하월. 그 사람이 누구야.', { m: { angry: .2 } }], ['Yu', '그건 네가 잠근 기억이야. 내가 억지로 열면 너까지 부서져.', { m: { sad: .5 } }]]]] },
      ['Yu', '나머지 넷도 열쇠를 갖고 있어. 다 모이면 네가 잠근 것도 열려.', { c: 1 }], ['S', '너는 왜 나한테만 이 밤을 보여 준 거야.'], ['Yu', '시간이 없어졌거든. 내 몫이.', { c: .9, m: { sad: .4 } }], ['N', '그때, 멎어 있던 종이 스스로 움직였다.', { cam: [[3, .8, -104], [0, 17, -92], 54], do: st => { st.g.town.swing = .5; st.g.audio.play('toll'); } }], ['S', '열하나, 열둘….', { m: { Surprised: .3 } }], ['Yu', '열셋. 온다. 북쪽 단이야!', { m: { angry: .5 }, do: st => st.g.audio.play('toll') }]]); return 'avenue';
  },
  *avenue(st) {
    const s = st.s; s.at = [0, 0, -102]; st.save(); st.goal('북쪽 원형 단으로 간다', '열세 번째 종소리를 쫓는다', [0, -54]); yield st.until(0, -54, 8); yield* st.fight({ x: 0, z: -52, r: 11, toast: '멈춘 밤을 갉아먹는 것들', waves: [[['soldier', -3, 3], ['soldier', 3, 3], ['soldier', 0, 6]], [['ringer', -4, 6], ['ringer', 4, 6], ['guard', 0, 4]]] });
    s.at = [0, 0, -44]; st.save(); st.goal('북쪽 원형 단으로 간다', '문을 지난다', [0, -14]); yield st.until(0, -14, 8); return 'boss';
  },
  *boss(st) {
    const g = st.g, s = st.s; s.at = [0, 0, -24]; st.save(); st.goal(''); const p = st.put(0, -10, 0); for (const q of g.party.alive) { q.energy = Math.max(q.energy, 60); if (q.hp < q.maxHp * .8) q.hp = q.maxHp; } const b = st.boss('toller', 0, 8);
    yield* st.cut({ len: s.flags.bossSeen ? 5 : 17, yaw: 0, shots: s.flags.bossSeen ? [[0, [3, 1.0, 0], [1.5, 1.8, -1.5], [0, 2.6, 8], [0, 3, 8], 46]] : [[0, [0, 10, -30], [0, 5, -18], [0, 3, 6], [0, 2.8, 8], 48, 44], [5, [2.6, .7, 3.0], [-1.6, 1.0, 2.6], [0, 2.8, 8], [0, 3.2, 8], 46], [10.5, [-.8, 1.5, -8.2], [.5, 1.55, -8.3], [0, 1.4, -10], [0, 1.42, -10], 30], [13.5, [1.8, .8, .6], [.8, 1.7, -.8], [0, 2.8, 8], [0, 3.2, 8], 48]], ev: s.flags.bossSeen ? [[.6, () => b.play('roar')]] : [[.4, () => g.audio.play('toll')], [5.2, () => g.audio.play('groan')], [13.6, () => { b.play('roar'); g.audio.play('toll'); }]],
      subs: s.flags.bossSeen ? [[.6, 3.2, 'L1', '열세 번째를… 치겠다.']] : [[1, 3.6, 'N', '시계에 없는 시각이 사람의 모습을 하고 서 있었다.'], [5.4, 4.2, 'L1', '밤은 끝나야 한다. 멈춘 밤은… 빚이다.'], [10.8, 2.6, 'S', '빚이면 내가 갚아.'], [13.8, 2.8, 'L1', '열세 번째를 치겠다!']], end: () => { s.flags.bossSeen = 1; b.stop_?.(); b.clip = null; b.name = null; b.wait = 1; } });
    st.ring({ x: 0, z: 0, r: 26.4 }); g.audio.lv = 2; st.goal('열세 번째 시각의 종지기', '멈춘 밤의 빚을 갚는다'); const told = {}; yield () => { const h = b.hp / b.maxHp; for (const [k, w, t] of [[.8, 'Yu', '바늘이 도는 쪽을 봐! 지나간 자리는 안전해!'], [.55, 'L1', '너희가 훔친 하루. 돌려받겠다.'], [.4, 'Yu', '훔친 거 아니야. 빌린 거야!'], [.2, 'S', '종은 사람을 재우려고 치는 거야. 데려가려고 치는 게 아니라!']]) if (h < k && !told[k]) { told[k] = 1; st.say(w, t, 4); } return st.bossDown; };
    g.audio.lv = 1; yield 3.6; g.shots.clear(); st.ring(null); st.bar = null; g.party.restore(); return 'end';
  },
  *end(st) {
    const g = st.g, p = g.me, s = st.s; s.at = [0, 0, -12]; st.goal(''); st.T.fade(1, .8); yield 1; g.vfx.clear(); st.wipe(); st.cutting = true; const q = st.put(0, -2, PI / 2), y = st.cast('yurian', 1.9, -2, -PI / 2, 0, 1); st.T.fade(0, 1);
    yield* st.talk([['Yu', '끝났네. 이 밤도 이제 못 붙들어.', { m: { relaxed: .4, sad: .2 }, c: 'two' }], ['S', '시계에 금이 갔어.', { c: 1, m: { sad: .3 } }], ['Yu', '바늘이 여섯 칸 남았어. 여섯 칸이면 충분해. 딱 우리 수만큼이고.', { m: { relaxed: .5 } }], ['S', '그걸 다 쓰면.'], ['Yu', '나도 멈추지. 그러니까 부지런히 걷자.', { m: { happy: .3, sad: .2 }, c: .9 }], ['Yu', '이 밤에 남은 온기, 네가 정해. 거리에 풀어 주면 사람들이 오늘 저녁을 기억해 내. 쥐고 가면 우리 열쇠가 단단해지고.'],
      { flag: 'end', ask: [['거리에 풀어 준다.', [['S', '풀어 줘. 저녁밥 냄새는 그 사람들 거야.', { m: { relaxed: .5 } }], ['Yu', '그럴 줄 알았어.', { m: { happy: .4 } }]]], ['열쇠로 쥐고 간다.', [['S', '쥐고 갈게. 지금 풀면 다시 뺏겨. 다 끝나고 제대로 돌려줄 거야.', { m: { sad: .3 } }], ['Yu', '…그것도 너답네.', { m: { relaxed: .4 } }]]]] }], { hold: 1 });
    s.sel.end2 = s.flags.end; y.stay = 0; st.T.fade(1, 1); g.audio.play('toll'); yield 1.4; st.uncast(true); st.era(false, 'red'); st.put(-.2, -106.6, 0); yield* st.show(0, -106); g.town.setGate(3, true); const m = st.npc('dodammom', -1.6, -103.4, PI), d = st.npc('dodam', 1.4, -103.2, PI); m.setFace(s.flags.end === 0 ? 'real' : 'plain'); d.setFace('smile'); st.T.fade(0, 1);
    yield* st.talk(s.flags.end === 0 ? [['Dm', '…도담아. 너, 걸음이 또 빨라졌구나.', { c: 1 }], ['D', '엄마? 엄마 얼굴이… 엄마 얼굴이 있어요!', { f: 'cry' }], ['Dm', '손 놓지 말랬지. 축제에는 제일 큰 등을 사 줄 테니까.', { c: 'two' }], ['D', '빨간 거요!', { f: 'smile' }], ['S', '…다녀올게, 도담.', { m: { relaxed: .6 } }]] : [['D', '언니! 밤새 어디 갔었어요?', { f: 'smile' }], ['S', '어제저녁에. 네 엄마 손이 따뜻했대.', { m: { sad: .3, relaxed: .3 } }], ['Dm', '…손이요? 제가요?', { c: 1 }], ['S', '조금만 기다려 주세요. 꼭 돌려드릴게요.', { m: { relaxed: .4 } }], ['D', '약속은 자물쇠로 잠가 놔요!', { f: 'wonder' }]], m);
    st.cutting = true; const k = st.npc('muk', 3.2, -108.4, -PI / 2); m.lookAt_ = d.lookAt_ = null;
    yield* st.talk([['Bk', '채운이라는 분이 여기 계십니까. 숲에서 왔습니다. 도서관에서요.', { c: 1 }], ['S', '전데요.'], ['Bk', '책에서 이름이 지워지고 있습니다. 한 권씩, 매일 밤. 어제는… 제 이름이 지워졌습니다.', { f: 'sad' }], ['Bk', '마지막으로 남은 쪽에 이렇게 적혀 있더군요. 「열쇠를 가진 여섯 사람 가운데, 숲의 아이.」'], ['Yu', '두 번째네.', { m: { relaxed: .3 } }], ['S', '안내해 주세요.', { m: { angry: .1 } }]], k);
    st.cutting = true; st.T.fade(1, 1); yield 1.2; g.audio.play('toll'); st.T.area('다음 장', '이름 없는 기록'); yield 4; st.clearFolk(); st.T.fade(.55, .6); st.aim(V(3, 2, -112), V(0, 8, -92), 46); st.finish(); return null;
  },
};
export default { id: 2, name: '종소리가 멈춘 밤', need: ['yurian'], lvl: 1.35, past: 1, order: ORDER, steps: STEPS, stage, props, themes: { A: 'still' }, tune: { A: 'still' }, start: ['open', [0, 1.1, -188], 'A'], rows: st => [['채운의 선택', st.s.flags.end === 0 ? '저녁을 돌려주었다' : '저녁을 쥐고 간다']] };
