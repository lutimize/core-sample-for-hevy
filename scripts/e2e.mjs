// Drives the connected mode in a headless browser against a stand-in for api.hevyapp.com.
// The stand-in answers with the sample data in the documented page format. Nothing is sent to Hevy.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import { seal } from '../server/auth.js';
import { demoTemplates, demoWorkouts } from '../src/lib/demo.ts';

const port = 4900 + Math.floor(Math.random() * 500);
const base = `http://localhost:${port}`;
const key = 'local-test-key-local-test-key-local-test';
const env = { ...process.env, PORT: String(port), APP_ORIGIN: base, HEVY_CLIENT_ID: 'local-test', HEVY_CLIENT_SECRET: 'local-test', SESSION_SECRET: key };
const server = spawn(process.execPath, ['server/node.js'], { env, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((ok) => server.stdout.once('data', ok));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, channel: process.env.CHROME_PATH ? undefined : 'chrome', headless: true });

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
async function visit(name, { workouts = demoWorkouts(), status = 200, routine = [201, {}], seen = {} } = {}, act) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await page.context().addCookies([{ name: '__Host-core', value: seal({ a: 'test-access', r: 'test-refresh', x: Date.now() + 3_600_000, u: 'sample_user' }, key), url: base.replace('http:', 'https:'), secure: true, httpOnly: true, sameSite: 'Lax' }]);
  seen.auth = new Set();
  seen.requests = 0;
  await page.route('https://api.hevyapp.com/**', async (route) => {
    const r = route.request();
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    seen.requests++;
    seen.auth.add(r.headers().authorization);
    if (status !== 200) return route.fulfill({ status, headers: cors, body: '' });
    const u = new URL(r.url());
    if (r.method() === 'POST') {
      seen.posted = r.postDataJSON();
      return route.fulfill({ status: routine[0], headers: cors, json: routine[1] });
    }
    const [k, all] = u.pathname.endsWith('/workouts') ? ['workouts', [...workouts].reverse()] : ['exercise_templates', demoTemplates];
    const size = Number(u.searchParams.get('pageSize'));
    const p = Number(u.searchParams.get('page'));
    assert.ok(size <= (k === 'workouts' ? 10 : 100), 'page size within the documented maximum');
    return route.fulfill({ headers: cors, json: { page: p, page_count: Math.ceil(all.length / size), [k]: all.slice((p - 1) * size, p * size) } });
  });
  try {
    await page.goto(base);
    await act(page, seen);
    console.log('ok  ', name);
  } finally {
    await page.context().close().catch(() => {});
  }
}
const connected = (page) => page.getByRole('button', { name: 'Disconnect' }).waitFor();
try {
  await visit('full history, then a routine is created only on the button', {}, async (page, seen) => {
    await connected(page);
    await page.waitForFunction(() => document.body.dataset.state === 'ready');
    await page.getByText('sample_user').waitFor();
    assert.match(await page.locator('h1').textContent(), /^103 weeks/);
    assert.equal(seen.requests, 36);
    assert.deepEqual([...seen.auth], ['Bearer test-access']);
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage) + document.cookie), '{}', 'nothing readable is stored in the browser');
    await page.getByLabel('Bring back Deadlift (Barbell)').check();
    assert.equal(seen.posted, undefined);
    await page.getByRole('button', { name: 'Create routine in Hevy' }).click();
    await page.getByText('Saved. Look for').waitFor();
    assert.equal(seen.posted.routine.exercises[0].exercise_template_id, 'dead');
  });
  await visit('the routine limit of free accounts is explained', { routine: [403, { error: 'routine-limit-exceeded' }] }, async (page) => {
    await connected(page);
    await page.waitForFunction(() => document.body.dataset.state === 'ready');
    await page.getByLabel('Bring back Plank').check();
    await page.getByRole('button', { name: 'Create routine in Hevy' }).click();
    await page.getByText('Free Hevy accounts hold 4 routines').waitFor();
  });
  await visit('an empty account', { workouts: [] }, async (page) => {
    await page.getByRole('heading', { name: 'No core to show yet' }).waitFor();
  });
  await visit('one single workout', { workouts: demoWorkouts().slice(0, 1) }, async (page) => {
    await page.getByRole('heading', { name: '1 week of lifting' }).waitFor();
    assert.equal(await page.locator('.row').count(), 1);
  });
  await visit('the rate limit falls back to the sample with a reason', { status: 429 }, async (page) => {
    await page.getByText('Hevy allows 1,000 requests every 5 minutes').waitFor();
    assert.equal(await page.locator('.row').count(), 8);
  });
  await visit('keyboard: arrows move the selection', {}, async (page) => {
    await connected(page);
    await page.waitForFunction(() => document.body.dataset.state === 'ready');
    await page.locator('#tray').focus();
    await page.keyboard.press('Home');
    assert.match(await page.locator('#tray').getAttribute('aria-valuetext'), /6 Jan 2025/);
    await page.keyboard.press('ArrowRight');
    assert.match(await page.locator('.inspector .when').textContent(), /8 Jan 2025/);
    await page.keyboard.press('ArrowDown');
    assert.match(await page.locator('.inspector .when').textContent(), /Apr 2025/);
  });
  await visit('disconnecting removes the cookie and returns to the sample', {}, async (page) => {
    await connected(page);
    await page.getByRole('button', { name: 'Disconnect' }).click();
    await page.getByText('Sample data from a made-up lifter').waitFor();
    assert.equal((await page.context().cookies()).length, 0);
    await page.locator('#connect').click();
    await page.getByRole('heading', { name: 'Connect your Hevy account' }).waitFor();
    await page.screenshot({ path: 'shots/connect.png' });
  });
} finally {
  await browser.close();
  server.kill();
}
