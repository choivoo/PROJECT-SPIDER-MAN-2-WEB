import { Game, START_HEARTS } from './game.js';
import { View } from './view.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { clamp } from './wave.js';

const $ = id => document.getElementById(id), body = document.body;
const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* 비공개 모드 등 */ } },
};
const num = n => Math.floor(n).toLocaleString('ko-KR');
const coarse = matchMedia('(pointer: coarse)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

function fail(text) { $('fail').textContent = text; $('fail').hidden = false; }

// 처음 손가락이 닿으면 터치 화면으로, 키보드를 누르면 키보드 화면으로 바꿉니다
const setTouch = on => body.classList.toggle('is-touch', on);
setTouch(coarse);
addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') setTouch(true); }, true);
addEventListener('keydown', e => { if (e.key.startsWith('Arrow') || e.key === ' ') setTouch(false); }, true);
for (const t of ['contextmenu', 'gesturestart', 'dblclick']) addEventListener(t, e => e.preventDefault());

// 호스팅 서비스가 오른쪽 아래에 붙이는 배지에 버튼이 가려지지 않게 합니다
const badge = () => document.documentElement.classList.toggle('badge', !!document.querySelector('script[data-nf-variant]'));
badge(); addEventListener('load', badge);

let view, game, input, last = 0, slow = -1500, frames = 0, paused = false;
const sound = new Sound(store.get('wave-sound', '1') === '1');

const setMode = m => { if (body.dataset.mode !== m) body.dataset.mode = m; };

// ---- 화면 숫자. 바뀐 것만 다시 씁니다 ----
const shown = {};
const put = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } };
$('hearts').innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 21C5 15 2 12 2 8a5 5 0 0 1 10-2 5 5 0 0 1 10 2c0 4-3 7-10 13z"/></svg>'.repeat(START_HEARTS);

function hud(g) {
  put('score', num(g.score));
  put('mult', `x${g.multiplier}`); $('mult').dataset.x = g.multiplier;
  [...$('hearts').children].forEach((h, i) => h.classList.toggle('lost', i >= g.hearts));
  put('height', String(Math.round(g.height)));
  put('where', `${g.level + 1}단계, ${num(g.x)}m`);
  put('speed', String(Math.round(g.speedKmh)));
  const far = clamp((g.q + .8) / 6.8);                             // 1 = 안전, 0 = 삼켜짐
  put('gap', `${Math.max(0, Math.round((g.q + .8) * g.height))}m`);
  $('curl').setAttribute('transform', `translate(${(20 + (1 - far) * 222).toFixed(1)} ${(38 - 38 * (1.25 - far * .5)).toFixed(1)}) scale(${(1.25 - far * .5).toFixed(3)})`);
  $('danger').classList.toggle('hot', g.q < 1.2 || g.rushT > 0);
  $('fuel').style.transform = `scaleX(${g.energy.toFixed(3)})`;
  $('tBoost').style.setProperty('--e', g.energy.toFixed(3));
  body.classList.toggle('boosting', g.boosting);
  $('edge').classList.toggle('rush', g.mode === 'play' && g.rushT > 0);
}

