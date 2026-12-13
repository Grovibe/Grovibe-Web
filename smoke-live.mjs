// QA tras publicar: comprueba el entorno ya desplegado en su dominio.
// Uso: node smoke-live.mjs <dev|test|staging|production>
//  - production: pública, sin noindex, canonical correcto, las 4 páginas responden 200.
//  - dev/test/staging: SIN credenciales no se puede entrar (Cloudflare Access); CON el token de servicio
//    de Access (CF_ACCESS_CLIENT_ID / CF_ACCESS_CLIENT_SECRET) las páginas responden 200 con noindex y sin analítica.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const env = process.argv[2];
const config = JSON.parse(readFileSync(new URL('./site.config.json', import.meta.url), 'utf8'));
const base = config.environments[env];
assert.ok(base, `Entorno desconocido: ${env}`);
const PAGES = ['/', '/que-hacemos/', '/quienes-somos/', '/contacto/'];
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(path, headers = {}) {
  let last;
  for (let i = 0; i < 12; i++) { // hasta ~2 min mientras se propagan dominio y certificado
    try { return await fetch(base + path, { redirect: 'manual', headers }); }
    catch (e) { last = e; await sleep(10000); }
  }
  throw last;
}

if (env === 'production') {
  for (const path of PAGES) {
    const res = await get(path);
    assert.equal(res.status, 200, `${base}${path} responde ${res.status}`);
    assert.ok(!/noindex/i.test(res.headers.get('x-robots-tag') || ''), `${path}: producción no puede llevar noindex`);
    const html = await res.text();
    assert.ok(html.includes(`<link rel="canonical" href="${config.url}${path}">`), `${path}: canonical incorrecto`);
  }
  assert.equal((await get('/no-existe/')).status, 404, 'una ruta inexistente debe dar 404');
  console.log(`OK: ${base} es público, sin noindex y con las 4 páginas y la 404.`);
} else {
  for (const path of PAGES) {
    const res = await get(path);
    const location = res.headers.get('location') || '';
    assert.ok(res.status !== 200, `${base}${path} es accesible sin credenciales (debe ser privado)`);
    assert.ok([301, 302, 303, 401, 403].includes(res.status), `${base}${path} responde ${res.status}`);
    if (res.status >= 300 && res.status < 400) assert.match(location, /cloudflareaccess\.com/, `${path}: redirige a ${location}, no a Cloudflare Access`);
  }
  const id = process.env.CF_ACCESS_CLIENT_ID, secret = process.env.CF_ACCESS_CLIENT_SECRET;
  if (!id || !secret) {
    console.log(`AVISO: sin token de servicio de Access; solo se ha comprobado que ${base} es privado.`);
  } else {
    const headers = { 'CF-Access-Client-Id': id, 'CF-Access-Client-Secret': secret };
    for (const path of PAGES) {
      const res = await get(path, headers);
      assert.equal(res.status, 200, `${base}${path} con token responde ${res.status}`);
      assert.match(res.headers.get('x-robots-tag') || '', /noindex/i, `${path}: ${env} debe llevar noindex`);
      assert.ok(!(await res.text()).includes('cloudflareinsights'), `${path}: ${env} no puede llevar analítica`);
    }
  }
  console.log(`OK: ${base} es privado (Cloudflare Access)${id && secret ? ', y con credenciales sirve las 4 páginas con noindex y sin analítica' : ''}.`);
}
