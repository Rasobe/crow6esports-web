# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.
/
@~/claude-config/skills/frontend.md
@~/claude-config/skills/typescript.md
@~/claude-config/skills/commits.md

@AGENTS.md

> **Importante:** `AGENTS.md` advierte que este proyecto usa Astro 7, posterior a tu entrenamiento. Antes de usar una API de Astro, consulta https://docs.astro.build en lugar de asumir el comportamiento clásico.

## Comandos

```bash
pnpm dev --ignore-lock  # servidor de desarrollo en primer plano (sin la bandera, Astro lo lanza en segundo plano)
pnpm build              # build de producción (adaptador Vercel)
pnpm lint               # ESLint (typescript-eslint + eslint-plugin-astro)
pnpm typecheck          # astro check
pnpm test               # Vitest (solo lógica pura, entorno node)
pnpm exec supabase start  # Supabase local en Docker con todas las migraciones (lo usan los e2e de torneos y Pick'em)
pnpm e2e                # Playwright (arranca el dev server solo, apuntando al Supabase local si está arrancado)
```

Gestor de paquetes: **pnpm** (único lockfile). Husky ejecuta gitleaks + lint-staged + typecheck en pre-commit, commitlint en commit-msg y lint + typecheck + test + build en pre-push.

## Arquitectura

### Capas (Clean Architecture)

```
ui ─────────────┐
                ├──> application ──> domain
infrastructure ─┘
```

- `src/domain/<contexto>/` — modelos, reglas puras y puertos (`*.repository.ts`). Sin imports de Astro ni librerías. `domain/brackets` es el motor de cuadros compartido (series, eliminación simple y doble, suizo): lo usan Pick'em y torneos, y no importa de ningún contexto.
- `src/application/<contexto>/` — casos de uso; reciben el repositorio como argumento. Solo importan domain.
- `src/infrastructure/` — adaptadores (JSON de `content/`, content collections) y `container.ts` como composition root.
- `src/ui/` — componentes `.astro`, layouts e i18n. Obtienen datos con casos de uso + `container`.
- `src/pages/` — solo routing, sin lógica de negocio.

El rol va en el sufijo del fichero (`.repository`, `.json-repository`, `.content-repository`). Agrupar por contexto de negocio, no por tipo técnico.

### Internacionalización

Rutas bajo `src/pages/[locale]/…` con locales `es` (default) y `en`. `src/middleware.ts` resuelve el locale (prefijo de la URL o `accept-language`), lo expone en `Astro.locals.locale`, aplica el modo mantenimiento (`MAINTENANCE_MODE` → rewrite a `/coming-soon`) y reescribe a `/404` los locales inválidos. Los textos están en `src/ui/i18n/locales/{es,en}.json`; se usan con `createTranslator(locale, namespace)`. Enlaces con `localizePath(locale, path)`. Variables de entorno tipadas con `astro:env` (ver `astro.config.ts` y `.env.example`).

### Alias de imports (tsconfig paths)

- `@/*` → `src/*`
- `@config/*` → `config/*` (config de negocio: `site.ts`, `routes.ts`, `navigation.ts`, `stats.ts`, `coaching.ts`, `pages.ts`)
- `@content/*` → `content/*` (datos estáticos: `players.json`, `stock.json`, MDX de noticias)

### Componentes

- Carpeta en `kebab-case`, archivo en `PascalCase.astro`, estilos colocados como `kebab-case.scss` e importados en el frontmatter.
- Compartidos en `ui/shared/components/` (se exportan desde su `index.ts`); lo que usa una sola feature en `ui/features/<x>/components/`.
- Subcomponentes privados en `_components/`.
- JS de cliente solo cuando hace falta: custom element con `<script>` para cosas simples (ver `MobileMenu.astro`) o isla React (`client:load`) para formularios complejos (ver `ui/features/tryouts`). Las islas no pueden importar componentes `.astro` ni el barrel `ui/shared/components`: importa los `.tsx` directamente. Reciben sus textos como prop (`getMessages(locale, namespace)` + `createMessageTranslator`). En el cliente se valida con `zod/mini` (más ligero); los esquemas del servidor usan zod completo.
- `Button`, `CTAButton` y `PlayerCard` leen el locale de `Astro.locals`: no hace falta pasarlo por props.

### Avisos

