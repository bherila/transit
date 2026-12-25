/*
 * Opens the app without a connection. It keeps the page and the files the page names; live times
 * are kept by the app itself (resources/js/transit/live.ts), so API requests are never answered
 * from here.
 */
const CACHE = 'nearby-shell-1';
const PAGE = '/';
/** A phone with one bar can take a minute to fail. Show the saved page well before that. */
const PAGE_WAIT_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(keepShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith('nearby-') && name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate' && url.pathname === PAGE) {
    event.respondWith(page(event));
  } else if (/^\/(build|icons)\//.test(url.pathname) || url.pathname === '/manifest.webmanifest') {
    event.respondWith(file(request));
  }
});

async function page(event) {
  const saved = await caches.match(PAGE, { cacheName: CACHE });
  const fresh = fetch(event.request);
  // A new release names new files, so keep the page and its files together.
  event.waitUntil(fresh.then((response) => (response.ok ? keepShell(response.clone()) : undefined)).catch(() => undefined));
  if (saved === undefined) return fresh;

  return Promise.race([
    fresh.then((response) => (response.ok ? response : saved), () => saved),
    new Promise((resolve) => setTimeout(() => resolve(saved), PAGE_WAIT_MS)),
  ]);
}

/** Built files have their contents' hash in their name, so a saved one is never out of date. */
async function file(request) {
  const saved = await caches.match(request, { cacheName: CACHE });
  if (saved !== undefined) return saved;
  const response = await fetch(request);
  if (response.ok) await (await caches.open(CACHE)).put(request, response.clone());

  return response;
}

// Two tabs can navigate during a deploy. Never let either prune the other's pending files.
let pending = Promise.resolve();

function keepShell(response) {
  const update = pending.then(() => saveShell(response));
  pending = update.catch(() => undefined);

  return update;
}

async function saveShell(response) {
  const shell = response ?? (await fetch(PAGE, { cache: 'no-cache' }));
  if (!shell.ok) throw new Error(`The page answered ${shell.status}.`);
  const cache = await caches.open(CACHE);
  const previous = await cache.match(PAGE);
  const wanted = await assets(shell.clone(), (path) => keep(cache, path));
  await Promise.all([...wanted].map((path) => keep(cache, path)));
  await cache.put(PAGE, shell);

  // A slow navigation may already have served the previous page to another tab.
  if (previous !== undefined) {
    for (const path of await assets(previous, (path) => cache.match(path))) wanted.add(path);
  }
  for (const request of await cache.keys()) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/build/') && !wanted.has(pathname)) await cache.delete(request);
  }
}

async function assets(shell, stylesheet) {
  const html = await shell.text();
  const wanted = new Set([...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((match) => new URL(match[1], self.location.origin)).filter((url) => url.origin === self.location.origin && /^\/(build|icons)\/|^\/manifest/.test(url.pathname)).map((url) => url.pathname));

  // Fonts are named in the stylesheets.
  for (const path of [...wanted].filter((name) => name.endsWith('.css'))) {
    const sheet = await stylesheet(path);
    if (sheet === undefined) continue;
    for (const match of (await sheet.text()).matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)) wanted.add(new URL(match[1], new URL(path, self.location.origin)).pathname);
  }

  return wanted;
}

async function keep(cache, path) {
  const saved = await cache.match(path);
  if (saved !== undefined) return saved;
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} answered ${response.status}.`);
  await cache.put(path, response.clone());

  return response;
}
