import assert from 'node:assert/strict';
import { test } from 'node:test';

import { chromium } from 'playwright-core';

import { serve } from './fixture.mjs';

async function visit(t, { latitude = 0, accuracy = 10, welcome = false, userAgent } = {}) {
  const { origin, state } = await serve(t);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({
    userAgent, viewport: { width: 390, height: 844 }, permissions: ['geolocation'],
    geolocation: { latitude, longitude: 0, accuracy },
  });
  const errors = [];
  await context.route((url) => url.origin !== origin, (route) => {
    errors.push('External request to ' + route.request().url());

    return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  page.setDefaultTimeout(10_000);
  const button = (name) => page.getByRole('button', { name });
  await page.clock.install();
  await page.goto(origin);
  if (!welcome) await button('Use my location').click();

  return { page, context, state, button };
}

void test('nearby, switch direction, pin, reopen offline and refresh when online', async (t) => {
  const { page, context, state, button } = await visit(t);
  await button(/To Park.*Market.*min/).waitFor();
  await button(/To Hill.*Scheduled: last.*next/).waitFor();
  assert.deepEqual(await page.getByRole('listitem').locator('.badge').allTextContents(), ['7', 'R']);
  await button(/show the other direction, to Lake/).click();
  await button(/To Lake.*Library.*12 min/).click();
  await page.getByRole('heading', { name: 'Library' }).waitFor();
  await button(/Pin this line/).click();
  await page.getByRole('button', { name: /Pin this line/, pressed: true }).waitFor();
  await button('Back').click();
  await button('Pinned').click();
  await page.getByRole('listitem').getByText('7', { exact: true }).waitFor();

  await button(/To Lake from Library.*12 min/).waitFor();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  const shell = await page.reload();
  assert.equal(shell?.fromServiceWorker(), true);
  const offline = page.getByText(/Offline, saved/);
  await offline.waitFor();
  await button(/To Hill.*Scheduled: last.*next/).waitFor();
  await button(/To Lake.*Library.*\d+:\d\d/).waitFor();
  await button('Pinned').click();
  await page.getByRole('listitem').getByText('7', { exact: true }).waitFor();
  await button(/To Lake from Library.*\d+:\d\d/).click();
  await page.getByText(/Pinned here toward Lake/).waitFor();
  await button('Back').click();
  await button(/^All$/).click();

  state.minutes = 24;
  await context.setOffline(false);
  await button(/To Lake.*Library.*24 min/).waitFor();
  assert.equal(await offline.isVisible(), false);
});

async function fits(page) {
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.locator('html, .home, .demo-board, dialog[open], .screen, .bar, main, li, button, .badge, .sheet-body').evaluateAll(
    (nodes) => nodes.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className || el.nodeName),
  );
  assert.deepEqual(overflow, []);
}

void test('route names, keyboard focus and large text fit a narrow viewport', async (t) => {
  const { page, button } = await visit(t);
  await page.setViewportSize({ width: 320, height: 568 });
  const place = button(/Near Market/);
  await place.waitFor();
  const route = button(/City Transit 7.*To Park.*Market.*min/);
  await route.waitFor();
  await button(/City Transit 7.*show the other direction, to Lake/).waitFor();
  await fits(page);
  const badge = page.getByText('7', { exact: true });
  // Old cached feeds can specify white on mid-gray (under 4.5:1).
  assert.equal(await badge.evaluate((el) => getComputedStyle(el).color), 'rgb(0, 0, 0)');
  const size = () => badge.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const normal = await size();
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  assert.equal(await size(), normal * 2);
  await fits(page);

  await place.press('Enter');
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  assert.equal(await button('Close').evaluate((el) => el === document.activeElement), true);
  await fits(page);
  await button('Close').press('Enter');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await place.evaluate((el) => el === document.activeElement), true);

  await place.press('Enter');
  await button('Region: Test Valley').click();
  await button('Done').waitFor();
  assert.equal(await button('Done').evaluate((el) => el === document.activeElement), true);
  await fits(page);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await place.evaluate((el) => el === document.activeElement), true);
  await route.click();
  await button('Back').waitFor();
  await fits(page);
});

