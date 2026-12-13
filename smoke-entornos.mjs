// QA de entornos no productivos (dev, test y staging): nunca se indexan ni llevan analítica,
// aunque el token esté configurado. Staging debe ser igual que producción en todo lo demás.
// También comprueba que cada rama permanente construye el entorno que le toca.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = new URL('.', import.meta.url).pathname;
const dist = join(root, 'dist');
const read = f => readFileSync(join(dist, f), 'utf8');
const walk = d => readdirSync(d).flatMap(n => statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]);
const snapshot = () => Object.fromEntries(walk(dist).map(f => [relative(dist, f).split(sep).join('/'), readFileSync(f)]));

function build(extra) {
  const out = execFileSync('node', ['build.mjs'], { cwd: root, encoding: 'utf8',
    env: { ...process.env, SITE_ENV: '', WORKERS_CI_BRANCH: '', GITHUB_HEAD_REF: '', GITHUB_REF_NAME: '', CF_ANALYTICS_TOKEN: 'token-de-prueba', ...extra } });
  return out.trim();
}

// Cada rama permanente construye su entorno; cualquier otra rama, dev.
for (const [branch, env] of [['dev', 'DEV'], ['test', 'TEST'], ['staging', 'STAGING'], ['main', 'PRODUCTION'], ['gro-9-ejemplo', 'DEV']])
  assert.match(build({ GITHUB_REF_NAME: branch }), new RegExp(`^Build ${env} `), `la rama ${branch} debería construir ${env}`);

build({ SITE_ENV: 'production' });
const prod = snapshot();

for (const env of ['dev', 'test', 'staging']) {
  build({ SITE_ENV: env });
  assert.match(read('_headers'), /X-Robots-Tag: noindex, nofollow/, `${env}: debe llevar noindex`);
  assert.equal(read('robots.txt').trim(), 'User-agent: *\nDisallow: /', `${env}: robots.txt debe bloquear todo`);
  for (const f of ['index.html', 'que-hacemos/index.html', 'quienes-somos/index.html', 'contacto/index.html']) {
    const html = read(f);
    assert.ok(!html.includes('cloudflareinsights'), `${env} ${f}: no puede llevar analítica`);
    assert.ok(!html.includes('<!-- analitica -->'), `${env} ${f}: marcador de analítica sin limpiar`);
  }
  if (env === 'staging') {
    // Reflejo de producción: mismas páginas y mismo contenido salvo analítica, robots y cabeceras de indexación.
    const stg = snapshot();
    assert.deepEqual(Object.keys(stg).sort(), Object.keys(prod).sort(), 'staging debe tener los mismos archivos que producción');
    const strip = b => b.toString().replace(/<script defer src="https:\/\/static\.cloudflareinsights\.com[^<]*<\/script>/g, '');
    for (const f of Object.keys(prod).filter(f => f.endsWith('.html') || f.endsWith('.css') || f === 'sitemap.xml'))
      assert.equal(strip(stg[f]), strip(prod[f]), `staging difiere de producción en ${f}`);
  }
}
console.log('OK: ramas dev/test/staging/main construyen su entorno; dev, test y staging con noindex, robots cerrado y sin analítica; staging idéntico a producción en contenido.');