El resultado de una acción (guardado, borrado, error al enviar) sale como aviso flotante: `<Toast tone message />` en la página a la que vuelve el formulario, o `showToast()` (`toast/toast-region.ts`) desde el navegador. `ToastRegion`, en `LocaleLayout` y `AdminLayout`, los saca arriba a la derecha y quita `?saved`, `?done`, `?error`… de la dirección; los de éxito se quitan solos y los errores se quedan hasta cerrarlos. Lo que describe el estado de la página (`AdminNotice`) y los errores de un campo o de un formulario que no recarga se quedan en su sitio.

### Listados y fichas del panel

Una tabla del panel lleva `pickem-admin__table--stack` y `data-label` en cada celda: en móvil cada fila pasa a ser una tarjeta. Torneos y Predicciones comparten `EventLists` (activos y terminados aparte). La ficha de un torneo y la de un evento de predicciones comparten diseño: cabecera (`tournament-header`), fases, barra de secciones (`TournamentSections`) y desplegables, dentro de `.tournament-panel`. `/community` pagina en el navegador (24 por página) para que el buscador encuentre a todos.

### Plantilla

`/team` es una cuadrícula de tarjetas (`RosterCard`); cada una abre en un `<dialog>` la ficha completa (`PlayerProfile`) y, desde ella, los ajustes. `/team#<id>` llega con esa ficha abierta: así enlaza la portada.

### Estado de las páginas

`config/pages.ts` define si cada ruta está `live` o `soon`. El middleware reescribe las rutas en `soon` (y sus subrutas) a `src/pages/[locale]/under-construction.astro`, que muestra el aviso "en construcción" con `noindex`; el sitemap solo incluye las `live`. La URL no cambia y la implementación de la página se conserva, así que publicar una página es cambiar su estado a `live`. Hoy todas están `live`. Dentro de componentes usa `Astro.originPathname` (no `Astro.url.pathname`) para conocer la ruta pedida, porque tras un `rewrite` la segunda apunta a la ruta interna.

### Contenido como fuente de verdad

No hay base de datos. `content/players.json` y `content/stock.json` son los datos del roster y la tienda; las noticias son `.mdx` en `content/news/` (content collection `news`). Cualquier cambio de datos se hace editando estos ficheros. Las guías (`content/guides/`, colección `guides`, ruta `/guides/<slug>`) son artículos que no caducan: mismos campos, repositorio y componentes que las noticias, firmadas por el Head Coach (`config/guides.ts`). No tienen listado ni menú (`/guides` redirige a `/join`): la de tryouts se abre desde la card de jugador de `/join`.

### Datos de negocio y flags

Los datos viven en `config/` (`club.ts`, `coaching.ts`, `site.ts`, `store.ts`, `announcements.ts`, `about.ts`). Los años de trayectoria se calculan (`yearsSince`). `STORE_ENABLED` (config/store.ts) es el interruptor único de la tienda; con `false` no hay stock: se mantiene el vídeo, sin precios ni compra, con el aviso "Sin stock por ahora / Próximamente" y enlaces a Discord e Instagram. Las vías para entrar en el club (jugador, staff, creador de contenido y nuevo juego) se abren y cierran desde `/admin/join` (tabla `recruitment_paths`, con último día opcional y un texto de "qué buscamos ahora" por idioma); el texto de tryouts del ticker y la llamada de Plantilla salen de la vía de jugador (por eso su caché es de un minuto).

### Página de promoción de la Crow Cup

`/crow-cup` (`config/crow-cup.ts`, `ui/features/crow-cup`) se publica sola: existe mientras haya un torneo público con el slug `crow-cup` fuera de borrador. Hasta entonces la página y su imagen para compartir dan 404, y no salen en el sitemap, en `/llms.txt` ni en `/tournaments`. Fechas, plazas y normas salen del torneo; los premios y el check-in, de la config, igual que la hora de la fase final si el torneo no tiene «Día 2». `crow6esports.com/crow-cup` redirige al idioma de quien entra.

### Motion

`src/scripts/motion/` (sin dependencias: Web Animations API + IntersectionObserver). Reveals con `data-reveal`, contadores con `data-count-to`, entrada del hero en CSS (`data-hero` + `--hero-step`). Solo `transform` y `opacity`; sin JS o con `prefers-reduced-motion` todo se ve directamente. Transiciones entre páginas con `ClientRouter`.

### Estilos

