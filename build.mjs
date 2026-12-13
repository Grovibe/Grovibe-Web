// Build de la web de Grovibe: copia src/ en dist/ y prepara cada entorno.
// Entornos (estándar Grovibe): dev · test · staging · production.
//   production (rama main): sitemap, robots abierto y analítica (si hay token).
//   dev, test y staging: noindex, robots cerrado y sin analítica. Staging es idéntico a producción en todo lo demás.
// El entorno sale de SITE_ENV o, si no se indica, de la rama. Sin dependencias: solo Node.
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = new URL('.', import.meta.url).pathname;
const config = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
const src = join(root, 'src');
const dist = join(root, 'dist');

const branch = process.env.WORKERS_CI_BRANCH || process.env.GITHUB_HEAD_REF || process.env.GITHUB_REF_NAME || '';
const ENVS = ['dev', 'test', 'staging', 'production'];
const BRANCH_ENV = { dev: 'dev', test: 'test', staging: 'staging', [config.productionBranch]: 'production' };
const env = process.env.SITE_ENV || BRANCH_ENV[branch] || 'dev';
if (!ENVS.includes(env)) throw new Error(`SITE_ENV desconocido: ${env} (usa ${ENVS.join(', ')})`);
const production = env === 'production';
const siteUrl = (process.env.SITE_URL || config.url).replace(/\/$/, '');
const analyticsToken = process.env.CF_ANALYTICS_TOKEN || '';

rmSync(dist, { recursive: true, force: true });
cpSync(src, dist, { recursive: true });

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const analytics = production && analyticsToken
  ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${analyticsToken}"}'></script>`
  : '';

const pages = [];
for (const file of walk(dist).filter(f => f.endsWith('.html'))) {
  const rel = relative(dist, file).split(sep).join('/');
  let html = readFileSync(file, 'utf8');
  html = html.replaceAll('{{SITE_URL}}', siteUrl).replace('<!-- analitica -->', analytics);
  writeFileSync(file, html);
  if (rel === 'index.html' || rel.endsWith('/index.html')) pages.push('/' + rel.replace(/index\.html$/, ''));
}
pages.sort();

writeFileSync(join(dist, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  pages.map(p => `  <url><loc>${siteUrl}${p}</loc></url>`).join('\n') + '\n</urlset>\n');

writeFileSync(join(dist, 'robots.txt'), production
  ? `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`
  : 'User-agent: *\nDisallow: /\n');

const csp = [
  "default-src 'self'",
  "script-src 'self' https://static.cloudflareinsights.com",
  "connect-src 'self' https://cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
].join('; ');

const headers = [
  '/*',
  '  X-Content-Type-Options: nosniff',
  '  Referrer-Policy: strict-origin-when-cross-origin',
  '  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()',
  '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
  `  Content-Security-Policy: ${csp}`,
  ...(production ? [] : ['  X-Robots-Tag: noindex, nofollow']),
  '',
  '/assets/*',
  '  Cache-Control: public, max-age=31536000, immutable',
  '',
];
writeFileSync(join(dist, '_headers'), headers.join('\n'));

if (!existsSync(join(dist, '404.html'))) throw new Error('Falta src/404.html');
console.log(`Build ${env.toUpperCase()} · rama "${branch || 'local'}" · ${siteUrl} · ${pages.length} páginas · analítica ${analytics ? 'activa' : 'desactivada'}`);
