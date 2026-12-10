// End-to-end check: build output works offline as an installed PWA.
// Usage: npm run build && npm run test:e2e   (needs Playwright's Chromium)
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 4173;
// Use next year so the test legs are always "upcoming".
const Y = new Date().getFullYear() + 1;
const BASE = `http://localhost:${PORT}/`;
const shots = new URL('./screenshots/', import.meta.url).pathname;
mkdirSync(shots, { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe', detached: true });
const stopServer = () => { try { process.kill(-server.pid); } catch {} };
await new Promise((res, rej) => {
  server.stdout.on('data', (d) => String(d).includes(String(PORT)) && res());
  server.on('exit', (c) => rej(new Error(`preview exited ${c}`)));
});

const browser = await chromium.launch();
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  // 1. First visit online: service worker installs and takes control.
  await page.goto(BASE);
  await page.getByText('My flights').waitFor();
  // Wait until the worker has precached everything and activated. The next navigation is served by it.
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    const sw = reg.active;
    if (sw.state !== 'activated') await new Promise((r) => sw.addEventListener('statechange', () => sw.state === 'activated' && r()));
  });

  // 2. Go offline and reload: the app shell, airports and map must come from the cache.
  await context.setOffline(true);
  await page.reload();
  await page.getByText('Offline — everything still works.').waitFor();
  await page.getByText('No flights yet.').waitFor();
  console.log('✓ app loads offline');

  // 3. Add a leg using airport search.
  await page.getByRole('link', { name: '+ Add flight' }).click();
  await page.locator('#from').fill('sydney');
  await page.getByRole('option', { name: /SYD/ }).first().click();
  await page.locator('#to').fill('SCL');
  await page.keyboard.press('Enter');
  await page.locator('#dep').fill(`${Y}-01-14T11:00`);
  await page.locator('#arr').fill(`${Y}-01-14T10:30`);
  await page.locator('#fno').fill('qf27');
  await page.getByText(/13 h 30 min/).waitFor();
  await page.screenshot({ path: shots + 'form.png' });
  await page.getByRole('button', { name: 'Add flight' }).click();

  // 4. Detail screen renders the map with land, route and sunrise/sunset labels.
  await page.getByText('for about').waitFor();
  assert.equal(await page.locator('.hero').textContent(), 'Right');
  assert.ok((await page.locator('.map .land').getAttribute('d')).length > 1000, 'land outlines drawn');
  assert.equal(await page.locator('.map .event').count(), 2);
  await page.locator('input[type=range]').fill('300');
  await page.screenshot({ path: shots + 'detail.png', fullPage: true });
  console.log('✓ leg added and visualised offline');

  // 5. Edit, then delete with undo.
  await page.getByRole('link', { name: 'Edit' }).click();
  await page.locator('#arr').fill(`${Y}-01-14T11:00`);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.screenshot({ path: shots + 'after-edit.png' });
  await page.getByText(/· 14 h ·/).first().waitFor();
  await page.getByRole('link', { name: '← Flights' }).click();
  await page.getByText('QF27').waitFor();
  await page.screenshot({ path: shots + 'list.png' });
  await page.getByRole('button', { name: /Delete SYD to SCL/ }).click();
  await page.getByText('No flights yet.').waitFor();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByText('QF27').waitFor();
  console.log('✓ edit, delete and undo work');

  // 6. Data persists across reloads (IndexedDB) while still offline.
  await page.reload();
  await page.getByText('QF27').waitFor();
  console.log('✓ flights persist offline');

  // 7. Polar route uses the globe view.
  await page.goto(BASE + '#/leg/new');
  await page.locator('#from').fill('JFK');
  await page.keyboard.press('Enter');
  await page.locator('#to').fill('HKG');
  await page.keyboard.press('Enter');
  await page.locator('#dep').fill(`${Y}-06-10T01:00`);
  await page.locator('#arr').fill(`${Y}-06-11T05:30`);
  await page.getByRole('button', { name: 'Add flight' }).click();
  await page.locator('.map .sphere').waitFor();
  await page.screenshot({ path: shots + 'polar.png', fullPage: true });
  console.log('✓ polar route drawn on a globe');

  // Dark mode screenshot.
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(BASE);
  await page.getByText('QF27').click();
  await page.getByText('for about').waitFor();
  await page.screenshot({ path: shots + 'detail-dark.png', fullPage: true });

  assert.deepEqual(errors, [], 'no console errors');
  console.log('All e2e checks passed. Screenshots in e2e/screenshots/');
} finally {
  await browser.close();
  stopServer();
}
