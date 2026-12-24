// The six who can be played.  Everything that differs between them lives here or in the file of their moves.
import { M } from './moves.js';
import { RED, WHITE, GOLD, CYAN, VIOLET } from './vfx.js';

export const CAST = {
  soe: { id: 'soe', name: '쇄명', title: '심홍의 자물쇠', role: '돌파', element: '봉인', hp: 10000, col: RED, tint: '#ff3448', M, deep: 1, cdE: 7, mark: 'seal', glb: 'crimson-lock.glb', weapon: null,
    skills: { e: ['가시 개화', '우산을 펼쳐 가시를 터뜨린다. 여는 순간 맞으면 받아치기'], r: ['심홍의 자물쇠', '봉인을 그려 주위를 베고 깊은 염원에 든다'], p: ['붉은 봉인', '공격이 봉인을 새긴다. 다섯 번 겹치면 적이 잠긴다'] } },
};
export const WHO = Object.keys(CAST);
