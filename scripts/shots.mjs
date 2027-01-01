// Starts the built app on a free port, checks it in a headless browser and saves screenshots to shots/.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

mkdirSync('shots', { recursive: true });
const port = 4300 + Math.floor(Math.random() * 500);
const base = `http://localhost:${port}`;
const server = spawn(process.execPath, ['server/node.js'], { env: { ...process.env, PORT: String(port), HEVY_CLIENT_ID: '' }, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((ok) => server.stdout.once('data', ok));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, channel: process.env.CHROME_PATH ? undefined : 'chrome', headless: true });
let failed = false;
const check = (ok, what) => {
  console.log(ok ? 'ok  ' : 'FAIL', what);
  failed ||= !ok;
};
try {
  for (const [name, width, height, scheme] of [['desktop-day', 1280, 800, 'light'], ['desktop-uv', 1280, 800, 'dark'], ['phone-day', 375, 812, 'light'], ['phone-uv', 375, 812, 'dark']]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: scheme, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(base);
    await page.waitForSelector('.row .stick');
    await page.screenshot({ path: `shots/${name}.png` });
    await page.screenshot({ path: `shots/${name}-full.png`, fullPage: true });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(over <= 0, `${name}: no sideways scroll (${over})`);
    check(errors.length === 0, `${name}: no console errors ${errors.join(' | ')}`);
    if (width > 500) {
      const box = await page.locator('#tray').boundingBox();
      check(box.y + box.height <= height + 1, `${name}: whole tray in the first screen (ends at ${Math.round(box.y + box.height)})`);
    }
    await page.locator('#layers-section').evaluate((el) => scrollTo(0, el.offsetTop - 24));
    await page.screenshot({ path: `shots/${name}-layers.png` });
    await page.evaluate(() => scrollTo(0, 0));
    await page.getByRole('button', { name: 'Legs' }).click();
    await page.screenshot({ path: `shots/${name}-legs.png` });
    const boxes = page.locator('.back input');
    for (let i = 0; i < 3; i++) await boxes.nth(i).check();
    check((await page.locator('.comeback li').count()) === 3, `${name}: comeback routine lists 3 exercises`);
    await page.locator('#comeback').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `shots/${name}-comeback.png` });
    await page.close();
  }
} finally {
  await browser.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
