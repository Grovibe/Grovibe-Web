# Grovibe-Web

Web corporativa de Grovibe: HTML + CSS, sin framework, publicada en Cloudflare.

## Estructura

```
src/                 ← la web (lo que se edita)
  index.html           Home
  que-hacemos/         Qué hacemos
  quienes-somos/       Quiénes somos
  contacto/            Contacto
  404.html             Página no encontrada
  assets/css/base.css  Fuentes, colores de marca y estilos comunes
  assets/fonts/        Onest, Inter y Fraunces (alojadas aquí, sin Google Fonts)
  assets/img/          Imágenes
build.mjs            ← genera dist/ para producción o vista previa
site.config.json     ← dominio, paleta y tipografías permitidas
smoke.mjs            ← QA de producción
smoke-staging.mjs    ← QA de vista previa
a11y.mjs             ← accesibilidad (axe) en escritorio y móvil
wrangler.jsonc       ← configuración de Cloudflare
.github/workflows/qa.yml
```

## Cómo trabajamos

1. Cada cambio sale de una tarea del equipo **GRO** en Linear.
2. Rama con la clave de la tarea: `gro-NN-descripcion-corta` (por ejemplo `gro-9-estructura-base-web`).
3. Pull request a `main`. El QA se ejecuta solo.
4. Cloudflare publica la rama en una URL de vista previa (con `noindex` y sin analítica).
5. **Testing manual** en esa vista previa y **aprobación de Alba o Alfredo** (quien no abrió la PR).
6. Merge a `main` → Cloudflare publica en producción.

`main` está protegida: no se puede subir directamente, hace falta 1 aprobación y la aprobación caduca si llegan commits nuevos.

## Entornos

| | Producción | Vista previa |
|---|---|---|
| Rama | `main` | cualquier otra |
| URL | dominio de Grovibe | URL de vista previa de Cloudflare |
| Indexación | sí (sitemap + robots abierto) | no (`X-Robots-Tag: noindex`, robots cerrado) |
| Analítica | sí, si existe `CF_ANALYTICS_TOKEN` | nunca |

`build.mjs` decide el entorno con la rama (`WORKERS_CI_BRANCH` en Cloudflare). Para forzarlo en local: `SITE_ENV=production` o `SITE_ENV=preview`.

## QA

En cada pull request y en cada cambio a `main`:

- **Producción** (`smoke.mjs`): las 4 páginas y la 404 existen; un solo `<h1>` por página; colores solo de la paleta y tipografías del manual; sin emojis; imágenes con texto alternativo; enlaces internos sin romper; título, descripción y canonical; sitemap y robots; cabeceras de seguridad; analítica una sola vez.
- **HTML válido** (`html-validate`).
- **Vista previa** (`smoke-staging.mjs`): `noindex`, robots cerrado y sin analítica aunque haya token.
- **Accesibilidad** (`a11y.mjs`): WCAG 2.1 AA con axe en escritorio y móvil, y sin desbordes horizontales.

El smoke de producción también lista como **PENDIENTE** los huecos de contenido entre corchetes (`[hola@dominio]`, `[Aviso legal]`…). No hacen fallar el QA, pero hay que rellenarlos antes de abrir la web al público.

## En local

```bash
npm ci
npm run build                      # dist/ (vista previa si no estás en main)
npm run qa                         # todo el QA
CHROME_PATH=/ruta/a/chrome npm run a11y   # si no tienes el Chromium de Playwright
npm run dev                        # servidor local de Cloudflare
```

## Cloudflare (configuración única)

1. Workers & Pages → Create → **Import a repository** → `Grovibe/Grovibe-Web`.
2. Build command: `npm ci && npm run build` · Deploy command: `npx wrangler deploy`.
3. Activar **builds de ramas que no son de producción** (vista previa por PR).
4. Settings → Domains & Routes → añadir `grovibe.io` (y `www.grovibe.io` con redirección a `grovibe.io`).
5. Analítica: crear el sitio en Web Analytics y guardar el token como variable de build `CF_ANALYTICS_TOKEN` (solo en el trigger de producción).
6. El dominio (`https://grovibe.io`) está en `site.config.json` (`url`); si cambia, se cambia solo ahí.

## Pendiente

- Textos entre corchetes: email, teléfono, ciudad, LinkedIn de empresa, plazo de respuesta, nombres de producto.
- Páginas de **Aviso legal** y **Privacidad** (obligatorias por LSSI y RGPD), y enlazarlas.
- Envío del formulario de contacto: hoy apunta a `/api/contacto`, que aún no existe. Se implementará como Worker.
- Favicon e imagen para redes sociales (a partir del manual de marca).
- Pasar los estilos en línea heredados de los wireframes a clases en `base.css`.
