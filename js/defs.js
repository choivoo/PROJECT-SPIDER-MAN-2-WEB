// 누리결 — 블록/재질 정의 (메인 스레드와 워커가 함께 사용)
export const CS = 16, H = 160, SEA = 48, AREA = CS * CS, VOL = AREA * H;
export const idx = (x, y, z) => y * AREA + z * CS + x;

// 텍스처 배열 레이어 순서 (assets/tex/*)
export const LAYERS = ['grass', 'soil', 'forest', 'granite', 'mossrock', 'basalt', 'sand', 'gravel', 'snow', 'clay', 'iron', 'crystal',
  'bark_oak', 'bark_birch', 'bark_pine', 'rings', 'planks', 'hewn', 'brick', 'giwa', 'lantern', 'leather', 'linen', 'steel'];
const L = Object.fromEntries(LAYERS.map((n, i) => [n, i]));
export const LAYER = L;
// 레이어별: 타일 크기(m), 시차 깊이(m), 기본 거칠기, 금속성
export const LAYER_INFO = [
  [2, .05, .92, 0], [2, .06, .95, 0], [2, .05, .88, 0], [2, .10, .82, 0], [2, .09, .9, 0], [2, .09, .74, 0], [2, .02, .93, 0], [2, .07, .62, 0],
  [2, .03, .72, 0], [2, .05, .9, 0], [2, .09, .6, .25], [2, .12, .35, 0], [1.2, .035, .93, 0], [1.2, .008, .8, 0], [1.2, .025, .9, 0], [1, .008, .82, 0],
  [2, .014, .68, 0], [2, .05, .88, 0], [1, .012, .85, 0], [1, .07, .62, 0], [1, .03, .7, 0], [.25, .001, .55, 0], [.25, .001, .95, 0], [.5, .001, .38, .85]];

export const B = { AIR: 0, GRASS: 1, SOIL: 2, GRANITE: 3, MOSS: 4, BASALT: 5, SAND: 6, GRAVEL: 7, SNOW: 8, CLAY: 9, FOREST: 10, BEDROCK: 11,
  IRON: 12, CRYSTAL: 13, PLANK: 14, HEWN: 15, BRICK: 16, GIWA: 17, GLASS: 18, LANTERN: 19,
  LOG_OAK: 20, LOG_BIRCH: 21, LOG_PINE: 22, LOG_MAPLE: 23,          // 놓은 통나무(입방체)
  TRUNK_OAK: 24, TRUNK_BIRCH: 25, TRUNK_PINE: 26, TRUNK_MAPLE: 27,  // 자연 줄기(둥근 형태)
  BRANCH_OAK: 28, BRANCH_BIRCH: 29, BRANCH_PINE: 30, BRANCH_MAPLE: 31,
  LEAF_OAK: 32, LEAF_BIRCH: 33, LEAF_PINE: 34, LEAF_MAPLE: 35,
  FERN: 36, REED: 37, DAISY: 38, COSMOS: 39, STONES: 40,
  WATER: 48 }; // 48 = 수원, 49..55 = 흐르는 물(멀수록 큼), 56 = 떨어지는 물
export const WATER0 = 48, WATERF = 56;

