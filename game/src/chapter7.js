// Chapter 7, "마지막 열쇠".  Inside the memory she locked, alone, with the one who locked it standing at the last door.
import { WHITE, RED } from './vfx.js'; import { V, PI, key } from './kit.js'; import { chant, dials, gather, relay } from './puzzle.js';
const ORDER = ['open', 'hall', 'home', 'yard', 'night', 'door', 'boss', 'end'];
function stage(st) { st.clearFolk(); st.undouble(); st.sol = null; st.grey = false; }
function props(st) {}
const STEPS = {
  *open(st) {
    const g = st.g, p = g.me; g.audio.lv = 0; st.goal(''); yield* st.show(400, -170); p.pos.set(400, 0, -174); p.yaw = 0; g.camc.snap();
    yield* st.cut({ len: 25, yaw: 0, ev: [[0, () => g.audio.play('tick')], [8, () => g.audio.play('chime0')], [19.4, () => { st.T.area('제7장', '마지막 열쇠'); g.audio.play('chime2'); g.audio.lv = 1; }, 1]],
      shots: [[0, [400, 20, -196], [400, 13, -190], [400, 0, -170], [400, 0, -160], 50, 44], [7, [401.8, 1.4, -170.6], [401.2, 1.5, -171], [400, 1.42, -174], [400, 1.42, -174], 32, 28], [13, [396, 1.6, -178], [397.4, 1.7, -177.4], [400, 1.4, -160], [400, 1.6, -150], 46], [19.4, [400, 5, -184], [400, 4, -182], [400, 2, -140], [400, 3, -130], 52]],
      subs: [[.8, 5, 'N', '눈을 뜨자 아무 색도 없었다. 소리도 없었다. 자기 숨만이 붉었다.'], [7.4, 4.6, 'S', '여기가… 내 안이야?'], [13.2, 5, 'N', '붉은 문이 하나 서 있었다. 그 너머로 하얀 뜰들이 이어졌다. 전부 치우다 만 방 같았다.']], end: () => { p.stop(); p.pos.set(400, 0, -172); g.audio.lv = 1; } }); return 'hall';
  },
  *hall(st) {
    const g = st.g, s = st.s; st.goal('하얀 뜰로 간다', '붉은 문 너머', [400, -128]); yield st.until(400, -130, 5); const c = st.npc('child', 400, -118, PI);
    yield* st.talk([['Me', '왔다. 늦었어, 언니.', { c: 1 }], ['S', '너는… 나구나.', { m: { Surprised: .4 }, c: .95 }], ['Me', '응. 제일 먼저 잠긴 나. 심심했어. 여기엔 문밖에 없거든.', { c: 1 }], ['Me', '저 안쪽에 큰 언니가 있어. 아무도 못 지나가게 해. 세 방을 보고 와야 말이라도 걸어 줄걸.', { c: 1 }], ['S', '무슨 방인데?'], ['Me', '밥 먹던 방, 혼나던 뜰, 그리고 그날 밤. 그날 밤은 나도 안 가 봤어. 난 거기 없었으니까.', { c: 1 }]], c);
    if (!s.flags.f1) { yield* st.fight({ x: 400, z: -120, r: 15, toast: '지워지다 만 것들이 일어선다', waves: [[['mote', -5, 5], ['mote', 5, 5]], [['soldier', -5, 4], ['soldier', 5, 4], ['mote', 0, 8]]] }); s.flags.f1 = 1; } s.at = [400, 0, -124]; return 'home';
  },
  *home(st) {
    const g = st.g, s = st.s; st.goal('서쪽 방으로 간다', '밥 먹던 방', [350, -120]); yield st.until(350, -120, 4); const h = st.npc('hawol', 334.2, -117, PI / 2), c = st.npc('child', 338, -117, -PI / 2);
    yield* st.talk([['N', '두 사람이 마주 앉아 있었다. 상 위의 밥에서 김이 올랐다. 이 방에만 색이 조금 남아 있었다.', { cam: [[346, 2.6, -124], [336, 1, -117], 42] }], ['Ha', '또 콩을 골라냈네.', { cam: [[338.4, 1.7, -114.6], [334.6, 1.3, -117], 34] }], ['Me', '콩이 나를 싫어해요.', { cam: [[334, 1.6, -114.6], [337.8, 1, -117], 32] }], ['Ha', '하하. 그럼 내가 콩이랑 얘기해 볼게. 자, 하나만 같이.', { cam: [[338.4, 1.7, -114.6], [334.6, 1.3, -117], 34] }], ['Me', '하월은 왜 밥을 안 먹어요?', { cam: [[334, 1.6, -114.6], [337.8, 1, -117], 32] }], ['Ha', '나는 줄이라서. 줄은 배가 안 고파. 대신 네가 먹는 걸 보면 따뜻해져.', { cam: [[338.4, 1.7, -114.6], [334.6, 1.3, -117], 34] }], ['S', '…이 사람이 나를 키웠어.', { m: { sad: .6 }, c: .95 }]]);
    st.goal('빠진 색을 되찾는다', '방에 흩어진 기억 넷'); yield* gather(st, [[334, -127], [345, -112], [331, -112], [347, -127]], '따뜻한 기억', { mark: 1, title: '빠진 색을 되찾는다' }); yield* st.fight({ x: 340, z: -120, r: 13, toast: '기억을 도로 지우려 한다', waves: [[['mote', -5, 5], ['mote', 5, -5], ['mote', 0, 8]], [['soldier', -4, 5], ['ringer', 5, 5]]] }); s.at = [348, 0, -120]; return 'yard';
  },
  *yard(st) {
    const g = st.g, s = st.s; st.goal('동쪽 뜰로 간다', '혼나던 뜰', [450, -120]); st.sol = { path: [[356, -120], [374, -120], [400, -116], [426, -120], [444, -120], [451, -120]], x: 451, z: -120 }; yield st.until(450, -120, 4); st.sol = null; st.clearFolk(); const h = st.npc('hawol', 462, -118, -PI / 2);
    yield* st.talk([['Ha', '잠그는 건 부수는 게 아니야. 안에 있는 걸 믿고, 문을 닫아 주는 거지.', { c: 1 }], ['Ha', '여는 건 더 어려워. 밖에 있는 걸 믿어야 하니까.', { c: 1 }], ['S', '이 창도, 이 기술도, 전부 하월이 준 거였어.', { m: { sad: .5 }, c: .95 }], ['Ha', '자, 다시. 내가 부르는 순서대로.', { c: 1 }]], h);
    st.goal('하월의 순서를 따라 친다', '들은 대로'); yield* chant(st, [[455, -127], [451, -120], [455, -113]], [[0, 1, 2], [2, 0, 1, 0], [1, 2, 2, 0, 1]]); yield* st.fight({ x: 460, z: -120, r: 13, toast: '배운 대로 해 본다', waves: [[['soldier', -4, 5], ['soldier', 4, 5], ['ringer', 0, 7]], [['guard', 0, 7], ['mote', -6, 0], ['mote', 6, 0]]] });
    yield* st.talk([['Ha', '잘했어. 이제 나보다 잘 잠그네.', { c: 1 }], ['Ha', '언젠가 내 자리가 비면… 아니다. 그런 날은 안 올 거야.', { c: 1 }], ['S', '알고 있었구나. 다음이 나라는 걸.', { m: { sad: .7 }, c: .95 }]], h); s.at = [452, 0, -120]; return 'night';
  },
  *night(st) {
    const g = st.g, s = st.s; st.clearFolk(); st.goal('북쪽 뜰로 간다', '그날 밤', [400, -76]); st.sol = { path: [[444, -120], [426, -120], [402, -118], [400, -100], [400, -78]], x: 400, z: -76 }; yield st.until(400, -76, 4); st.sol = null; s.at = [400, 0, -77]; st.save(); st.goal('그날 밤의 불을 다시 켠다', '꺼지기 전에 모두', [400, -70]); yield* relay(st, [[391, -70], [388, -58], [396, -50], [408, -51], [412, -64]], 42, { title: '그날 밤의 불을 켠다', done: '밤이 돌아왔다' });
    st.cutting = true; st.T.fade(1, .5); yield .7; st.put(400, -70, 0); const h = st.npc('hawol', 398.8, -58.6, PI / 2); yield* st.double(401.4, -58.6, -PI / 2, 0); st.grey = true; st.T.fade(0, 1); g.audio.play('toll');
    const A = { cam: [[401.8, 1.7, -61.2], [398.8, 1.45, -58.6], 34] }, B = { cam: [[398.6, 1.65, -61], [401.4, 1.42, -58.6], 32] };
    yield* st.talk([['Ha', '돌아가, 채운. 내일이면 나는 쉬는 거야. 천 년이면 충분하지.', A], ['S0', '쉬는 게 아니잖아. 버려지는 거잖아.', B], ['Ha', '그리고 네가 대신 묶이고. …그건 내가 막을 거야. 한 번 더 천 년을 버틸 방법을 찾았어.', A], ['S0', '도시 사람들을 줄에 섞는 거? 그건 막는 게 아니야!', B], ['Ha', '너만 아니면 돼.', A], ['S0', '…나도 같은 생각이야. 당신만 아니면 된다고, 그렇게 생각해 버렸어.', B], ['N', '열쇠창이 하늘의 줄에 닿았다. 천 년 동안 울린 적 없는 소리가 났다.', { do: () => { g.audio.play('unlock'); g.vfx.beam(V(400, 0, -58.6), 2, 40, 2, RED); g.camc.shake?.(.5); }, cam: [[406, 2, -66], [400, 6, -58], 50] }], ['Ha', '채운! 놓으면 안 돼!', A], ['S0', '당신은 자유야. 미안해. 나머지는 내가 어떻게든 할게.', B]]);
    st.T.fade(1, .4); yield .6; st.grey = false; st.undouble(); st.hide('hawol'); st.T.fade(0, .7);
    yield* st.talk([['S', '구하고 싶었던 거야. 둘 다 서로를. 그래서 둘 다 틀렸고.', { m: { sad: .9 }, c: .9 }], ['S', '떨어지는 하늘을 보면서 나는 여섯 조각으로 나눴어. 한 사람이 다 지지 않게. 그리고 내 몫은… 무서워서 잠갔어.', { m: { sad: .7 }, c: .95 }]]); s.at = [400, 0, -58]; return 'door';
  },
  *door(st) {
    const g = st.g, s = st.s; const c = st.npc('child', 402, -44.6, PI + .3); st.goal('마지막 문으로 간다', '거울의 뜰 앞', [400, -48]); yield st.until(400, -48, 3.4);
    yield* st.talk([['Me', '다 봤어?', { c: 1 }], ['S', '응. 다 봤어.', { m: { sad: .5, relaxed: .3 }, c: .95 }], ['Me', '저 안에 큰 언니가 있어. 언니가 다시 아플까 봐 문을 지키는 거야. 미워하지 마.', { c: 1 }], ['S', '안 미워해. 고맙다고 말하러 가는 거야.', { m: { relaxed: .5 } }], ['Me', '그럼 이거. 콩. 싫어도 하나만.', { c: 1 }], ['S', '…하하. 응.', { m: { happy: .5, sad: .3 } }]], c); st.T.tip(key(g, '이 앞에서는 혼자 싸웁니다. 상대는 채운의 기술을 그대로 씁니다. 받아치면 크게 흔들립니다', '이 앞에서는 혼자 싸웁니다. 상대는 채운의 기술을 그대로 씁니다. 받아치면 크게 흔들립니다')); for (const p of g.party.alive) p.hp = p.maxHp; s.at = [400, 0, -47]; return 'boss';
  },
  *boss(st) {
    const g = st.g, s = st.s, X = 400, Z = 4; st.goal('거울의 뜰로 들어간다', '', [400, -18]); s.at = [400, 0, -47]; st.save(); yield st.until(400, -18, 4); st.T.tip(''); yield* st.show(X, Z);
    yield* st.great({ kind: 'mirror', x: X, z: Z + 6, r: 22, at: [X, Z - 9], goal: ['잠긴 채운', '내가 나를 연다'],
      intro: { len: 18, shots: [[0, [X + 9, 1.4, Z - 10], [X + 6, 2, Z - 7], [X, 2, Z + 8], [X, 1.6, Z + 6], 50, 44], [5.6, [X - 2.2, 1.3, Z + 2.6], [X - 1.2, 1.5, Z + 2.8], [X, 1.42, Z + 6], [X, 1.44, Z + 6], 32], [10.6, [X - .8, 1.5, Z - 7.3], [X + .4, 1.5, Z - 7.4], [X, 1.42, Z - 9], [X, 1.44, Z - 9], 30], [14.4, [X + 6, 1.4, Z - 2], [X + 5, 1.6, Z - 1.6], [X, 1.4, Z - 1.6], [X, 1.4, Z - 1.4], 46]], ev: [[.3, () => g.audio.play('chime2')], [14.8, () => g.audio.play('lock')]], subs: [[.8, 4.2, 'N', '거울마다 같은 얼굴이 비쳤다. 하나만 이쪽을 보고 있었다.'], [5.8, 4.4, 'L6', '돌아가. 여기까지 오면 또 울게 돼. 내가 널 위해 잠갔어.'], [10.8, 3.2, 'S', '알아. 그동안 혼자 지켜 줘서 고마워.'], [14.6, 3, 'L6', '…그런 말 하면, 못 막잖아.']] },
      lines: [[.82, 'L6', '왜 자꾸 일어나. 나는 한 번 넘어지고 못 일어났는데.'], [.56, 'S', '일으켜 준 사람들이 있었어. 너한테도 있어.'], [.30, 'L6', '그 사람들을 떨어뜨린 게 나야!'], [.14, 'S', '우리야. 같이 가자.']] }); return 'end';
  },
  *end(st) {
    const g = st.g, s = st.s; s.at = [400, 0, -47]; st.goal(''); st.T.fade(1, .8); yield 1; g.vfx.clear(); st.wipe(); st.cutting = true; st.clearFolk(); st.put(400, 0, 0); yield* st.double(400, 2.6, PI, 0); st.T.fade(0, 1); const A = { cam: [[401.6, 1.6, -.6], [400, 1.42, 2.6], 32] };
    yield* st.talk([['S0', '…정말 데리고 갈 거야? 무거울 텐데.', A], ['S', '무거우면 바꿔 들지 뭐. 다섯 명이 더 있어.', { m: { relaxed: .6 }, c: .95 }],
      { flag: 'end', ask: [['안아 준다.', [['N', '두 사람의 그림자가 하나로 겹쳤다. 어느 쪽이 먼저 울었는지는 알 수 없었다.', A]]], ['손을 내민다.', [['N', '내민 손을 한참 보다가, 같은 손이 잡았다. 차갑지 않았다.', A]]]] }, ['S0', '하월을 만나면 뭐라고 할 거야?', A], ['S', '밥 먹자고.', { m: { sad: .3, relaxed: .6 }, c: .9 }]]);
    s.sel.end7 = s.flags.end; g.vfx.sigil(V(400, 0, 1.3), 5, 3, WHITE, 0); g.vfx.beam(V(400, 0, 1.3), 3, 40, 3, WHITE); g.audio.play('unlock'); st.T.fade(1, 1); yield 1.3; st.undouble();
    yield* st.show(0, 94); st.put(0, 92, 0); const e = st.cast('serein', 1.3, 94, PI + .5, 13, 1), y = st.cast('yurian', -1.4, 93.8, 2.4, 13, 1), k = st.cast('kaela', 3, 91.4, -1.4, 13, 1), r = st.cast('ria', -3, 91.6, 1.4, 13, 1), t = st.cast('theon', -2.4, 89.6, .9, 13, 1); st.T.fade(0, 1.4);
    yield* st.talk([['Ri', '일어났다! 울면서 웃는다! 고장 난 거야?', { m: { Surprised: .5, happy: .3 }, c: .95 }], ['S', '다 기억나. 유리안이 내 만두를 훔쳐 먹은 것까지.', { m: { happy: .5, sad: .3 }, c: .9 }], ['Yu', '그건 좀 잊어 주지.', { m: { sad: .6, happy: .4 }, c: .9 }], ['Ka', '채운. 다음 명령은.', { c: .95 }], ['S', '명령 말고 부탁. 다 같이, 하월을 데리러 가요.', { m: { relaxed: .5 }, c: .9 }], ['Se', '여섯 번째 열쇠가 돌아왔군. 이제 문은 열린다.', { m: { relaxed: .5 }, c: .95 }], ['Te', '시간은 새벽까지. 하늘 줄이 마지막 한 가닥이야.', { c: .95 }]]);
    for (const q of [e, y, k, r, t]) if (q) q.stay = 0; st.cutting = true; st.T.fade(1, 1); yield 1.2; g.audio.play('toll'); st.T.area('마지막 장', 'CRIMSON LOCK'); yield 4; st.uncast(true); st.T.fade(.55, .6); st.aim(V(-6, 17, 120), V(0, 27, 160), 52); st.finish(); return null;
  },
};
export default { id: 7, name: '마지막 열쇠', solo: 1, need: ['yurian', 'ria', 'kaela', 'theon', 'serein'], lvl: 2.9, order: ORDER, steps: STEPS, stage, props, start: ['open', [400, 0, -172], 'D'], rows: st => [['또 하나의 채운에게', st.s.flags.end === 0 ? '안아 주었다' : '손을 내밀었다']] };