SCSS por componente + tokens CSS globales en `src/styles/` (`_tokens`, `_reset`, `_typography`, `_scrollbar`, `_utilities`), importados desde `src/styles/global.scss`. Orden de capas: `@layer base, components` (`_layers.scss`); los estilos de componente van dentro de `@layer components`. No hay Tailwind.

**Tokens y mixins (única fuente de verdad):** `src/styles/_tokens.scss` define colores (incluidos los canales `--brand-rgb`, `--white-rgb`, `--bg-base-rgb`, `--danger-rgb` para componer alfas con `rgb(var(--brand-rgb) / 0.2)`), estados, familias (`--ff-*`), tamaños (`--fs-*`), tracking (`--tracking-*`), espaciado (`--space-*`), líneas (`--line*`), capas (`--z-*`), movimiento (`--duration-*`, `--ease-*`) y layout (`--gutter`, `--section-py`). `src/styles/_mixins.scss` aporta `below()/above()` para breakpoints (en rem), `container` y `angular-cut()`. Importar con `@use "styles/mixins" as *;`. Los componentes no declaran colores, tamaños, tiempos ni capas globales a mano: si falta un valor, se añade el token primero. Valores puntuales (marcas de agua decorativas, ópticos) pueden quedar locales.

Identidad visual: alto contraste, anguloso, sin border-radius generoso; botones con `clip-path` diagonal. Fuentes vía la Fonts API de Astro (`--font-display`, `--font-ui`, `--font-body`).

### Integraciones externas

Los endpoints viven en `src/pages/api/` y solo orquestan: validan con zod (esquemas en `infrastructure/`), llaman a un caso de uso y devuelven JSON. Tryouts: `POST /api/contact` → `createContactHandler` (`infrastructure/tryouts/contact-handler.ts`: origen, tamaño, campo trampa `website`, validación, límite de envíos y BotID) → `submitTryoutApplication` → puerto `TryoutNotifier` → adaptador Resend. Con la vía de jugador cerrada responde 409. BotID (captcha invisible de Vercel, nivel básico y gratuito) protege `/api/contact`, `/api/join` y `/api/collaborate`: las rutas y el nivel deben coincidir en `ui/features/tryouts/lib/bot-protection.ts` y `infrastructure/http/bot-check.ts`, o rechaza a todo el mundo; solo actúa en Vercel, en local todos pasan. Las otras vías van por `POST /api/join` → `createJoinHandler` (mismas comprobaciones, compartidas en `submission-request.ts`) → `submitJoinApplication`, que guarda en `join_requests` y avisa por Resend; el staff las revisa en `/admin/join`. Las propuestas de marcas, ligas y creadores (`/collaborate`) van por `POST /api/collaborate` → `createCollaborationHandler`: solo mandan un correo al buzón del club, con la persona en `Reply-To`, y no se guardan en la base de datos, así que un fallo de Resend devuelve 502. Los endpoints solo cablean el handler, que se prueba sin Astro con un notificador falso; cualquier método que no sea POST devuelve 405. Los emails escapan siempre el contenido del usuario. Anuncios públicos en Discord: la tarea `announcements` del tick (`announcePublicNews`) publica con `DISCORD_ANNOUNCEMENTS_WEBHOOK_URL` los torneos públicos con la inscripción abierta, el podio de los acabados en las últimas 48 h y las noticias de las últimas 48 h (en español, o en inglés si no tienen traducción). Cada cosa sale una vez gracias a `public_announcement_log`; sin la variable no se publica nada. IndexNow: la tarea `indexing` del tick (`notifySearchEngines`) avisa a Bing y demás buscadores (Google no lo usa) de cada página nueva del sitemap y de las noticias actualizadas, solo en producción (`ANALYTICS_ENABLED`); usa el mismo registro con el prefijo `indexnow:`, y la clave de `config/indexnow.ts` debe tener su fichero en `public/`. Recordatorios de torneos: quien los activa en "Mi cuenta" (`profiles.reminder_locale`) recibe por Resend un correo el día antes, al abrirse el check-in y, si su equipo sigue vivo, seis horas antes del «Día 2» con su serie (`secondDayReminders`; ese aviso sale también en la campana, para todos) (`sendTournamentReminders`, en la tarea `tournaments`); `tournament_reminder_log` evita repetirlos. Cada torneo ofrece Google Calendar y `.ics`, y `/api/tournaments/calendar.ics` es el feed de todos los públicos. Stripe está previsto para la tienda pero aún no está instalado. No hay servidor backend separado.

