/* PC에서 미리 보기: node tools/serve.js [포트]  → http://localhost:8790 */
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..'), port = +process.argv[2] || 8790;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
http.createServer((req, res) => {
  let f; try { f = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname)); } catch (e) { res.writeHead(400).end(); return; }
  if (f !== root && !f.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  if (f === root || req.url.endsWith('/')) f = path.join(f, 'index.html');
  fs.readFile(f, (err, buf) => { if (err) { res.writeHead(404).end('not found'); return; } const t = TYPE[path.extname(f)] || 'application/octet-stream'; res.writeHead(200, { 'Content-Type': t + (/text|json|javascript/.test(t) ? '; charset=utf-8' : ''), 'Cache-Control': 'no-cache' }).end(buf); });
}).listen(port, '127.0.0.1', () => console.log('http://localhost:' + port));
