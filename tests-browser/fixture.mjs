import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';

const region = { key: 'test', name: 'Test Valley', bounds: [-1, -1, 1, 1], agencies: ['City Transit'] };
const index = {
  region: region.key, name: region.name, timezone: 'UTC', credit: { text: 'Fixture', url: '/' },
  agencies: { CT: 'City Transit' },
  lines: [
    { agency: 'CT', code: '7', name: 'Loop', mode: 3, color: '777777', text: 'FFFFFF', headsigns: ['Park', 'Lake'] },
    { agency: 'CT', code: 'R', name: 'Rail', mode: 2, color: '334455', text: 'FFFFFF', headsigns: ['Hill'] },
  ],
  stops: [
    ['CT:a', 'Market', 0.001, 0, [0]],
    ['CT:b', 'Library', 0.002, 0, [1]],
    ['CT:c', 'Central', 0.004, 0, [2]],
  ],
};

function answers(minutes) {
  const now = Math.floor(Date.now() / 1000);
  const feed = { now, next: now + 60, updated: { CT: now } };
  const arrival = now + minutes * 60 + 30;

  return {
    '/account': { user: null, pins: {}, sign_in_url: null, csrf: '' },
    '/api/regions': { regions: [region], planned: [] },
    '/api/regions/test/index': index,
    '/api/regions/test/schedule': { days: { day: [now - 3600] }, stops: { 'CT:c': [['CT:R', 0, 'day', [3000, 4200]]] } },
    '/api/regions/test/rail': { ...feed, trips: {} },
    '/api/regions/test/live': {
      ...feed,
      stops: { 'CT:a': [['7', 0, 'Park', now + 420, 'out']], 'CT:b': [['7', 1, 'Lake', arrival, 'in']] },
    },
    '/api/regions/test/status': { ...feed, lines: { 'CT:7': { alerts: [], running: null } } },
    '/api/regions/test/trips/CT/in': { ...feed, trip: { trip: 'in', line: '7', direction: 1, headsign: 'Lake', stops: [['b', arrival]] } },
  };
}

const types = {
  '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
  '.woff': 'font/woff', '.woff2': 'font/woff2',
};

// Serve only the built assets and fixture API on loopback. A real origin lets Chromium
// install the production service worker and try a new navigation with the network off.
export async function serve(t) {
  const manifest = JSON.parse(readFileSync('public/build/manifest.json', 'utf8'));
  const html = readFileSync('resources/views/app.blade.php', 'utf8')
    .replace(/\{\{--[\s\S]*?--\}\}/g, '')
    .replaceAll("{{ config('app.name') }}", 'Nearby')
    .replace('@viteReactRefresh', '')
    .replace(/@vite\(.*\)/, `<link rel="stylesheet" href="/build/${manifest['resources/css/nearby.css'].file}">
      <script type="module" src="/build/${manifest['resources/js/nearby.tsx'].file}"></script>`);
  const files = new Map(['/sw.js', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png', '/icons/apple-touch-icon.png',
    ...Object.values(manifest).map(({ file }) => '/build/' + file),
  ].map((path) => [path, readFileSync('public' + path)]));

  for (const revision of ['first', 'second', 'third']) files.set(`/build/${revision}.js`, Buffer.from(''));

  const state = { minutes: 12 };
  const server = createServer((req, res) => {
    const path = req.url.split('?')[0];
    res.setHeader('Cache-Control', 'no-store');
    if (path === '/') return res.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
    if (files.has(path)) return res.writeHead(200, { 'Content-Type': types[extname(path)] }).end(files.get(path));
    const answer = answers(state.minutes)[path];
    if (answer) return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer));

    res.writeHead(404).end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());

  return { origin: `http://127.0.0.1:${server.address().port}`, state };
}