Inscripción de torneos: `registration_closes_at` cierra sola la inscripción y los cambios de roster de los jugadores (trigger `tournament_player_before_deadline`), aunque el estado siga en `registration` hasta que el staff abre el check-in. Al crear, por defecto son 48 h antes de empezar (`REGISTRATION_CLOSE_HOURS`); null es sin límite. En la web se decide con `isRegistrationOpen`, no mirando solo `status`.

Torneo en dos días: `second_day_starts_at` (campo «Día 2», solo en doble eliminación; null es en un día) deja para esa hora las cuatro últimas series, una cada hora (`domain/tournaments/second-day.ts`). Se colocan al generar el cuadro y, con el torneo en marcha, solo si cambia ese campo: guardar otro ajuste respeta las horas retocadas a mano. Antes de haber cuadro, la página del torneo enseña ese horario; el calendario lleva un evento por día y `/crow-cup` lo usa como fase final.

Logo y patrocinador de un torneo: se suben en «Logo y patrocinador» de su ficha (`TournamentLogoSettings`). La licencia de Psyonix solo deja enseñar una marca, y dentro del logo del torneo, así que el navegador la compone con él en una sola imagen (`sponsored-logo.ts`, `tournament-logo-element.ts`) y el servidor rechaza una marca sin esa imagen. La marca va en un bloque a la derecha, tan alto como las letras: en blanco sobre negro si es de un solo color y con sus colores si tiene varios (`sponsorInk`). Un cambio de ese dibujo no llega a lo ya subido hasta volver a guardar el logo. En la web se usa siempre `tournament.logo.url` (`TournamentLogo.astro`), nunca `sponsor.logoUrl`, que solo sirve para volver a componer. Sin logo (`null`) no se pinta nada. Sale en la página del torneo, el listado, los partidos, las escenas, la imagen del podio, la promoción de la Crow Cup (`cupLogoAttributes`, solo con patrocinador) y `/tournaments/<slug>/logo` (fuente de OBS). Los ficheros van al bucket privado `tournament-logos`, con nombres al azar para que no se adivine la marca antes de anunciarla.

Pruebas de los partidos (chat y resultado): el navegador reduce las capturas a WebP, o a JPG si no sabe generarlo, por debajo de 1 MB (`evidence-upload.ts`); las repeticiones van tal cual, hasta 4 MB. En el chat, cada equipo puede mandar 10 archivos por partido (el staff, sin límite): lo hace cumplir `check_match_message` en la base de datos, y `CHAT_FILES_MAX` solo repite el número para los textos. Del resultado se guarda solo la última prueba de cada equipo.

Refresco de quien mira: la página del torneo y la de un partido piden, mientras se juega, su copia compartida (`?live=guest|signed`, `ui/routing/live-copy.ts`), que se pinta sin leer la sesión y la CDN reparte durante unos segundos. No puede llevar nada personal. Quien juega el partido, o el torneo en la página de un partido, se refresca con su propia página; en la del torneo, su equipo comparte una copia con sus partidos resaltados (`entry`).

Retransmisión: `/admin/tournaments/<slug>/live` es la mesa de realización (`BroadcastDesk`, roles `admin` y `tournaments`). Elige la serie en antena (`tournament_broadcasts`), apunta quién gana cada partida (`tournament_live_games`, aparte de `score_a`/`score_b`, que siguen siendo lo único que mueve el cuadro) y cierra la serie con el flujo de resultado de siempre. La primera partida apuntada da por presentes a los dos equipos, y una serie en antena nunca se cierra sola por incomparecencia: lo decide el staff. Con partidas ya apuntadas no se puede cambiar a sus equipos corrigiendo la serie anterior. Las acciones van por `POST /api/admin/tournaments/broadcast/<slug>` (JSON, `createBroadcastActionHandler`) y la mesa se repinta sola; tiene atajos de teclado. OBS usa `/<locale>/tournaments/<slug>/scorebug` (`?layout=vertical` para móvil), que sigue a la serie en antena y se refresca cada 2,5 s, igual que el cuadro (`/overlay`, con `?view=upper` o `?view=lower` para uno solo); las escenas a pantalla completa (`/scene/<starting|brb|next|podium>`) se maquetan para 1920 × 1080 y 1080 × 1920 y escalan su `rem` para verse enteras en cualquier ventana (`?bare` quita la imagen de fondo, para poner otra debajo en OBS). La guía de OBS de la mesa lista cada enlace una vez (`ObsLinks`) y dos interruptores, formato y fondo, cambian todos a la vez. El cuadro y la página de la serie enseñan "En directo" con el marcador en vivo. Quien comenta usa `/<locale>/tournaments/<slug>/casters` (`CasterPage`, enlace copiable desde la mesa): pública sin cuenta y con `noindex`, sigue a la serie en antena, deja elegir otra (`?m=<id>`) y se repinta por zonas cada 4 s; esos refrescos van con `?live`, que no lee el historial de los equipos.

