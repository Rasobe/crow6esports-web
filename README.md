# crow6esports-web

Sitio web oficial de [Crow 6 eSports](https://crow6esports.com) — organización competitiva de Rocket League fundada en 2020.

## Stack

| Capa      | Tecnología                           | Motivo                                                  |
| --------- | ------------------------------------ | ------------------------------------------------------- |
| Framework | Astro 7 (SSR en Vercel)              | HTML por defecto sin JS, SEO, endpoints como backend    |
| Islas     | React (solo formularios)             | Interactividad donde hace falta, el resto es HTML       |
| Estilos   | SCSS por componente + tokens CSS     | Estilos colocados junto al componente, sin runtime      |
| CMS       | Keystatic                            | Panel visual sobre el propio repo, sin servidor externo |
| Pagos     | Stripe (previsto, sin instalar)      | Gestión de pedidos de tienda                            |
| Email     | Resend                               | Notificaciones de tryouts y pedidos                     |
| Hosting   | Vercel                               | Adaptador oficial de Astro, free tier suficiente        |
| Fuentes   | Anton SC · Barlow Condensed · Barlow | Google Fonts vía la Fonts API de Astro                  |

## Estructura del proyecto

```
crow6esports-web/
├── src/
│   ├── domain/<contexto>/          # Modelos y puertos (team, store, news). TS puro
│   ├── application/<contexto>/     # Casos de uso, uno por fichero. Solo importa domain
│   ├── infrastructure/             # Adaptadores (JSON, content collections) y container.ts
│   ├── ui/
│   │   ├── features/<x>/components # Componentes .astro de una sola feature
│   │   ├── shared/components/      # Button, PlayerCard, Icon, Seo…
│   │   ├── layouts/                # BaseLayout, LocaleLayout, navbar, footer
│   │   └── i18n/                   # Traductor, locales/{es,en}.json
│   ├── pages/                      # Solo routing: [locale]/…, 404, coming-soon, robots, sitemap
│   ├── styles/                     # Tokens y estilos globales (SCSS)
│   ├── middleware.ts               # Locale, modo mantenimiento y 404 de locales inválidos
│   └── content.config.ts           # Content collection de noticias (MDX)
├── content/                        # Fuente de verdad — players.json, stock.json, news/*.mdx
├── config/                         # site, routes, navigation, stats
├── e2e/                            # Tests Playwright
└── public/
```

Las dependencias van `ui → application → domain` e `infrastructure → domain`. `ui` nunca instancia repositorios: los consume a través de `infrastructure/container.ts`.

## Decisiones técnicas relevantes

**Sin CMS externo de pago.** Keystatic funciona sobre el repo de GitHub. Los archivos de contenido son markdown/JSON versionados con el código. Sin coste operativo, sin dependencia de terceros para el contenido.

**Sin base de datos.** El stock de tienda vive en `content/stock.json`. Con 10 unidades iniciales no hay justificación para una base de datos. Si el volumen crece, la migración es reemplazar las lecturas de JSON por llamadas a una API — el resto no cambia.

**Sin Shopify.** El volumen actual no justifica 29$/mes. Stripe + gestión manual de pedidos cubre las necesidades con coste cero hasta escala real.

**Sin scraping de RLTracker.** La API pública de RLTracker no es oficial y puede romperse sin aviso. Los datos de jugadores se actualizan manualmente en `content/players.json`.

**Astro como backend.** Los endpoints en `src/pages/api/` (SSR en Vercel) cubrirán pagos y email sin necesidad de un servidor separado. Si en el futuro se necesita un backend independiente, esos handlers se mueven a Express/Fastify y las llamadas en cliente pasan de `/api/checkout` a `https://api.crow6esports.com/checkout`.

## Identidad visual

| Token          | Valor            |
| -------------- | ---------------- |
| Negro primario | `#141414`        |
| Superficie     | `#1A1A1A`        |
| Oro            | `#F2A900`        |
| Blanco         | `#FFFFFF`        |
| Fuente display | Anton SC         |
| Fuente UI      | Barlow Condensed |
| Fuente cuerpo  | Barlow           |

Estilo: alto contraste, anguloso, sin border-radius generoso. Los botones usan `clip-path` diagonal para mantener coherencia con el lenguaje visual del jersey.

## Desarrollo local

```bash
pnpm install
pnpm dev          # servidor de desarrollo (usa --ignore-lock para ejecutarlo en primer plano)
pnpm build        # build de producción
pnpm lint         # ESLint
pnpm typecheck    # astro check
pnpm test         # Vitest
pnpm e2e          # Playwright
```

Requiere Node.js 22+ y pnpm.

## Variables de entorno

Copia `.env.example` a `.env` y rellénalo:

```env
SITE_URL=https://crow6esports.com
MAINTENANCE_MODE=false
RESEND_API_KEY=re_...
TRYOUT_EMAIL_FROM="Crow 6 eSports <noreply@crow6esports.com>"  # dominio verificado en Resend
TRYOUT_EMAIL_TO=crow6esports@gmail.com
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...   # solo servidor, nunca con prefijo PUBLIC_
ADMIN_EMAILS=tu@correo.com,otro@correo.com   # quién puede entrar en /admin
```

Nunca subas `.env.local` al repositorio. Está incluido en `.gitignore`.

**Solicitudes para entrar en el club:** las vías (jugador, staff, creador de contenido y nuevo juego) se abren y cierran desde `/admin/join`. Los tryouts se validan en `/api/contact` y el resto en `/api/join`; las solicitudes se guardan en Supabase (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) y después se avisa por email con Resend (`RESEND_API_KEY`, `TRYOUT_EMAIL_FROM`, `TRYOUT_EMAIL_TO`). Si el guardado falla, la API responde 500 y no se envía el email; si solo falla el email, la solicitud queda guardada, se responde éxito y el error se registra.

**`MAINTENANCE_MODE`:** Si se define como `true`, todas las rutas se reescriben a `/coming-soon` excepto la propia página de mantenimiento. Útil para desactivar el sitio temporalmente sin desplegar. Para restaurar el comportamiento normal, desactívalo o asígnale cualquier otro valor. Configurable tanto en `.env.local` como en el panel de Vercel.

## Base de datos (Supabase)

Las solicitudes de tryouts se guardan en la tabla `tryout_requests` (`status`: `new`, `contacted`, `accepted`, `rejected`). La tabla tiene RLS activado y ninguna política: solo el servidor escribe, con la service role key, que vive en `src/infrastructure/supabase/supabase.ts` y nunca llega al bundle del cliente. Las solicitudes se revisan desde el panel de Supabase (Table Editor).

Para aplicar la migración de `supabase/migrations/`:

```bash
# Opción A: Supabase CLI
supabase link --project-ref <project-ref>
supabase db push

# Opción B: panel de Supabase
# SQL Editor > pegar el contenido de supabase/migrations/20261106120000_create_tryout_requests.sql > Run
```

Hay que aplicarla antes de desplegar; sin la tabla, `/api/contact` responde 500. Un segundo formulario (por ejemplo coaching) no existe todavía: cuando exista, tendrá su propia migración.

## Panel de administración

`/admin` es un panel privado para revisar las solicitudes de tryouts (cambiar el estado y añadir notas internas). Se entra con correo y contraseña de un usuario creado a mano en Supabase Auth (el registro está desactivado) y solo pueden entrar los correos de `ADMIN_EMAILS`. La sesión se verifica en el servidor en cada petición y vive en cookies `httpOnly`. Está fuera del i18n y del sitemap, con `Disallow` en `robots.txt`, `X-Robots-Tag: noindex` y sin enlaces desde la web pública. Si `ADMIN_EMAILS` está vacía, nadie puede entrar.

Las notas internas necesitan aplicar `supabase/migrations/20261106230000_add_tryout_requests_notes.sql` (mismo procedimiento que la migración anterior). El e2e de login real usa el Supabase local (`pnpm exec supabase start`); sin él se omite.

## Noticias y CMS (Keystatic)

Las noticias se editan en `/keystatic` y viven en `content/news/` como un fichero MDX por artículo (la portada, en `public/images/news/<slug>/`). Cada artículo tiene título, slug, idioma (`es` o `en`), fecha, resumen de 160 caracteres como máximo (es la meta description), portada con texto alternativo, cuerpo y, opcionalmente, la traducción (`translationSlug`) y una fecha de última actualización.

- **Un artículo por idioma.** Se publica solo en `/es/news` o `/en/news` según su idioma. El slug es único entre todos los idiomas: usa uno distinto por traducción y enlázalas con el campo de traducción (basta con enlazar desde un lado).
- **hreflang solo con traducción.** Un artículo sin traducción no lleva hreflang. La fecha de última actualización alimenta `dateModified` y el `lastmod` del sitemap; sin ella se usa la fecha de publicación.
- **`/news` solo se indexa con artículos.** Cada idioma tiene su listado: mientras un idioma no tenga artículos, su `/news` queda en noindex y fuera del sitemap.

**En local** Keystatic guarda en el disco: `pnpm dev` y abre `http://127.0.0.1:4321/keystatic` (el servidor de desarrollo escucha en `127.0.0.1`). No hace falta ninguna variable. El listado de Keystatic sale de git, así que no muestra los ficheros ignorados.

**En producción** Keystatic guarda con commits en el repositorio de GitHub (`config/repository.ts`) y exige iniciar sesión con GitHub. Necesita las variables de la GitHub App de Keystatic, que no están en el repositorio: se configuran en Vercel.

```env
KEYSTATIC_GITHUB_CLIENT_ID=
KEYSTATIC_GITHUB_CLIENT_SECRET=
KEYSTATIC_SECRET=                      # cadena aleatoria larga que cifra la sesión
PUBLIC_KEYSTATIC_GITHUB_APP_SLUG=      # slug de la GitHub App
```

Según la documentación de Keystatic, la GitHub App se crea con su asistente: cambia temporalmente `storage` en `keystatic.config.tsx` a `{ kind: "github", repo: "<owner>/<repo>" }`, arranca `pnpm dev`, abre `/keystatic` y sigue los pasos; escribe las variables en `.env` (que no se sube al repositorio). Después instala la App en el repositorio y añade como callback `https://<dominio>/api/keystatic/github/oauth/callback`. Solo los colaboradores con permiso de escritura en el repositorio entran: el servidor comprueba contra GitHub, en cada carga del panel, que el token es válido y tiene permiso `push`. Mientras no estén las tres variables del servidor, `/keystatic` responde 404 en producción.

Keystatic guarda en la rama por defecto del repositorio. `/keystatic` y `/api/keystatic` van con noindex, `Disallow` en `robots.txt`, fuera del sitemap y sin enlaces desde la web pública. Los borradores de prueba locales se llaman `borrador-*` y están ignorados en git (`.gitignore`).

## Despliegue

El proyecto despliega automáticamente en Vercel en cada push a `main`. Las variables de entorno se configuran en el panel de Vercel, no en el repo.

## Módulos pendientes

- [ ] Setup base: layout, Navbar, Footer
- [ ] Feature `team/`: tipos, PlayerCard, RosterGrid
- [ ] Feature `news/`: parser MDX, ArticleCard
- [ ] Feature `store/`: inventario JSON, CheckoutButton, integración Stripe
- [ ] Feature `tryouts/`: formulario, integración Resend
- [ ] Keystatic CMS: configuración y panel de administración
- [ ] SEO: metadata, Open Graph, sitemap
- [ ] Despliegue inicial en Vercel

---

**Crow 6 eSports** · Est. 2020 · [crow6esports.com](https://crow6esports.com) · [@crow6esports](https://linktr.ee/crow6esports)
