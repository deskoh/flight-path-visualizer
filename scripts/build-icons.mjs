// Renders public/icons/icon.svg to the PNG sizes the web app manifest needs.
// Usage: node scripts/build-icons.mjs   (needs Playwright's Chromium)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// Uses the globally installed Playwright (not a project dependency).
const { chromium } = createRequire(import.meta.url)('playwright');

const svg = readFileSync(new URL('../public/icons/icon.svg', import.meta.url), 'utf8');
const out = (name) => new URL(`../public/icons/${name}`, import.meta.url).pathname;
const browser = await chromium.launch();
const page = await browser.newPage();
async function render(size, file, { maskable = false } = {}) {
  await page.setViewportSize({ width: size, height: size });
  // Maskable icons need the artwork inside the central 80% safe zone, on a full-bleed background.
  const inner = maskable ? `<div style="position:absolute;inset:10%">${svg.replace('rx="112"', 'rx="0"')}</div>` : svg;
  await page.setContent(
    `<html><body style="margin:0;background:${maskable ? '#1f2430' : 'transparent'};position:relative;width:${size}px;height:${size}px">
     <style>svg{width:100%;height:100%;display:block}</style>${inner}</body></html>`,
  );
  await page.screenshot({ path: out(file), omitBackground: !maskable });
}
await render(192, 'icon-192.png');
await render(512, 'icon-512.png');
await render(512, 'icon-maskable-512.png', { maskable: true });
await render(180, 'apple-touch-icon.png', { maskable: true });
await browser.close();
console.log('icons written');
