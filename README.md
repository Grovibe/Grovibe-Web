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
build.mjs            ← genera dist/ para dev, test, staging o producción
site.config.json     ← dominio, paleta y tipografías permitidas
smoke.mjs            ← QA de producción
smoke-entornos.mjs   ← QA de dev, test y staging
smoke-live.mjs       ← QA en vivo tras publicar
a11y.mjs             ← accesibilidad (axe) en escritorio y móvil
wrangler.jsonc       ← un Worker por entorno en Cloudflare
email/               ← Email Worker de hola@grovibe.io (solo producción)
smoke-email.mjs      ← QA del Email Worker
.github/workflows/      qa.yml (pull requests) y deploy.yml (publicación)
```

## Entornos y flujo de trabajo (estándar Grovibe)

Todos los productos digitales de Grovibe siguen el mismo esquema: **4 entornos, 4 ramas permanentes** y promoción siempre en el mismo orden.

| Entorno | Rama | URL | Acceso | Qué se hace |
|---|---|---|---|---|
| **dev** | `dev` | https://dev.grovibe.io | Solo Alba y Alfredo | Integrar las tareas terminadas |
| **test** | `test` | https://test.grovibe.io | Solo Alba y Alfredo | QA automático completo, también en vivo |
| **staging** | `staging` | https://staging.grovibe.io | Solo Alba y Alfredo | Reflejo exacto de producción: testing manual y aprobación |
| **production** | `main` | https://grovibe.io | Público | La web real |

```
gro-NN-tarea ──PR──▶ dev ──PR──▶ test ──PR──▶ staging ──PR + aprobación──▶ main ──aprobación de deploy──▶ grovibe.io
```

1. Cada cambio sale de una tarea del equipo **GRO** en Linear, en una rama `gro-NN-descripcion-corta`.
2. Pull request a `dev`. Al integrarse se publica en dev.
3. Pull request `dev → test`. Al integrarse se publica en test y se pasa el QA en vivo.
4. Pull request `test → staging`. Al integrarse se publica en staging (idéntico a producción, sin indexar ni analítica) y se pasa el QA en vivo.
5. **Testing manual en staging** y pull request `staging → main`, que necesita la **aprobación de Alba o Alfredo** (quien no la abrió).
6. Al integrarse en `main`, el deploy a producción **espera una aprobación manual** en GitHub (entorno `production`). Tras publicar, el QA en vivo comprueba la web pública.

El check **Flujo de ramas** impide saltarse pasos (por ejemplo, una PR de una tarea directamente a `main`). Ninguna rama permanente admite push directo, force push ni borrado.

Dev, test y staging están cerrados con **Cloudflare Access**: solo entran `alfredo.duarte.grovibe@gmail.com` y `alba.garcia.grovibe@gmail.com`, con un código que llega a ese email. No existen URLs `*.workers.dev` ni de versión: la única puerta pública es `grovibe.io`.

## QA

**En cada pull request** (`qa.yml`, checks obligatorios):
- **Flujo de ramas**: la promoción respeta dev → test → staging → main.
- **Producción** (`smoke.mjs`): las 4 páginas y la 404; un solo `<h1>`; paleta y tipografías del manual; sin emojis; imágenes con alt; enlaces internos; título, descripción y canonical; sitemap y robots; cabeceras de seguridad; analítica una sola vez.
- **HTML válido** (`html-validate`).
- **Entornos** (`smoke-entornos.mjs`): cada rama construye su entorno; dev, test y staging con `noindex`, robots cerrado y sin analítica; staging idéntico a producción en contenido.
- **Accesibilidad** (`a11y.mjs`): WCAG 2.1 AA con axe en escritorio y móvil, sin desbordes horizontales.

**En cada publicación** (`deploy.yml`): se repite el QA y, tras publicar, `smoke-live.mjs` comprueba el entorno real: producción pública y sin `noindex`; dev, test y staging **inaccesibles sin credenciales** y, con el token de servicio de Access, sirviendo las páginas con `noindex` y sin analítica.

El smoke de producción lista como **PENDIENTE** los huecos de contenido entre corchetes. No hacen fallar el QA, pero hay que rellenarlos antes de abrir la web al público.

## En local

```bash
npm ci
npm run build                      # dist/ del entorno de tu rama (o SITE_ENV=dev|test|staging|production)
npm run qa                         # todo el QA
CHROME_PATH=/ruta/a/chrome npm run a11y   # si no tienes el Chromium de Playwright
npm run dev                        # servidor local de Cloudflare
```

## Correo (Cloudflare Email Routing)

| Dirección | Llega a |
|---|---|
| `alfredo.duarte@grovibe.io` | `alfredo.duarte.grovibe@gmail.com` (regla de Email Routing) |
| `alba.garcia@grovibe.io` | `alba.garcia.grovibe@gmail.com` (regla de Email Routing) |
| `hola@grovibe.io` | Los dos Gmail, a través del Email Worker `grovibe-email` (`email/worker.mjs`) |

Los destinos deben estar **verificados** en Email Routing. El Email Worker se publica con el deploy de producción; la regla `hola@grovibe.io` → *Send to a Worker* → `grovibe-email` se crea una vez en Cloudflare. Responder como `@grovibe.io` necesita configurar el envío aparte (Email Sending o SMTP).

## Configuración única (Cloudflare y GitHub)

La publicación la hace GitHub Actions con Wrangler (no se conecta el repo en Cloudflare).

- **GitHub → Settings → Secrets and variables → Actions**
  - Variable `CLOUDFLARE_ACCOUNT_ID`.
  - Secreto `CLOUDFLARE_API_TOKEN` (permisos: Workers Scripts y Workers Routes: Edit; zona `grovibe.io`: DNS y SSL: Edit).
  - Secretos `CF_ACCESS_CLIENT_ID` y `CF_ACCESS_CLIENT_SECRET` (token de servicio de Access para el QA en vivo).
  - Secreto `CF_ANALYTICS_TOKEN` (Web Analytics; solo se usa en producción).
- **GitHub → Environments**: `dev`, `test`, `staging` y `production`. `production` con revisores obligatorios: Alba y Alfredo.
- **Cloudflare Zero Trust → Access**: aplicación para `dev.grovibe.io`, `test.grovibe.io` y `staging.grovibe.io` con política de los dos emails de Grovibe (código por email) y otra de tipo *Service Auth* para el token de servicio.
- **Cloudflare → grovibe.io**: redirección de `www.grovibe.io` a `grovibe.io`.

## Pendiente

- Textos entre corchetes: email, teléfono, ciudad, LinkedIn de empresa, plazo de respuesta, nombres de producto.
- Páginas de **Aviso legal** y **Privacidad** (obligatorias por LSSI y RGPD), y enlazarlas.
- Envío del formulario de contacto: hoy apunta a `/api/contacto`, que aún no existe. Se implementará como Worker.
- Favicon e imagen para redes sociales (a partir del manual de marca).
- Pasar los estilos en línea heredados de los wireframes a clases en `base.css`.