Partidas automáticas: el PC que retransmite manda cada partida al acabar a `/api/tournaments/game-feed` (`createGameFeedHandler`: GET para decir cada minuto que sigue ahí, POST con la partida; CORS abierto y clave por cabecera, porque la llama una página que OBS abre desde el disco). La clave es de cada torneo, se crea en la mesa, se enseña una sola vez y solo se guarda su huella (`tournament_game_feeds`); no da permiso para nada más que mandar partidas con el torneo en juego y leer la serie en antena. Una partida recibida (`tournament_games`, sin repetir por su huella) no cuenta hasta que el staff la confirma en la mesa (`GameInbox`): `add` la suma a `tournament_live_games` y `attach` solo guarda los datos de una ya apuntada a mano. `guessMatch` propone serie, colores y jugadores por la cuenta del juego ya confirmada, la de RL Tracker y el nombre. Deshacer la última partida, borrar la serie o cambiarle un equipo la devuelve a pendiente (triggers). Sus datos dan la pestaña «Estadísticas» del torneo (`tournamentStats`), con las partidas de la retransmisión y las de las repeticiones. Si algo de esto falla, la mesa y la página del torneo funcionan igual. `purge_tournament_private_data` borra a los 60 días la clave, las cuentas del juego y las partidas sin confirmar. La tarea `retention` borra también las solicitudes para entrar en el club a los 12 meses (`APPLICATION_RETENTION_MONTHS`); si cambia un plazo, cambia también la política de privacidad. Borrar un torneo, o volver a su check-in, borra antes los archivos de sus partidos (`removeForMatch`).

Marcador propio de OBS: una página que OBS abre desde el disco (no está en este repositorio) pregunta cada pocos segundos a `/api/tournaments/on-air` (`createOnAirHandler`, misma clave y CORS que `game-feed`) y pinta la ronda, los equipos, los logos y el resultado de la serie en antena. Manda quién está jugando y `blueSlotOf` dice qué equipo va de azul; si no se reconoce a nadie, `blueSlot` es null y valen los lados de la mesa (`isSwapped`). `a` y `b` van siempre en el orden del cuadro. Cambiar esa respuesta rompe los marcadores ya instalados.

Resultado de un partido: lo pone el dueño o un manager en una ventana (`ReportForm`, `report-form.ts`) y vale cuando el rival pone el mismo, lo confirma o deja pasar 5 minutos (`ANSWER_MINUTES`, `reportVerdict`); se le avisa al ponerse y a falta de 2, en la campana y, con la página del torneo abierta, también flotando. Ahí se pueden subir las repeticiones: rellenan el marcador y, si `provesResult` ve una por partida, jugadas durante esa serie, con los mismos goles y con al menos la mitad de cada equipo reconocida, el partido se cierra sin esperar al rival. Nunca pisan un resultado distinto del rival: eso sigue siendo un conflicto. Las que no bastan se guardan pendientes, sin avisar al staff, y `confirmWaitingReplays` las confirma al cerrarse la serie si cuadran.

