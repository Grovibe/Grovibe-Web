// QA de vista previa: una rama que no es main no se indexa ni lleva analítica,
// aunque el token esté configurado en Cloudflare.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('.', import.meta.url).pathname;
const dist = join(root, 'dist');
const read = f => readFileSync(join(dist, f), 'utf8');

execFileSync('node', ['build.mjs'], { cwd: root, stdio: 'inherit',
  env: { ...process.env, SITE_ENV: '', WORKERS_CI_BRANCH: 'gro-0-prueba', GITHUB_HEAD_REF: '', GITHUB_REF_NAME: '', CF_ANALYTICS_TOKEN: 'token-de-prueba' } });

assert.match(read('_headers'), /X-Robots-Tag: noindex, nofollow/, 'la vista previa debe llevar noindex');
assert.equal(read('robots.txt').trim(), 'User-agent: *\nDisallow: /', 'robots.txt de vista previa debe bloquear todo');
for (const f of ['index.html', 'que-hacemos/index.html', 'quienes-somos/index.html', 'contacto/index.html']) {
  const html = read(f);
  assert.ok(!html.includes('cloudflareinsights'), `${f}: la vista previa no puede llevar analítica`);
  assert.ok(!html.includes('<!-- analitica -->'), `${f}: marcador de analítica sin limpiar`);
}
console.log('OK: vista previa con noindex, robots cerrado y sin analítica aunque haya token.');
