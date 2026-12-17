// Renders public/icons/icon.svg to the PNG sizes phones want (run after changing the icon).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
const browser = await chromium.launch();
const page = await browser.newPage();
for (const size of [180, 192, 512]) {
  await page.setViewportSize({ width: size, height: size });
  const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8');
  await page.setContent(
    `<style>body{margin:0}svg{width:${size}px;height:${size}px;display:block}</style>${svg}`,
  );
  await page.screenshot({ path: path.join(dir, `icon-${size}.png`) });
}
await browser.close();
console.log('icons rendered');
