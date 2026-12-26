// Chapter 5, "기계가 꾸는 꿈".  A city that fell asleep on its feet, a factory that dreams in its place, and the mechanic who lay down first.
import { WHITE, GOLD } from './vfx.js'; import { V, PI, key } from './kit.js'; import { gather, hold, light, valves } from './puzzle.js';
const ORDER = ['open', 'city', 'dreams', 'pressure', 'climb', 'mouth', 'press', 'rooms', 'theon', 'boss', 'end'], TOP = 17.4;
const SLEEP = { still: 1, label: '잠든 얼굴을 들여다본다' };
function stage(st, step) {
  const i = ORDER.indexOf(step), T = st.g.town; st.clearFolk(); st.undouble(); st.sol = null; st.grey = false; if (T.id !== 'C') return; T.setTide(false, true); if (step === 'end') return;
  st.crowd([
    ['dream2', -7, 26, .6, '국자를 든 사람', ['국자에서 국이 떨어지다 말고 굳어 있다. 숨은 고르다.', '입술이 움직인다. 「소금… 조금만 더….」'], SLEEP],
    ['dream3', 19, 34, -2.2, '편지를 든 사람', ['봉투에 우표가 반쯤 붙어 있다. 엄지로 누르던 채로 잠들었다.', '입가가 웃고 있다. 좋은 꿈인 것 같다.'], SLEEP],
    ['dream4', -10, 84, 1.9, '계단을 쓸던 사람', ['빗자루에 기대어 서 있다. 발등에 먼지가 앉았다.', '「다 쓸면 집에 가야지….」 열흘째 같은 계단이다.'], SLEEP],
    ['folk5', 3.2, -30, 2.4, '짐꾼', i < 9 ? ['저 도시에 짐을 내려놓으면 아침마다 없어져. 기계가 받아 가는 거였어. 품삯도 꼬박꼬박 놓여 있더라고.', '난 안 들어가. 하품이 옮을까 봐.'] : ['굴뚝 연기가 사람 냄새로 바뀌었어. 밥 짓는 냄새.']],
  ]);
}
function props(st) {
  const s = st.s; if (st.g.town.id !== 'C') return; const note = (k, x, z, yaw, lines, y) => { if (!s.flags[k]) st.thing('stele', x, y ?? st.gy(x, z), z, { yaw, label: '비석을 읽는다', use: () => { s.flags[k] = 1; st.aside(st.talk(lines)); } }); };
  note('nd1', -5.4, -8, .8, [['P', '기계도시 근무 수칙. 기계는 쉬지 않는다. 그러니 사람이 쉬어야 한다.'], ['Yu', '좋은 도시였네.', { m: { relaxed: .4 } }]]);
  note('nd2', 27.6, 84, -2.2, [['P', '정비공을 찾습니다. 손이 따뜻할 필요는 없음. 밤에 혼자 있어도 괜찮은 분.'], ['P', '그 아래에 삐뚤빼뚤한 글씨. 「나. 테온.」', { c: 1 }]]);
  note('nd3', 393.4, 27.6, 2.5, [['P', '지하 공장 안내. 가운데는 압착실, 서쪽은 증기실, 동쪽은 표본실. 가장 깊은 곳은 기관실. 기관실에서는 목소리를 낮출 것.']], 0);
  note('nd4', 389, 114, 2.4, [['P', '꿈 기록 1. 오늘은 빵 굽는 사람이 되었다. 손이 따뜻했다.'], ['P', '꿈 기록 9. 오늘은 할머니가 되었다. 무릎이 아픈데 아이들이 자꾸 뛰어왔다. 좋았다.'], ['P', '꿈 기록 212. 전부 내 꿈이 아닌 건 알고 있다.', { c: 1 }]], 0);
}
const STEPS = {
  *open(st) {
    const g = st.g, p = g.me; g.audio.lv = 0; st.goal(''); p.pos.set(0, 0, -42); p.yaw = 0; yield* st.show(8, 62); yield* st.show(0, -20); st.cast('yurian', -1.7, -43, 0); st.cast('kaela', 1.9, -43.4, 0); st.cast('ria', -.4, -44.6, 0); const c = st.npc('chorong', 1.2, -38, PI);
    yield* st.cut({ len: 34, yaw: 0, ev: [[0, () => g.audio.play('clank')], [6, () => g.audio.play('tick')], [13, () => { p.gazeAt = V(8, 26, 62); g.audio.play('groan'); }], [21, () => { p.gazeAt = null; }], [28, () => { st.T.area('제5장', '기계가 꾸는 꿈'); g.audio.play('toll'); g.audio.lv = 1; }, 1]],
      shots: [[0, [-24, 26, 4], [-16, 22, 8], [8, 14, 62], [8, 12, 62], 50, 46], [7, [-9.6, 1.6, 29.4], [-9, 1.6, 28.6], [-7, 1.15, 26], [-7, 1.15, 26], 38, 32], [13.4, [2.4, 1.4, -39.6], [2, 1.5, -39.8], [0, 1.5, -42], [0, 1.5, -42], 36, 32], [21.4, [-1.4, 1.2, -40.4], [-.9, 1.1, -40], [1.2, .95, -38], [1.2, .95, -38], 36], [28.4, [-5, 6, -54], [-3, 4.6, -51], [2, 9, 0], [2, 11, 0], 54]],
      subs: [[.8, 5.4, 'N', '굴뚝마다 연기가 올랐다. 톱니는 돌고, 창문은 환했다. 말소리만 없었다.'], [7.4, 5, 'N', '사람들은 서 있었다. 국을 뜨다가, 편지를 부치다가, 계단을 쓸다가. 그대로.'], [13.6, 3, 'X', '…일어나지 마…. 아직…. 일어나지 마….'], [17, 3.8, 'S', '이번에는 내 목소리가 아니야. 도시 전체가 말하고 있어.'], [21.6, 5.4, 'En', '들었죠! 들었죠! 저만 들리는 줄 알고 귀를 세 번이나 씻었어요!']], end: () => { p.stop(); p.gazeAt = null; p.pos.set(0, 0, -40); g.audio.lv = 1; } }); c.gone = false; return 'city';
  },
  *city(st) {
    const g = st.g, s = st.s; st.npc('chorong', -3.4, 17, 2.8); st.goal('기계도시로 들어간다', '태엽 광장 앞', [-2, 14]); yield st.until(-2, 14, 4); const c = st.folk.chorong;
    if (!s.flags.g1) { yield* st.fight({ x: 0, z: 27, r: 11, toast: '순찰하던 톱니병이 이쪽을 본다', waves: [[['cogman', -4, 4], ['cogman', 4, 4]], [['cogman', -5, 3], ['cogman', 5, 3], ['cogman', 0, 6]]] }); s.flags.g1 = 1; }
    yield* st.talk([['En', '쟤들 원래 착해요. 넘어진 사람 일으켜 주고, 우산 씌워 주고. 그런데 열흘 전부터 깨우려는 사람만 보면 덤벼요.', { c: 1, f: 'sad' }], ['Ka', '지키는 것이다. 나는 안다. 저건 문지기의 발이다.', { m: { sad: .2 }, c: .95 }], ['S', '누구한테서 지키는 거죠?'], ['En', '모르겠어요. 저도 자고 있었어야 하는데, 그날 몰래 항구에 놀러 갔었거든요. 혼날까 봐 늦게 왔더니 혼낼 사람이 다 자고 있었어요.', { f: 'sad' }],
      { flag: 'ask5', ask: [['혼자 무서웠겠다.', [['S', '열흘 동안 혼자였구나. 무서웠겠다.', { m: { sad: .5 } }], ['En', '…조금요. 그래서 매일 기름을 쳤어요. 멈추면 진짜 끝일 것 같아서.', { f: 'sad' }]]], ['정비공이 있지 않았어?', [['S', '이 도시에는 정비공이 있다고 들었어.'], ['En', '테온 선생님이요! 우리 선생님이에요. 밤마다 공장 제일 밑에서 일하는데, 그날 이후로 안 올라와요.', { f: 'plain' }]]]] },
      ['Yu', '테온이라면 내가 좀 알아. 나사 하나 빠진 녀석이야. 농담이 아니라, 진짜로 하나 빠져 있어.', { m: { relaxed: .5 } }], ['Ri', '있지, 이 사람들 꿈에서 소리가 나. 가까이 가면 들려.', { m: { relaxed: .3 } }]], c); s.at = [0, 0, 20]; return 'dreams';
  },
  *dreams(st) {
    const g = st.g, s = st.s, L = [[['N', '빵 냄새가 났다. 화덕 앞에서 누군가 노래를 흥얼거린다. 손이, 따뜻하다.'], ['S', '저 사람은 국을 끓이고 있는데. 꿈에서는 빵을 굽네.']], [['N', '아이 셋이 무릎으로 뛰어든다. 넘어질 뻔하면서 웃는다.'], ['Ka', '이 사람에게는 아이가 없다. 편지에 그렇게 쓰여 있다.', { m: { sad: .2 } }]], [['N', '긴 복도를 걷는다. 발소리가 쇳소리다. 창에 비친 얼굴이 없다.'], ['Yu', '…이건 사람 꿈이 아니야. 남의 꿈을 빌려 꾸고 있어. 한 사람이, 전부를.', { m: { Surprised: .3 } }]]];
    st.goal('잠든 사람들의 꿈을 듣는다', '세 사람 곁에 떠 있는 빛', [-6, 28]); yield* gather(st, [[-5.4, 27.6], [17, 35.6], [-8.4, 86]], '들은 꿈', { label: '꿈에 귀를 댄다', mark: 1, title: '잠든 사람들의 꿈을 듣는다', each: i => st.aside(st.talk(L[i])) }); yield () => !st.side;
    yield* st.talk([['S', '도시 사람들의 꿈을 누가 대신 꾸고 있어. 그러면 저 사람들 머릿속에는 지금 뭐가 있지?', { m: { sad: .3 } }], ['Ri', '아무것도. 텅 비었어. 그래서 조용한 거야.', { m: { sad: .6 } }], ['Yu', '지금 깨우면 빈 채로 일어나. 「일어나지 마」가 그런 뜻이었나.', { m: { sad: .4 } }]]); s.at = [-4, 0, 80]; return 'pressure';
  },
  *pressure(st) {
    const g = st.g, s = st.s; const c = st.npc('chorong', -14.4, 60, 1.2); st.goal('초롱에게 간다', '공장 입구 앞', [-13, 61]); yield st.until(-13, 61, 4); if (!s.flags.v1) yield* st.talk([['En', '공장 문은 압력으로 잠겨 있어요. 지렛대 셋으로 등 넷을 다 켜야 하는데, 하나를 당기면 옆에 것까지 같이 바뀌어요!', { c: 1 }], ['En', '그리고 문이 열려도 승강 허가가 있어야 해요. 허가 기적은 선생님 작업실에 있고요. 저기, 위에요. 저 위.', { f: 'sad' }], ['Ka', '떠 있군.', { c: .95 }], ['En', '떠 있죠.', { c: 1 }]], c);
    st.goal('압력등 넷을 모두 켠다', '지렛대 하나가 여러 등을 바꾼다', [-12, 48]); st.T.tip('지렛대를 당기면 이어진 등이 켜지거나 꺼집니다. 네 등을 모두 켜세요'); yield* valves(st, { levers: [[-15, 48, .8, [0, 1]], [-8, 44, .3, [1, 2]], [-1, 42, 0, [2, 3, 0]]], lamps: [[-17, 52], [-12, 45.4], [-4.6, 42.4], [3.4, 41]], on: [0, 0, 1, 0], done: '공장 문에 압력이 들어왔다' }); st.T.tip(''); s.flags.v1 = 1; s.at = [-6, 0, 47]; return 'climb';
  },
  *climb(st) {
    const g = st.g, s = st.s; st.goal('떠 있는 작업실로 오른다', '동쪽 철계단부터 발판을 따라', [128, 76, TOP]); st.T.tip(key(g, '발판 사이는 Space로 뜁니다. 떨어지면 공중에서 Space를 다시 눌러 활강합니다', '발판 사이는 점프로 건넙니다. 떨어지면 공중에서 점프를 다시 눌러 활강합니다')); yield () => g.me.pos.y > TOP - .4 && st.near_(130, 77, 7) && !st.side; st.T.tip(''); s.at = [129, TOP, 76]; st.save();
    if (!s.flags.wk) { yield* st.talk([['N', '작업실은 비어 있었다. 의자 하나, 컵 하나, 그리고 벽을 가득 채운 이름표. 도시 사람들의 이름이었다.'], ['S', '이름마다 메모가 붙어 있어. 「소금을 많이 넣음」 「계단을 두 번 쓺」 「웃을 때 코를 찡그림」.', { m: { relaxed: .4 } }], ['Yu', '걔는 사람 구경이 취미였거든. 자기는 못 하는 걸 다 적어 놨어.', { m: { sad: .3, relaxed: .3 } }], ['Ri', '맨 아래에 네 이름도 있어. 「채운. 거짓말할 때 눈을 안 피함」.', { m: { Surprised: .3 } }], ['S', '…칭찬이 아니네.', { m: { sad: .5 } }]]); s.flags.wk = 1; }
    st.goal('교대 기적을 울린다', '작업실 앞의 지렛대', [126.6, 79.4, TOP]); let ok = 0; const t = st.thing('lever', 126.6, TOP, 80.4, { yaw: PI, r: 2.6, free: 1, label: '교대 기적을 울린다', use: () => { ok = 1; t.sw = .5; } }); yield () => ok && !st.side; g.audio.play('toll'); g.camc.shake?.(.3); g.vfx.flare(V(126.6, TOP + 3, 80.4), 9, .7, GOLD); yield 1.6; st.drop(t);
    yield* st.talk([['X', '…교대…. 교대 시간…. 안 돼…. 아직 다 못 돌려줬어….'], ['Ka', '교대를 거부하고 있다. 저 마음도 안다.', { m: { sad: .4 } }], ['S', '「못 돌려줬다」고 했어. 뺏은 게 아니라 맡아 둔 거야.', { m: { Surprised: .3 } }]]); st.cutting = true; g.audio.play('clank'); st.T.fade(1, .6); yield .9; st.put(-18, 70, -PI / 2); s.at = [-17, 0, 70]; yield* st.show(-24, 70); st.cutting = false; st.T.fade(0, .7); g.hud.toast('쇠사슬 승강기가 공장 앞에 닿았다'); return 'mouth';
  },
  *mouth(st) {
    const g = st.g, s = st.s; const c = st.npc('chorong', -15.6, 74.6, -2.4); st.goal('공장 문 앞을 지킨다', '기적 소리에 몰려온다', [-12, 71]); yield st.until(-12, 71, 6); yield* hold(st, { x: -9, z: 71, r: 11, sec: 40, every: 13, title: '문이 다 열릴 때까지 버틴다', toast: '문이 열리는 동안 버틴다', end: '문이 열렸다', waves: [[['cogman', 5, 5], ['cogman', 5, -5], ['cogman', 7, 0]], [['presser', 6, 0], ['cogman', 0, 7]], [['cogman', 4, 6], ['cogman', 4, -6], ['cogman', 7, 0]]] });
    yield* st.talk([['En', '저도 갈래요! 아니, 안 갈래요. 아니….', { c: 1, f: 'sad' }], ['S', '여기서 도시를 지켜 줘. 사람들이 일어나면 처음 보는 얼굴이 필요할 거야.', { m: { relaxed: .5 } }], ['En', '…네! 저, 웃는 연습 해 둘게요!', { f: 'smile' }]], c); st.goal('지하 공장으로 내려간다', '열린 문', [-20.6, 70]); yield st.until(-20.6, 70, 2.6); return 'press';
  },
  *press(st) {
    const g = st.g, s = st.s; st.cutting = true; st.T.fade(1, .6); yield .8; g.audio.play('slam'); st.put(400, 17.4, 0, 0); s.at = [400, 0, 18]; st.save(); yield* st.show(400, 40); st.cutting = false; g.camc.snap(); st.T.fade(0, .8); st.T.area('잠들지 않는 공장', '기계도시 지하'); st.goal('압착실로 간다', '불빛이 뛰는 쪽', [400, 48]); yield st.until(400, 48, 4);
    if (!s.flags.g2) { yield* st.fight({ x: 400, z: 62, r: 15, toast: '야간 근무조가 돌아선다', waves: [[['cogman', -6, 4], ['cogman', 6, 4], ['cogman', 0, 8]], [['presser', 0, 7], ['cogman', -7, -2], ['cogman', 7, -2]], [['presser', -6, 6], ['presser', 6, 6]]] }); s.flags.g2 = 1; s.at = [400, 0, 58]; st.save(); }
    yield* st.talk([['Yu', '이상해. 압착기 아래에 뭐가 있나 봐. 철판이 아니야.', { m: { Surprised: .2 } }], ['Ri', '빛이야. 얇게 눌러 펴고 있어. 책장처럼.'], ['S', '기억을 접어서 보관하는 거구나. 부서지지 않게.', { m: { sad: .3, relaxed: .2 } }]]); return 'rooms';
  },
  *rooms(st) {
    const g = st.g, s = st.s;
    if (!s.flags.r1) { st.goal('서쪽 증기실의 압력을 맞춘다', '지렛대 넷, 등 다섯', [364, 62]); st.sol = { path: [[400, 62], [381, 62], [368, 62], [362, 62]], x: 361, z: 62 }; yield st.until(362, 62, 4); st.sol = null; yield* valves(st, { levers: [[351, 54.6, .9, [0, 1, 2]], [361, 54.6, -.2, [1, 3]], [361, 69.4, PI + .2, [2, 4]], [351, 69.4, 2.2, [0, 4]]], lamps: [[348, 62], [355, 57], [356, 62], [355, 67], [350, 66]], on: [1, 1, 0, 0, 0], done: '증기가 제 길을 찾았다' }); s.flags.r1 = 1; s.at = [362, 0, 62]; st.save(); }
    if (!s.flags.r2) { st.goal('동쪽 표본실의 빛을 잇는다', '프리즘을 돌려 빛을 가운데로', [436, 62]); st.sol = { path: [[368, 62], [381, 62], [400, 62], [419, 62], [432, 62], [438, 62]], x: 438, z: 62 }; yield st.until(438, 62, 4); st.sol = null; yield* light(st, { from: [437, 55, 2], to: [444, 62], posts: [{ x: 451, z: 55, a: 5, want: 0 }, { x: 451, z: 69, a: 2, want: 6 }, { x: 444, z: 69, a: 1, want: 4 }], done: '기관실로 가는 문이 열렸다' }); s.flags.r2 = 1; s.at = [438, 0, 62]; st.save(); }
    st.goal('더 깊이 내려간다', '북쪽 통로', [400, 96]); st.sol = { path: [[432, 62], [419, 62], [400, 64], [400, 81], [400, 96]], x: 400, z: 96 }; yield st.until(400, 96, 3); st.sol = null; return 'theon';
  },
  *theon(st) {
    const g = st.g, s = st.s; s.at = [400, 0, 97]; st.save(); yield* st.fetch_('theon'); st.cutting = true; st.T.fade(1, .5); yield .7; yield* st.show(400, 107); st.put(400, 100, 0, 0); let t = st.cast('theon', 400, 112, PI, 0, 1); t.yaw0 = PI; yield* st.double(401.8, 109.6, -.6, 0); if (st.echo) st.echo.yaw = st.echo.yaw0 = -.65; st.grey = true; st.T.fade(0, 1); g.audio.play('chime2');
    const A = { cam: [[400.9, 1.6, 109.2], [400, 1.45, 112], 32] }, B = { cam: [[399.6, 1.6, 110.6], [401.8, 1.42, 109.6], 32] };
    yield* st.talk([['N', '가장 깊은 곳에도 열흘 전의 소리가 고여 있었다.', { cam: [[405.4, 2.8, 103], [400, 1.4, 112], 46] }], ['Te', '그러니까, 하늘 줄이 끊어지면 기억이 제일 먼저 날아간다?', A], ['S0', '응. 도시 하나가 통째로. 사람은 살아도 자기가 누군지 모르게 돼.', B], ['Te', '그걸 내가 전부 받아 두라고. 삼만 명을. 나 혼자.', A], ['S0', '…너밖에 없어. 사람 머리로는 못 담아.', B], ['Te', '너 거짓말할 때 눈 안 피하더라. 지금도 안 피하네. 뭐가 거짓말이야.', A], ['S0', '…「괜찮을 거야」. 그 부분.', B], ['Te', '하. 좋아. 그럼 나도 하나. 「하나도 안 무섭다」.', A]]);
    st.T.fade(1, .3); yield .5; st.grey = false; st.undouble(); st.T.fade(0, .6); g.audio.play('groan');
    yield* st.talk([['N', '회색이 걷히자 그 사람이 그대로 서 있었다. 등에 굵은 관을 꽂고, 눈을 감은 채로.', { cam: [[402.4, 1.5, 107], [400, 1.4, 112], 38] }], ['Yu', '제일 먼저 잠든 게 너였구나. 바보야.', { m: { sad: .7 } }], ['S', '테온 씨. 저예요. 눈 안 피하는 사람.', { m: { sad: .5 }, c: .95 }], ['Te', '…교대 시간… 아니라니까….', { c: .95 }], ['S', '아직 못 돌려줬죠. 같이 돌려줘요. 삼만 명, 다섯이서 하면 육천 명씩이에요.', { m: { relaxed: .4 } }], ['Te', '…계산이 맞네.', { c: .9, m: { relaxed: .3 } }], ['N', '눈꺼풀 아래에서 노란 불이 켜졌다. 관이 하나씩 떨어져 나갔다.', { do: () => { g.audio.play('zap'); g.vfx.sparks(V(400, 1.5, 112.3), 40, 8, { c: [3, 2.2, .6], h: [3, 3, 2] }); }, cam: [[401.4, 1.5, 109.8], [400, 1.45, 112], 30] }],
      ['Te', '아, 목 뻐근해. 나 며칠 잤어?', { m: { Surprised: .3 } }], ['Ka', '열흘.', { c: .95 }], ['Te', '열흘 무급 야근이네. 어디 보자, 채운. 기억은… 없는 얼굴이고.', { c: .95, m: { relaxed: .4 } }],
      { flag: 'the', ask: [['무섭지 않았어요?', [['Te', '무서웠지. 그런데 삼만 명이 되어 보니까, 다들 매일 조금씩 무섭더라고. 그래서 그냥 같이 무서워했어.', { m: { relaxed: .5 } }]]], ['무슨 꿈을 꿨어요?', [['Te', '빵을 구웠어. 손이 따뜻하더라. 깨기 싫었다는 건 비밀이고.', { m: { relaxed: .6 } }]]]] },
      ['Te', '감동은 나중에. 문제가 있어. 내가 빠져나왔으니까, 저 안쪽 기관은 지금 삼만 명 꿈을 혼자 꾸고 있어. 잠버릇이 아주 나빠.', { m: { angry: .2 } }], ['Ri', '땅이 숨을 쉬어. 아주 크게!', { m: { Surprised: .5 } }], ['Te', '터뜨리지 말고, 지치게 해. 푹 자면 순해져. 나처럼.', { m: { happy: .3 } }]]); t.stay = 0; st.uncast(true); st.join('theon'); yield 2.2; st.T.tip(key(g, '테온의 E는 적의 강인도를 크게 깎습니다. 향로에서 세 사람을 고를 수 있습니다', '테온의 E는 적의 강인도를 크게 깎습니다. 향로에서 세 사람을 고릅니다')); s.at = [400, 0, 112]; return 'boss';
  },
  *boss(st) {
    const g = st.g, s = st.s, X = 400, Z = 160; s.at = [400, 0, 112]; st.save(); st.goal('기관실로 들어간다', '숨 쉬는 문 너머', [400, 132]); st.sol = { path: [[400, 116], [400, 124], [400, 133]], x: 400, z: 132 }; yield st.until(400, 131, 3); st.sol = null; st.T.tip(''); st.cutting = true; yield* st.show(X, Z); st.cutting = false;
    yield* st.great({ kind: 'dreamer', x: X, z: Z + 7, r: 22, at: [X, Z - 14], goal: ['꿈꾸는 기관', '삼만 명의 꿈을 재운다'],
      intro: { len: 19, shots: [[0, [X + 13, 9, Z - 16], [X + 9, 7, Z - 12], [X, 3, Z + 7], [X, 3, Z + 7], 52, 46], [6, [X - 5, 1, Z - 3], [X - 3, 1.6, Z - 2.4], [X, 3, Z + 7], [X, 3.4, Z + 7], 46], [12, [X - .8, 1.5, Z - 12.3], [X + .4, 1.5, Z - 12.4], [X, 1.42, Z - 14], [X, 1.44, Z - 14], 30], [15.4, [X + 3.4, 1, Z - 4], [X + 1, 2, Z - 5], [X, 3, Z + 7], [X, 3.6, Z + 7], 50]], ev: [[.3, () => g.audio.play('heart')], [3, () => g.audio.play('heart')], [6.2, () => g.audio.play('groan')], [15.6, () => { g.bosses.dreamer.play('roar'); g.audio.play('clank'); }]], subs: [[1, 4.4, 'N', '방 하나를 채운 심장이 뛰고 있었다. 박자마다 다른 사람의 목소리가 샜다.'], [6.4, 4.6, 'L4', '빵이 탄다. 편지가 늦는다. 아이가 운다. 일어나야 하나. 일어나면 안 되나.'], [12.2, 2.8, 'S', '조금만 더 자요. 우리가 하나씩 데려갈게요.'], [15.8, 3, 'L4', '깨우지 마. 깨우지 마. 깨우지 마.']] },
      lines: [[.84, 'Te', '김이 돌 때는 틈을 따라 같이 돌아.'], [.60, 'L4', '나는 삼만 명인데. 왜 이렇게 조용하지.'], [.42, 'Te', '바닥에 번개 고리가 뜨면 빈 곳으로. 안팎이 번갈아 와.'], [.20, 'S', '거의 다 왔어. 이제 자도 돼!']] }); return 'end';
  },
  *end(st) {
    const g = st.g, s = st.s; s.at = [400, 0, 112]; st.goal(''); st.T.fade(1, .8); yield 1; g.vfx.clear(); st.wipe(); st.cutting = true; st.clearFolk(); if (g.me.who !== 'chae') g.party.put(g.party.men.chae); st.uncast(true); st.put(400, 150, 0, 0); const t = st.cast('theon', 401.8, 151, -.5, 0, 1), y = st.cast('yurian', 398.2, 149.4, .4, 0, 1); st.T.fade(0, 1);
    yield* st.talk([['Te', '잔다. 이제 아주 고르게. 자장가는 내가 불렀어야 했는데 음치라서.', { c: .95, m: { relaxed: .5 } }], ['S', '저 안에 있는 기억, 이제 돌려줄 수 있어요?'], ['Te', '돌려주지. 그런데 열흘 동안 섞였어. 빵집 주인 꿈에 할머니 무릎이 들어가 있는 식으로. 골라내려면 정해야 해.', { c: .95 }],
      { flag: 'end', ask: [['원래대로 깨끗이 나눠 준다.', [['S', '각자 자기 것만 돌려줘요. 섞인 건 우리가 기억할게요.', { m: { relaxed: .4 } }], ['Te', '그럼 섞인 꿈은 내가 가질래. 처음으로 내 꿈이라고 부를 만한 거라서.', { m: { relaxed: .6 }, c: .9 }]]], ['조금 섞인 채로 돌려준다.', [['S', '조금 섞여도 괜찮지 않을까요. 남의 무릎이 아픈 걸 아는 도시도 나쁘지 않아요.', { m: { relaxed: .5 } }], ['Te', '하. 삼만 명이 서로 안부를 묻겠네. 시끄러워지겠다. 좋아.', { m: { happy: .5 }, c: .9 }]]]] },
      ['Te', '아, 그리고 이거. 네가 맡긴 네 번째 열쇠. 심장 태엽인데, 내가 하나 빠진 채로 산 게 이것 때문이야.', { c: .95 }], ['Yu', '…나사가 아니라 태엽이었네.', { m: { sad: .3, relaxed: .4 } }], ['S', '그럼 이걸 돌려주면 당신은….', { m: { sad: .6 } }], ['Te', '멀쩡해. 하나 빠진 채로 꽤 잘 웃거든.', { m: { happy: .5 } }]], undefined, { hold: 1 });
    s.sel.end5 = s.flags.end; t.stay = y.stay = 0; st.T.fade(1, 1); yield 1.3; st.uncast(true); st.clearFolk(); yield* st.show(8, 62); st.put(-8, 31, 0); const c = st.npc('chorong', -5.4, 32.8, -2.4), a = st.npc('dream2', -8.6, 34.4, PI - .2), b = st.npc('dream3', -11, 33.6, 2.6), T = st.cast('theon', -6.2, 30, .2, 0, 1); a.frozen = b.frozen = false; st.T.fade(0, 1);
    yield* st.talk([['Dr', '어머, 국이 다 식었네. …내가 얼마나 서 있었지?', { c: 1 }], ['En', '안녕하세요! 좋은 아침이에요! 열흘 만의 아침이에요!', { c: 1, f: 'smile' }], ['Dr', '이상하네. 나 빵을 구운 적이 없는데, 굽는 법을 알 것 같아.', { c: 1, f: 'smile' }], ['Te', '…레시피는 소금 많이.', { c: .95, m: { relaxed: .7 } }], ['En', '선생님! 왜 이제 와요! 기름 떨어졌단 말이에요!', { c: 1, f: 'sad' }], ['Te', '잘했다, 수습. 이제 수습 아니다.', { c: .95, m: { relaxed: .6 } }]], a); st.cutting = true; g.audio.play('toll'); g.vfx.beam(V(0, 0, 164), 5, 70, 5, WHITE);
    yield* st.talk([['N', '도시 북쪽 끝, 부서진 계단 위로 흰 빛이 내리꽂혔다. 구름이 갈라지고 목소리가 내려왔다.', { cam: [[-14, 5, 112], [0, 26, 164], 54] }], ['Se', '하늘 관청의 이름으로 알린다. 선을 끊은 자, 채운. 재판에 출석하라.', { cam: [[-5, 2, 140], [0, 34, 168], 50] }], ['Yu', '…저 목소리. 세레인이야.', { m: { Surprised: .5 } }], ['S', '「선을 끊은 자」. …내가?', { m: { Surprised: .4, sad: .4 }, c: .9 }], ['Ka', '가지 않아도 된다.', { c: .95 }], ['S', '갈래요. 알고 싶어요. 내가 뭘 했는지.', { m: { sad: .3, angry: .2 }, c: .85 }]]);
    T.stay = 0; st.cutting = true; st.T.fade(1, 1); yield 1.2; g.audio.play('toll'); st.T.area('다음 장', '붉은 월식'); yield 4; st.uncast(true); st.clearFolk(); st.T.fade(.55, .6); st.aim(V(-14, 5, 112), V(0, 26, 164), 54); st.finish(); return null;
  },
};
export default { id: 5, name: '기계가 꾸는 꿈', need: ['yurian', 'ria', 'kaela'], lvl: 2.5, order: ORDER, steps: STEPS, stage, props, start: ['open', [0, 0, -42], 'C'], rows: st => [['채운의 선택', st.s.flags.end === 0 ? '꿈을 깨끗이 나눠 주었다' : '조금 섞인 채로 돌려주었다']] };
