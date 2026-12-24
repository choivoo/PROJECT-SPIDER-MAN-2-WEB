// Bundles the game into dist/ (static files, any web server will do).  --serve: local server on :8080
import * as esbuild from 'esbuild';
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname), out = path.join(here, 'dist');
fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(path.join(here, 'public'), out, { recursive: true });
const r = await esbuild.build({ entryPoints: [path.join(here, 'src/main.js')], bundle: true, minify: true, format: 'esm', target: 'es2021', outfile: path.join(out, 'game.js'), metafile: true, legalComments: 'none' });
console.log('dist/game.js', (r.metafile.outputs[Object.keys(r.metafile.outputs)[0]].bytes / 1024 | 0) + ' KB');
if (process.argv.includes('--serve')) {
  const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
  http.createServer((q, a) => {
    const f = path.join(out, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '')); const g = f.endsWith('/') ? f + 'index.html' : f;
    if (!g.startsWith(out) || !fs.existsSync(g)) { a.writeHead(404); return a.end(); }
    a.writeHead(200, { 'content-type': T[path.extname(g)] || 'application/octet-stream' }); fs.createReadStream(g).pipe(a);
  }).listen(8080, () => console.log('http://localhost:8080'));
}
