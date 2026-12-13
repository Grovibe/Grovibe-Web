// Accesibilidad automática (axe, WCAG 2.1 AA) sobre dist/ en un Chromium real,
// en escritorio y en móvil. Requiere haber ejecutado el build antes.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

const dist = join(new URL('.', import.meta.url).pathname, 'dist');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain' };
const server = createServer((req, res) => {
  let p = join(dist, decodeURIComponent(req.url.split('?')[0]));
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
  if (!existsSync(p)) { res.writeHead(404, { 'content-type': types['.html'] }); return res.end(readFileSync(join(dist, '404.html'))); }
  res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' });
  res.end(readFileSync(p));
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const failures = [];
for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  for (const path of ['/', '/que-hacemos/', '/quienes-somos/', '/contacto/', '/no-existe/']) {
    await page.goto(base + path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 1) failures.push(`${path} @${viewport.width}px: desborda ${overflow}px en horizontal`);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    for (const v of violations) for (const n of v.nodes) failures.push(`${path} @${viewport.width}px: ${v.id} · ${n.target.join(" ")} · ${(n.any[0]?.message || v.help).slice(0, 160)}`);
  }
  await context.close();
}
await browser.close();
server.close();
assert.deepEqual(failures, [], 'Problemas de accesibilidad:\n' + failures.join('\n'));
console.log('OK: accesibilidad WCAG 2.1 AA (axe) en escritorio y móvil, sin desbordes horizontales, en las 4 páginas y la 404.');