Repeticiones: quien ha jugado una serie cerrada puede subir sus `.replay` desde la página del partido (`GameReplays`, `POST /api/tournaments/replays`, `createGameReplayHandler`). Es voluntario y ahí nunca cambia el resultado, pero sin ellas esas partidas no suman en las estadísticas. Al elegirlas, el navegador enseña el marcador y los jugadores de cada una (`replay-preview.ts`) y solo manda las que se confirman, y de ellas la cabecera del fichero (`game-replays.ts`) y el servidor la lee con `readReplayHeader`; las repeticiones no se guardan. El fichero lo escribe quien quiera: el lector no se sale de cada lista ni vuelve atrás, y los dos sitios que aceptan repeticiones comprueban que quien las manda juega esa serie antes de leerlas. Van a la misma tabla que las del PC (`played_at`, `uploaded_by_entry_id`). `addGameReplays` confirma sola la que cuadra con el marcador de la serie y con al menos la mitad de cada equipo; las dudosas quedan pendientes, con aviso al staff en Discord y en `/admin/alerts`. Todas las subidas de un torneo se ven y se revisan en `/admin/tournaments/<slug>/replays` (`TournamentReplays`); en la mesa solo salen las del PC del directo (`origin` en `getGameInbox`). `compareWithKnown` evita contar dos veces la misma partida, llegue del directo o de los dos equipos; si la suben a la vez, la base de datos responde `stale` y se vuelve a decidir. La hoja de casters enseña los mejores del torneo y una frase para recordarlo en antena.

Predicciones de una liga (`isLeague`: una fase de grupos con una sola tabla y sin cuadro): no se abren sin hora de cierre futura y plazas, ni terminan sin la clasificación final (`checkStatusChange`). El orden se guarda solo, de uno en uno y también al salir de la página (`group-saver.ts`). Discord recibe un aviso la mañana del cierre y otro 45 minutos antes (`group-announcements.ts`). Las insignias salen al terminar el evento y no se retiran si después se corrige la tabla: revísala antes.

Insignias (`domain/players/badge.ts`, `ui/features/badges`): nadie las da a mano. La tarea `badges` del tick (`awardBadges`) mira los torneos públicos acabados: Cascarón, Caja negra y Hat-trick salen en cuanto acaban, y MVP, Máximo goleador y Muralla a las 24 h, cuando ya no se esperan más repeticiones (`tournamentBadges`); entonces el torneo se cierra (`tournament_badge_closings`) y no se vuelve a mirar. Primera huella (100 primeras cuentas), Rompebots (acabar unas predicciones por delante de la IA) y Oráculo (quedar primero, IA incluida) las da la función `award_account_badges`. El MVP del torneo es la mejor media de puntos entre quienes tienen los datos de todas las partidas de su equipo y al menos `MVP_MIN_GAMES` (`mvpOf`, en `tournament-stats.ts`), y es el mismo que enseña «Estadísticas». Cada jugador elige en `/account` cuál sale junto a su nombre (`profiles.featured_badge`); como la escribe él, `shownBadge` comprueba al pintarla que la ha ganado. Los dibujos están en `public/images/badges/<id>.svg` y se pintan con `BadgePin` y `--pin-size`. Si no se pueden leer, las páginas salen sin ellas.

Monitor externo (Uptime Kuma): `GET /api/health` (`createHealthHandler`) responde 200 si la base de datos contesta y ningún cron está parado o fallando, y 503 si no, sin caché ni detalles de error.

Errores en Sentry (`@sentry/astro`, `sentry.server.config.ts`, `config/monitoring.ts`, `src/scripts/monitoring/`): solo entra en el build si existe `PUBLIC_SENTRY_DSN`. Solo errores, sin datos personales (`SENTRY_DATA_COLLECTION`), y los del navegador pasan por el túnel `/api/monitoring`, así que la CSP no cambia. En el navegador el SDK no va en cada página: los layouts solo vigilan los errores (`initMonitoring`) y lo cargan al primero. En el servidor también llega todo lo que se registra con `console.error`.

Entrar como jugador: Discord va por el OAuth de Supabase; Google vuelve a la propia web (`google-sign-in.ts`, `/api/pickem/auth/google-callback`) y Supabase abre la sesión con el `id_token`, para que Google enseñe nuestro dominio y no el de Supabase. Usa `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`, el mismo cliente que el proveedor de Supabase, y esa ruta tiene que estar entre las URI autorizadas del cliente en Google Cloud.

Bases de la web (`/terms`, `TermsPage`): se aceptan al crear la cuenta (`pickem_profiles.accepted_site_terms_at`). A las cuentas anteriores, con ese campo en null, se lo pide `TermsPrompt` (en `LocaleLayout`) en cualquier página salvo en los textos legales; «Ahora no» lo aplaza hasta la próxima visita y no bloquea nada. La persona responsable que figura en las bases y en Privacidad es `CLUB.legalOwner`.

### Seguridad y SEO

