// 빌드 결과물 목록과 해시로 오프라인용 서비스 워커를 만든다
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const dist = new URL('../dist', import.meta.url).pathname;
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(dist).filter(f => !/(sw\.js|og\.jpg|\.map|LICENSE.*|_headers)$/.test(f)).sort();
const hash = createHash('sha256'); for (const f of files) hash.update(relative(dist, f)).update(readFileSync(f));
const id = hash.digest('hex').slice(0, 12), urls = files.map(f => '/' + relative(dist, f).replace(/\\/g, '/')).map(u => (u === '/index.html' ? '/' : u));

writeFileSync(join(dist, 'sw.js'), `const C = 'neo1945-${id}', F = ${JSON.stringify(urls)};
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('neo1945-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // 페이지는 네트워크 우선(새 버전 반영), 해시가 붙은 자산은 캐시 우선
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put('/', k)); } return r; }).catch(() => caches.match('/', { ignoreVary: true })));
  else e.respondWith(caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then(r => r || fetch(e.request)));
});
`);
console.log(`sw.js: ${urls.length} files, ${id}`);
