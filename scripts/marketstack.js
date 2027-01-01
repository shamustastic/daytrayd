import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { importMarketstack, previewPages } from '../api/src/marketstack.js';

const cache = '.research/ai18.json';
mkdirSync('.research', { recursive: true });
if (!existsSync(cache) || process.argv.includes('--refresh')) {
  try {
    const snapshot = await importMarketstack(process.env.MARKETSTACK_API_KEY);
    writeFileSync(cache + '.tmp', JSON.stringify(snapshot), { mode: 0o600 });
    renameSync(cache + '.tmp', cache);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
const pages = previewPages(JSON.parse(readFileSync(cache, 'utf8')));
const assets = new Map([
  ['/', 'text/html'], ['/style.css', 'text/css'], ['/app.js', 'text/javascript'],
  ['/watchlist.js', 'text/javascript'], ['/sample-data.js', 'text/javascript'], ['/material.bundle.js', 'text/javascript']
]);
createServer((req, res) => {
  if (req.headers.host !== '127.0.0.1:8001') return res.writeHead(403).end();
  const path = req.url.split('?')[0];
  res.setHeader('Cache-Control', 'no-store');
  if (path === '/config.js') {
    return res.writeHead(200, { 'Content-Type': 'text/javascript' })
      .end("window.DAYTRAYD_API_BASE='/api'; window.MARKETSTACK_PREVIEW=true;");
  }
  if (assets.has(path)) {
    return res.writeHead(200, { 'Content-Type': assets.get(path) + '; charset=utf-8' })
      .end(readFileSync('web' + (path === '/' ? '/index.html' : path)));
  }
  if (path.startsWith('/api/') && Object.hasOwn(pages, path.slice(5))) {
    return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(pages[path.slice(5)]));
  }
  res.writeHead(404).end();
}).listen(8001, '127.0.0.1', () => {
  console.log('Marketstack through ' + pages.history[0].date + ' — http://127.0.0.1:8001/#history');
});