`src/middleware.ts` solo aplica lo que decide `resolveRequest` (`ui/routing/`, probado) y añade las cabeceras de `infrastructure/http/security-headers.ts`, incluida la CSP: todo limitado al propio dominio salvo el reproductor de `youtube-nocookie.com`. Si añades un recurso externo (script, iframe, imagen, fuente), amplía la CSP o el navegador lo bloqueará; el e2e `quality.spec.ts` falla si aparece una violación en consola. La CSP integrada de Astro no se usa porque no admite `<ClientRouter />`: en producción el middleware añade a `script-src` el hash de cada script en línea de la página (`inline-script-hashes.ts`), sin `'unsafe-inline'`. Vite nunca mete scripts en línea (`assetsInlineLimit` en `astro.config.ts`), así que solo quedan los `is:inline` del layout, iguales en todas las páginas; un `is:inline` nuevo que solo esté en algunas páginas se bloquearía al llegar navegando con el router. Los scripts de las islas de Astro se permiten en todas las páginas (`island-script-hashes.ts`); su test falla al actualizar Astro si cambian.

Caché: `ui/routing/page-cache.ts` decide qué páginas públicas guarda la CDN de Vercel (`Vercel-CDN-Cache-Control`): una hora las de contenido del repositorio y un minuto las que leen Supabase. Una página que lea la sesión en el servidor no debe estar en esa lista.

Panel `/admin`: contraseña + doble factor (TOTP de Supabase MFA). `decideAdminAccess` deja a quien tiene rol pero no ha puesto el código (`aal2`) solo en `/admin/2fa` (alta con QR la primera vez); las APIs devuelven 401 `mfa_required`. El superadmin puede restablecer el 2FA del staff desde `/admin/staff`; el de un superadmin se borra desde Supabase. En local, MFA está activado en `supabase/config.jsonc`; los e2e calculan el código con `e2e/support/admin-login.ts`. Roles del staff (`STAFF_ROLES`): `admin` lleva Jugadores y la competición (torneos, verificaciones, rangos MMR, Pick'em); `tournaments`, torneos y verificaciones; las solicitudes, el resumen y Staff son solo del superadmin. En `/admin/players` el staff corrige datos, rangos y MMR y la verificación de un jugador mediante funciones `admin_*` de la base de datos, que guardan cada cambio en `player_admin_log` con quién lo hizo; borrar la cuenta es solo del superadmin. El listado (`admin_search_players`) filtra por modo y MMR, y la ficha enseña sus equipos, sus incidencias en torneos (`conductIncidents`), las notas internas del staff (`player_staff_notes`) y el veto de los torneos (`player_tournament_bans`), que hacen cumplir dos triggers: un vetado no entra en ningún roster ni puede hacer el check-in de un torneo que empiece durante el veto.

Datos estructurados con `<JsonLd slot="head" />` y los constructores de `ui/shared/lib/structured-data.ts` (equipo en la home, servicio de coaching). El sitemap sale de `getSitemapPaths`: Noticias solo aparece (y se indexa) cuando hay artículos. El palmarés (`/tournaments/hall-of-fame`, `getHallOfFame`) junta los podios de los torneos públicos acabados con una vitrina de los tres mejores equipos arriba (`rankTeams`, por `team_id`) y el ranking de jugadores (`rankPlayers`: títulos, podios, series); cada perfil de jugador y de equipo enseña además sus podios en una vitrina de trofeos (`TrophyCase`, `trophiesOf`); entra en el sitemap con el primer torneo acabado, y `hall-of-fame` es un slug reservado. Torneos igual: la página y cada torneo público (sin borradores ni privados) entran en el sitemap y en `/llms.txt` cuando hay alguno, y la página de un torneo público lleva `SportsEvent` (`tournamentEventData`) y sus migas. `/llms.txt` (resumen para asistentes de IA, formato llmstxt.org) ofrece las mismas páginas que el sitemap (`getIndexableSite`) con los textos SEO de cada una. Las imágenes de la tienda necesitan sus variantes `-400`, `-560` y `-720` (`storeImageSrcset`); un test comprueba que existan. Las portadas de noticias (JPG de Keystatic) tienen copias WebP de 480, 800 y 1200 px que genera `scripts/news-cover-variants.mjs` al arrancar `dev` y `build` (no van a git), y los avatares de Discord se piden en WebP a su tamaño (`discordAvatarAt`).
