// Small tools the chapters share.
import * as THREE from 'three';
export const V = (...a) => new THREE.Vector3(...a), PI = Math.PI;
export const pickOf = L => L[Math.random() * L.length | 0];
export function* wrapGen(gen) { for (;;) { const r = gen.next(); if (r.done) return; yield r.value; } }
export const key = (g, pc, mo) => g.input.touch ? mo : pc;
