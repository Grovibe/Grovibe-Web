// QA de producción: construye como en main y comprueba que la web cumple lo básico.
// Falla (assert) ante cualquier error; avisa (PENDIENTE) de huecos de contenido por rellenar.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = new URL('.', import.meta.url).pathname;
const dist = join(root, 'dist');
const config = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
const SITE = config.url.replace(/\/$/, '');
const TOKEN = 'token-de-prueba';

execFileSync('node', ['build.mjs'], { cwd: root, stdio: 'inherit',
  env: { ...process.env, SITE_ENV: 'production', CF_ANALYTICS_TOKEN: TOKEN, SITE_URL: '' } });

const walk = d => readdirSync(d).flatMap(n => statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]);
const files = walk(dist).map(f => relative(dist, f).split(sep).join('/'));
const read = f => readFileSync(join(dist, f), 'utf8');

const PAGES = { '/': 'index.html', '/que-hacemos/': 'que-hacemos/index.html', '/quienes-somos/': 'quienes-somos/index.html', '/contacto/': 'contacto/index.html' };
const palette = new Set(config.palette.map(c => c.toUpperCase()));
const fonts = new Set([...config.fonts, 'Arial', 'Calibri', 'serif', 'sans-serif']);
const pending = [];

function resolves(url) {
  const path = url.split('#')[0].split('?')[0];
  if (!path) return true; // ancla en la misma página
  if (path === '/api/contacto') return true; // formulario: endpoint pendiente (ver README)
  const clean = path.replace(/^\//, '');
  return files.includes(clean) || files.includes(clean + (clean.endsWith('/') || !clean ? '' : '/') + 'index.html') || files.includes(clean + 'index.html');
}

function checkHtml(file, path) {
  const html = read(file);
  const visible = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
  assert.match(html, /<html lang="es">/, `${file}: falta lang="es"`);
  assert.match(html, /<meta name="viewport"/, `${file}: falta viewport`);
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, `${file}: debe tener un solo <h1>`);
  assert.ok(!html.includes('{{'), `${file}: queda una variable sin sustituir`);
  assert.ok(!/\.dc\.html|\/_blob\//.test(html), `${file}: quedan enlaces del wireframe`);
  assert.ok(!/\p{Extended_Pictographic}/u.test(visible), `${file}: contiene emojis`);
  for (const m of html.matchAll(/#[0-9a-fA-F]{6}\b/g)) assert.ok(palette.has(m[0].toUpperCase()), `${file}: color ${m[0]} fuera de la paleta`);
  for (const m of html.matchAll(/font-family:\s*([^;"]+)/g))
    for (const f of m[1].split(',').map(s => s.trim().replace(/['"]/g, ''))) assert.ok(fonts.has(f), `${file}: tipografía ${f} fuera del manual`);
  for (const m of html.matchAll(/<img\b[^>]*>/g)) assert.match(m[0], /\salt="[^"]+"/, `${file}: imagen sin texto alternativo`);
  for (const m of html.matchAll(/\s(?:href|src)="(\/[^"]*|#[^"]*)"/g)) assert.ok(resolves(m[1]), `${file}: enlace roto ${m[1]}`);
  for (const m of visible.matchAll(/\[[^\]\n]{2,40}\]/g)) pending.push(`${file}: ${m[0]}`);
  if (path) {
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
    const desc = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
    assert.ok(title && title.length <= 65, `${file}: título ausente o demasiado largo`);
    assert.ok(desc && desc.length >= 50 && desc.length <= 170, `${file}: descripción ausente o de longitud mala (${desc?.length})`);
    assert.ok(html.includes(`<link rel="canonical" href="${SITE}${path}">`), `${file}: canonical incorrecto`);
    assert.equal(html.split(`"token": "${TOKEN}"`).length - 1, 1, `${file}: la analítica debe aparecer una vez`);
  }
}

for (const [path, file] of Object.entries(PAGES)) {
  assert.ok(files.includes(file), `Falta la página ${path}`);
  checkHtml(file, path);
}
checkHtml('404.html');
assert.match(read('404.html'), /<meta name="robots" content="noindex">/, '404 debe llevar noindex');

const sitemap = read('sitemap.xml');
for (const path of Object.keys(PAGES)) assert.ok(sitemap.includes(`<loc>${SITE}${path}</loc>`), `sitemap sin ${path}`);
assert.match(read('robots.txt'), /Allow: \/[\s\S]*Sitemap: /, 'robots.txt de producción incorrecto');
const headers = read('_headers');
assert.ok(!/noindex/i.test(headers), 'producción no puede llevar noindex');
for (const h of ['Content-Security-Policy', 'X-Content-Type-Options', 'Strict-Transport-Security', 'Referrer-Policy']) assert.ok(headers.includes(h), `_headers sin ${h}`);
for (const f of files.filter(f => f.startsWith('assets/fonts/') && f.endsWith('.woff2'))) assert.ok(statSync(join(dist, f)).size > 1000, `fuente vacía ${f}`);
assert.ok(!existsSync(join(dist, 'build.mjs')), 'el código del build no debe publicarse');

if (SITE.endsWith('.example')) pending.push(`site.config.json: dominio provisional ${SITE}`);
const byText = {};
for (const p of pending) { const [file, text] = p.split(/: (?=\[|dominio)/); (byText[text] ||= []).push(file); }
if (pending.length) console.log(`PENDIENTE (${Object.keys(byText).length}):\n  ` + Object.entries(byText).map(([t, f]) => `${t}  ←  ${[...new Set(f)].join(', ')}`).join('\n  '));
console.log(`OK: ${Object.keys(PAGES).length} páginas y 404, un h1 por página, paleta y tipografías del manual, sin emojis, imágenes con alt, enlaces internos, SEO (título, descripción, canonical, sitemap, robots), cabeceras de seguridad y analítica solo una vez.`);
