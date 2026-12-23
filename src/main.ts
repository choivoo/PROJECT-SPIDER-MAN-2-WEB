import './ui/style.css';
import { Game } from './engine/Game';
import { settingsStore, type Settings } from './core/profile';

const boot = document.getElementById('boot')!, msg = document.getElementById('boot-msg')!, bar = document.getElementById('boot-bar')!;
function fail(e: unknown) {
  console.error(e); boot.hidden = false; boot.classList.remove('off'); boot.classList.add('err');
  msg.textContent = `게임을 계속할 수 없습니다.\n${e instanceof Error ? e.message : String(e)}\n새로고침하거나 최신 Chrome, Edge, Safari 에서 열어 주세요. 진행 상황은 저장되어 있습니다.`;
  if (!document.getElementById('boot-re')) { const b = document.createElement('button'); b.id = 'boot-re'; b.className = 'btn'; b.textContent = '다시 불러오기'; b.onclick = () => location.reload(); msg.after(b); }
}
// Netlify 무료 플랜은 오른쪽 아래에 끌 수 없는 배지를 넣는다. 버튼이 가려지지 않게 자리를 비운다.
if (document.querySelector('script[data-nf-variant]')) document.documentElement.classList.add('badge');
const game = new Game();
(window as any).__game = game;
(window as any).__setSettings = (s: Partial<Settings>) => settingsStore.setState(s);
game.boot(document.getElementById('view') as HTMLCanvasElement, async (k, m) => { bar.style.width = `${k * 100}%`; msg.textContent = m; await new Promise((r) => setTimeout(r, 16)); }, fail)
  .then(() => { boot.classList.add('off'); setTimeout(() => (boot.hidden = true), 600); }).catch(fail);