// kind: 0 공기 1 입방체 2 줄기 3 가지 4 잎 5 풀 6 유리 7 물
// t: [윗면, 옆면, 아랫면] 레이어, h: 맨손 채굴 초, tool: 'axe'|'pick'|'spade', s: 소리, drop, light: [따뜻, 차가움]
const D = [];
const def = (id, n, kind, t, h, tool, s, o = {}) => D[id] = Object.assign({ id, name: n, kind, t, h, tool, s, drop: id, light: null, tint: 0 }, o);
def(B.AIR, '', 0, null, 0);
def(B.GRASS, '풀흙', 1, [L.grass, L.soil, L.soil], .75, 'spade', 'grass', { grassy: 1 });
def(B.SOIL, '흙', 1, [L.soil, L.soil, L.soil], .7, 'spade', 'soil');
def(B.GRANITE, '화강암', 1, [L.granite, L.granite, L.granite], 2.6, 'pick', 'stone');
def(B.MOSS, '이끼바위', 1, [L.mossrock, L.mossrock, L.granite], 2.6, 'pick', 'stone');
def(B.BASALT, '현무암', 1, [L.basalt, L.basalt, L.basalt], 3.4, 'pick', 'stone');
def(B.SAND, '모래', 1, [L.sand, L.sand, L.sand], .6, 'spade', 'sand');
def(B.GRAVEL, '강자갈', 1, [L.gravel, L.gravel, L.gravel], .8, 'spade', 'gravel');
def(B.SNOW, '눈', 1, [L.snow, L.snow, L.snow], .45, 'spade', 'snow');
def(B.CLAY, '황토', 1, [L.clay, L.clay, L.clay], .8, 'spade', 'soil');
def(B.FOREST, '낙엽토', 1, [L.forest, L.soil, L.soil], .7, 'spade', 'leaf', { grassy: 1 });
def(B.BEDROCK, '심암', 1, [L.basalt, L.basalt, L.basalt], 1e9, '', 'stone');
def(B.IRON, '철광맥', 1, [L.iron, L.iron, L.iron], 3.6, 'pick', 'stone');
def(B.CRYSTAL, '수정맥', 1, [L.crystal, L.crystal, L.crystal], 3.2, 'pick', 'glass', { light: [0, 11] });
def(B.PLANK, '판재', 1, [L.planks, L.planks, L.planks], 1.2, 'axe', 'wood');
def(B.HEWN, '다듬은 돌', 1, [L.hewn, L.hewn, L.hewn], 2.4, 'pick', 'stone');
def(B.BRICK, '전돌', 1, [L.brick, L.brick, L.brick], 2.2, 'pick', 'stone');
def(B.GIWA, '기와', 1, [L.giwa, L.giwa, L.planks], 1.6, 'pick', 'stone');
def(B.GLASS, '유리', 6, null, .5, '', 'glass');
def(B.LANTERN, '한지등', 1, [L.lantern, L.lantern, L.lantern], .5, 'axe', 'wood', { light: [15, 0], emis: 1 });
const W = ['참나무', '자작나무', '적송', '단풍나무'], bk = [L.bark_oak, L.bark_birch, L.bark_pine, L.bark_oak];
export const TRUNK_R = [.43, .27, .36, .33], BRANCH_R = [.17, .10, .15, .13];
for (let i = 0; i < 4; i++) {
  def(B.LOG_OAK + i, W[i] + ' 통나무', 1, [L.rings, bk[i], L.rings], 1.5, 'axe', 'wood', { log: 1, tint: i == 3 ? 1 : 0 });
  def(B.TRUNK_OAK + i, W[i], 2, [L.rings, bk[i], L.rings], 1.5, 'axe', 'wood', { drop: B.LOG_OAK + i, sp: i, r: TRUNK_R[i], tree: 1, tint: i == 3 ? 1 : 0 });
  def(B.BRANCH_OAK + i, W[i] + ' 가지', 3, [L.rings, bk[i], L.rings], .6, 'axe', 'wood', { drop: B.LOG_OAK + i, sp: i, r: BRANCH_R[i], tree: 1, tint: i == 3 ? 1 : 0 });
  def(B.LEAF_OAK + i, ['참나무 잎', '자작나무 잎', '솔잎', '단풍잎'][i], 4, null, .25, '', 'leaf', { sp: i, fol: i });
}
def(B.FERN, '고사리', 5, null, .05, '', 'leaf', { fol: 4 });
def(B.REED, '억새', 5, null, .05, '', 'leaf', { fol: 5 });
def(B.DAISY, '구절초', 5, null, .05, '', 'leaf', { fol: 6 });
def(B.COSMOS, '코스모스', 5, null, .05, '', 'leaf', { fol: 7 });
def(B.STONES, '돌멩이', 5, null, .1, '', 'gravel', { drop: B.GRAVEL });
for (let i = 0; i <= 8; i++) def(WATER0 + i, '물', 7, null, 1e9, '', 'water', { lvl: i });
export const BLOCKS = D;

// 빠른 조회표
const tab = f => { const a = new Uint8Array(256); for (const d of D) if (d) a[d.id] = f(d) ? 1 : 0; return a; };
export const KIND = new Uint8Array(256); for (const d of D) if (d) KIND[d.id] = d.kind;
export const OPAQUE = tab(d => d.kind == 1);
export const SOLID = tab(d => d.kind == 1 || d.kind == 2 || d.kind == 3 || d.kind == 6 || d.kind == 4);
export const isWater = b => b >= WATER0 && b <= WATERF;
// 물 표면 높이: 수원 .88, 흐름은 점점 낮아짐, 낙수는 가득
export const waterH = b => b == WATERF ? 1 : b == WATER0 ? .88 : .88 - (b - WATER0) * .11;

// 도구와 조합
export const TOOL = { AXE: 200, PICK: 201, SPADE: 202, BUCKET: 203, BUCKET_W: 204, TORCH: 205 };
export const ITEMS = { 200: { name: '돌도끼', tool: 'axe', mul: 4.5 }, 201: { name: '돌곡괭이', tool: 'pick', mul: 5 }, 202: { name: '나무삽', tool: 'spade', mul: 4 },
  203: { name: '물통', }, 204: { name: '물 담은 물통' } };
export const itemName = id => (ITEMS[id] || D[id] || {}).name || '';
export const RECIPES = [
  { out: [B.PLANK, 4], in: [['log', 1]] },
  { out: [TOOL.AXE, 1], in: [['log', 1], [B.GRAVEL, 2]] },
  { out: [TOOL.PICK, 1], in: [['log', 1], [B.GRAVEL, 3]] },
  { out: [TOOL.SPADE, 1], in: [[B.PLANK, 3]] },
  { out: [B.LANTERN, 2], in: [[B.PLANK, 2], ['leaf', 2]] },
  { out: [TOOL.BUCKET, 1], in: [[B.PLANK, 4]] },
  { out: [B.HEWN, 4], in: [['stone', 4]] },
  { out: [B.BRICK, 4], in: [[B.CLAY, 2]] },
  { out: [B.GIWA, 4], in: [[B.CLAY, 2], ['stone', 1]] },
  { out: [B.GLASS, 2], in: [[B.SAND, 2]] },
];
export const GROUPS = { log: [20, 21, 22, 23], leaf: [32, 33, 34, 35], stone: [B.GRANITE, B.BASALT, B.MOSS] };
export const GROUP_NAME = { log: '통나무', leaf: '나뭇잎', stone: '돌' };
export const PALETTE = [B.GRASS, B.SOIL, B.FOREST, B.GRANITE, B.MOSS, B.BASALT, B.SAND, B.GRAVEL, B.CLAY, B.SNOW, B.IRON, B.CRYSTAL, 20, 21, 22, 23, 32, 33, 34, 35,
  B.PLANK, B.HEWN, B.BRICK, B.GIWA, B.GLASS, B.LANTERN, TOOL.BUCKET_W, TOOL.AXE, TOOL.PICK, TOOL.SPADE, B.REED, B.COSMOS, B.DAISY, B.FERN];