void test('a rough location offers a manual choice', async (t) => {
  const { page, button } = await visit(t, { accuracy: 1000 });
  await button(/Near Market/).waitFor();
  await page.clock.fastForward(9_000);
  await page.getByText(/only knows roughly/).waitFor();
  await button('Pick a place instead').click();
  await page.getByRole('dialog').getByRole('button', { name: /Central/ }).click();
  await button(/Central. Change place/).waitFor();
});

void test('outside the region, choose to explore it anyway', async (t) => {
  const { page, button } = await visit(t, { latitude: 10 });
  await page.getByRole('heading', { name: 'No live times here yet' }).waitFor();
  await button('Look around the Test Valley').click();
  await button(/Central. Change place/).waitFor();
});

void test('explore sample times, install help and a place without requesting location', async (t) => {
  const { page, button } = await visit(t, { welcome: true, userAgent: 'iPhone AppleWebKit Safari' });
  assert.equal(await page.title(), 'Nearby');
  const counts = page.locator('.demo-board .count');
  await button('10 min').waitFor();
  assert.deepEqual(await counts.allTextContents(), ['7 min', '6 min', '8 min']);
  await button('10 min').click();
  assert.deepEqual(await counts.allTextContents(), ['16 min', '13 min', '14 min']);
  await button('Install Nearby').click();
  const help = page.getByRole('dialog', { name: 'Install Nearby' });
  await help.getByText('Add to Home Screen').waitFor();
  await page.keyboard.press('Escape');
  await button('Pick a place').click();
  await page.getByRole('dialog').getByRole('button', { name: /Central/ }).click();
  await button(/Central. Change place/).waitFor();
  await page.reload();
  await button(/Central. Change place/).waitFor();
  assert.equal(await button('Pick a place').isVisible(), false);
  await button('Install Nearby').waitFor();
});

void test('the welcome page and install dialog reflow with enlarged text', async (t) => {
  const { page, button } = await visit(t, { welcome: true, userAgent: 'iPhone AppleWebKit Safari' });
  await page.setViewportSize({ width: 320, height: 568 });
  const install = button('Install Nearby');
  await install.waitFor();
  const size = () => install.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const normal = await size();
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  assert.equal(await size(), normal * 2);
  await fits(page);
  await install.press('Enter');
  await page.getByRole('dialog').waitFor();
  await fits(page);
  await page.keyboard.press('Escape');
  assert.equal(await install.evaluate((el) => el === document.activeElement), true);
});

void test('an install offer survives switching screens and uses the original click', async (t) => {
  const { page, button } = await visit(t, { welcome: true });
  await button('Use my location').waitFor();
  await page.evaluate(() => {
    const prompt = () => {
      document.body.dataset.activation = String(navigator.userActivation.isActive);

      return Promise.resolve({ outcome: 'accepted' });
    };
    window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt }));
  });
  await button('Use my location').click();
  await button(/Near Market/).waitFor();
  await button('Install Nearby').click();
  await button('Install Nearby').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('body').getAttribute('data-activation'), 'true');
});

void test('overlapping shell updates keep the current and previous builds, even after a failed update', async (t) => {
  const { page, context } = await visit(t);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const worker = context.serviceWorkers()[0];
  const result = await worker.evaluate(async () => {
    const cache = await caches.open('nearby-shell-1');
    const update = (id) => self.keepShell(new Response(`<script src="/build/${id}.js"></script>`));

    await update('first');
    await Promise.all([update('second'), update('third')]);
    await update('missing').catch(() => undefined);

    return {
      page: await (await cache.match('/')).text(),
      scripts: (await cache.keys()).map(({ url }) => new URL(url).pathname).filter((path) => path.startsWith('/build/') && path.endsWith('.js')).sort(),
    };
  });
  assert.match(result.page, /third\.js/);
  assert.deepEqual(result.scripts, ['/build/second.js', '/build/third.js']);
});