function replay(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
function say(text, tone = '') { const el = $('say'); el.className = tone; el.textContent = text; replay(el, 'show'); }

function handle(g) {
  if (g.mode === 'title') return;
  for (const e of g.events) {
    if (e.type === 'say') say(e.text, e.tone);
    else if (e.type === 'jump' && e.lip) say(body.classList.contains('is-touch') ? '에어! 옆으로 밀어 스핀' : '에어! ← → 스핀');
    else if (e.type === 'pop') {
      const s = document.createElement('span');
      s.textContent = e.text; s.onanimationend = () => s.remove();
      $('pops').append(s);
      while ($('pops').children.length > 3) $('pops').firstChild.remove();
    } else if (e.type === 'hit') { replay($('edge'), 'hit'); navigator.vibrate?.(60); }
    else if (e.type === 'wipeout') { store.set('wave-best', g.best); navigator.vibrate?.([90, 40, 180]); setMode('wipeout'); }
    else if (e.type === 'over') results(g);
  }
}

function results(g) {
  $('cause').textContent = g.cause;
  $('final').textContent = num(g.score);
  $('newBest').hidden = !g.newBest;
  $('stats').innerHTML = [['거리', `${num(g.x)}m`], ['파도', `${Math.round(g.height)}m`], ['링', `${g.rings}개`], ['최장 배럴', `${g.tubeBest.toFixed(1)}초`], ['최고 점수', num(g.best)]]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  setMode('over'); replay($('over'), 'in');
  if (!body.classList.contains('is-touch')) $('again').focus({ preventScroll: true });
}

// ---- 흐름 ----
function start() {
  sound.unlock();
  document.activeElement?.blur();                                // 버튼에 남은 포커스가 스페이스바를 가로채지 않게
  game.start(); view.reset(true); input.clear();
  paused = false; $('pops').textContent = '';
  setMode('play');
  say(body.classList.contains('is-touch') ? '왼쪽 화면을 위아래로 끌어 파도를 타세요' : '↑ ↓ 로 오르내리며 속도를 만드세요');
}
function pause(on) {
  if (on ? game.mode !== 'play' || paused : !paused) return;
  paused = on; input.clear();
  setMode(on ? 'paused' : 'play');
  if (on) { if (!body.classList.contains('is-touch')) $('resume').focus(); } else { sound.unlock(); last = performance.now(); }
}
function camera() { view.camMode ^= 1; $('optCam').textContent = `카메라: ${view.camMode ? '해변' : '추적'}`; }
function toggleSound() {
  sound.setOn(!sound.on); sound.unlock(); store.set('wave-sound', sound.on ? '1' : '0');
  soundLabel();
}
const soundLabel = () => { $('optSound').textContent = `소리: ${sound.on ? '켬' : '끔'}`; };

function action(name) {
  const m = body.dataset.mode;
  if (m === 'loading') return;
  if (name === 'jump' || name === 'confirm') {
    if (m === 'title' || m === 'over') start();
    else if (m === 'paused') pause(false);
    else if (name === 'jump') input.jump = true;
  } else if (name === 'pause') pause(!paused);
  else if (name === 'restart' && m !== 'title') start();
  else if (name === 'camera') camera();
  else if (name === 'sound') toggleSound();
}

async function share() {
  const text = `거대한 파도에서 ${num(game.score)}점! ${Math.round(game.height)}m 파도를 탔어요.`, url = location.origin + location.pathname;
  try {
    if (navigator.share) await navigator.share({ title: '거대한 파도', text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); $('share').textContent = '복사했습니다'; setTimeout(() => { $('share').textContent = '기록 공유'; }, 1800); }
  } catch { /* 공유 취소 */ }
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  last = now;
  if (paused || document.hidden) { sound.update(game, true); return; }
  const dt = clamp(raw, 0, 1 / 15), n = Math.max(1, Math.ceil(dt * 60 - .01));   // 느린 기기에서는 슬로모션
  game.events.length = 0;
  for (let i = 0; i < n; i++) game.step(dt / n, input.read(game.air));
  view.update(game, dt);
  view.render();
  hud(game); handle(game); sound.update(game, false);
  // 1초마다 프레임 시간을 보고 해상도를 조절
  slow += raw * 1000;
  if (slow > 0) frames++;                                          // 켠 직후의 셰이더 준비 시간은 빼고
  if (slow > 1000) { if (frames > 5) view.adapt(slow / frames); slow = frames = 0; }
}

async function boot() {
  try { view = new View($('view'), { mobile: coarse, calm }); }
  catch (e) { console.error(e); fail('이 브라우저에서는 3D 화면을 켤 수 없습니다.\n최신 Chrome, Safari, Edge에서 열어 주세요.'); return; }
  input = new Input({ onAction: action, stick: $('stick'), knob: $('stick').firstElementChild, zone: $('zone'), buttons: { boost: $('tBoost'), brake: $('tBrake'), jump: $('tJump') } });
  try { await view.load('/models.glb'); }
  catch (e) { console.error(e); fail('게임 파일을 불러오지 못했습니다.\n인터넷 연결을 확인하고 새로고침해 주세요.'); return; }
  game = new Game(view.field, Number(store.get('wave-best', 0)) || 0);

  const fit = () => view.resize(innerWidth, innerHeight);
  fit(); addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 250));
  $('view').addEventListener('webglcontextlost', e => { e.preventDefault(); fail('화면이 중단되었습니다. 새로고침해 주세요.'); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pause(true); sound.suspend(); } else { last = performance.now(); if (sound.ctx) sound.unlock(); }
  });

  $('start').onclick = $('again').onclick = $('optRestart').onclick = start;
  $('resume').onclick = () => pause(false);
  $('pauseBtn').onclick = () => pause(true);
  $('optCam').onclick = camera; $('optSound').onclick = toggleSound; $('share').onclick = share;
  if (document.fullscreenEnabled && coarse) {
    $('optFull').hidden = false;
    $('optFull').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
  }
  soundLabel();
  if (game.best) { $('best').hidden = false; $('best').textContent = `최고 점수 ${num(game.best)}`; }
  $('start').disabled = false; $('start').textContent = '파도 타기';
  setMode('title');
  view.update(game, 1 / 60); view.render();
  document.documentElement.classList.add('ready');
  if (location.hash === '#debug') window.__wave = { game, view, input, sound };
  last = performance.now();
  requestAnimationFrame(frame);
}
boot();
