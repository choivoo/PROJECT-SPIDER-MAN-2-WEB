export type HeroId = 'doha' | 'raon';
/** 0 주색, 1 보조색, 2 포인트, 3 어두운 소재, 4 피부, 5 머리카락, 6 발광 */
export type Palette = [number, number, number, number, number, number, number];
export interface Suit { id: string; name: string; desc: string; colors: Palette; level: number; rough: number; metal: number; glow: number }

export const HEROES: Record<HeroId, { name: string; code: string; desc: string; hp: number; suits: Suit[] }> = {
  doha: {
    name: '윤도하', code: '플럼브', hp: 120,
    desc: '전직 크레인 기사. 부두 사고로 물체의 무게를 다루는 힘을 얻었다. 느리지만 묵직하다.',
    suits: [
      { id: 'd0', name: '부두 러너', desc: '낡은 작업복을 고쳐 만든 첫 슈트', colors: [0xe9dfc8, 0x1f6f6b, 0xf08a35, 0x2b2f33, 0xd9a47e, 0x2a1f1a, 0xffb347], level: 1, rough: 0.75, metal: 0.05, glow: 1.6 },
      { id: 'd1', name: '새벽 안개', desc: '회녹색 방수 원단', colors: [0x8fa39a, 0x39504c, 0xe7d36a, 0x20282a, 0xd9a47e, 0x2a1f1a, 0xfff0a0], level: 2, rough: 0.6, metal: 0.1, glow: 1.6 },
      { id: 'd2', name: '주물 공방', desc: '구리판을 덧댄 중장비 슈트', colors: [0xa8623a, 0x3a3f3c, 0x7fd0c0, 0x1d1f20, 0xd9a47e, 0x2a1f1a, 0x8ffff0], level: 4, rough: 0.35, metal: 0.75, glow: 2 },
      { id: 'd3', name: '심야 항로', desc: '밤바다용 저시인성 슈트', colors: [0x25333f, 0x51616b, 0xf2c14e, 0x12171b, 0xd9a47e, 0x2a1f1a, 0xffd76a], level: 6, rough: 0.5, metal: 0.25, glow: 2.2 },
    ],
  },
  raon: {
    name: '서라온', code: '에코', hp: 95,
    desc: '거리 음악가. 들리는 모든 소리를 몸에 모았다가 되돌려 보낸다. 가볍고 빠르다.',
    suits: [
      { id: 'r0', name: '첫 무대', desc: '보랏빛 스트리트 재킷과 바이저', colors: [0x5c4a8a, 0xd8d4e6, 0xb8e04a, 0x24212e, 0x9a6244, 0x15121a, 0xc8ff5a], level: 1, rough: 0.65, metal: 0.05, glow: 2 },
      { id: 'r1', name: '산호 리듬', desc: '여름 버스킹 투어 의상', colors: [0xe8795f, 0xf5e6d0, 0x35a7a0, 0x33303a, 0x9a6244, 0x15121a, 0x7dfff0], level: 2, rough: 0.7, metal: 0.05, glow: 2 },
      { id: 'r2', name: '은빛 잔향', desc: '소리를 튕겨 내는 금속 직물', colors: [0xb4bcc4, 0x4a5560, 0xf26fb0, 0x23262b, 0x9a6244, 0x15121a, 0xff8ad0], level: 4, rough: 0.28, metal: 0.85, glow: 2.4 },
      { id: 'r3', name: '초록 신호', desc: '송신탑을 닮은 야간 슈트', colors: [0x1f4a3e, 0x9fd8b0, 0xf0f06a, 0x101a18, 0x9a6244, 0x15121a, 0xf0ff8a], level: 6, rough: 0.5, metal: 0.2, glow: 2.6 },
    ],
  },
};
export const otherHero = (h: HeroId): HeroId => (h === 'doha' ? 'raon' : 'doha');
