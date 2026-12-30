# Torneos de Crow 6

Estado: aprobado. Fase 1 (cuentas y equipos) en curso.

Torneos de Rocket League organizados por Crow 6. Se comparten por enlace con los participantes. Cada partido tiene su sala, los resultados se reportan y validan, y hay soporte de admins en tiempo real. Este contexto es nuevo y está separado del Pick'em, aunque reutiliza su motor de brackets y su predictor de la IA.

## 1. Alcance

- **Juego:** solo Rocket League, en modalidades 1v1, 2v2 y 3v3 estándar.
- **Formatos y tamaños:**

| Formato            | Tamaños habituales              | Notas                                            |
| ------------------ | ------------------------------- | ------------------------------------------------ |
| Eliminación simple | 8 y 32                          | Byes si no es potencia de 2                      |
| Doble eliminación  | 8, 16, 32 y abierto (hasta 256) | Gran final con reset opcional                    |
| Suizo + playoffs   | 16, o 32 en 2 grupos de 16      | Reglas de la fase suiza actual (3/3 por defecto) |

- **Fuera de alcance por ahora:** anunciar partidos del club, otros juegos y premios o pagos.

## 2. Usuarios: equipos e inscripción

### Cuentas

- Se entra con **Discord**, como hoy, o con **Google** (nuevo).
- Google lo ofrece Supabase. Hace falta crear un cliente OAuth en Google Cloud y activarlo en el panel de Supabase. Esa parte la hace el dueño del proyecto; el código cambia poco.
- Para jugar hay que tener el perfil de jugador completo (nombre de RL, plataforma, rangos), que ya existe en `/account`.

### Equipos (persistentes, del jugador)

- Cualquier usuario crea un equipo con nombre, tag (hasta 6 caracteres) y logo, y queda como **dueño**.
- **Invitación por enlace:** el dueño o un manager copia una URL (`/community/teams/join/<token>`) y la manda por Discord o WhatsApp. Quien la abre, entra con su cuenta y acepta.
  - El token se puede regenerar para invalidar el anterior.
  - Esto trae gente a la web, que es lo que se busca.
- Roles (ver sección 12): dueño, hasta 2 managers y miembros. Cualquiera puede ser staff (no juega). El dueño puede traspasar el equipo.
- Un equipo sirve para varios torneos; en cada inscripción se eligen los titulares y suplentes.
- **1v1:** no hace falta equipo; el jugador se inscribe solo.

### Inscripción a un torneo

1. El dueño o un manager abre el enlace del torneo y pulsa "Inscribir equipo".
2. Elige el equipo y el roster: titulares según la modalidad y hasta 2 suplentes.
3. Validaciones:
   - todos los jugadores tienen cuenta;
   - nadie está en dos equipos del mismo torneo;
   - el torneo no está lleno (si lo está, el equipo entra en **lista de espera**).
4. La inscripción puede ser **automática** o **pendiente de aprobación** del admin; se elige por torneo.
5. Al inscribirse se guarda una **copia** del nombre, tag, logo y roster. Así, cambiar el equipo después no altera un torneo ya empezado.

## 3. Ciclo de vida del torneo

`borrador → inscripción → check-in → en juego → terminado`

- **Check-in general** (por ejemplo, 30 min antes):
  - el capitán confirma que el equipo se presenta;
  - al cerrarse, los que no lo hicieron quedan fuera y se llama a la lista de espera.
- **Seeding:** propuesta automática según el **rango declarado** de los titulares en la modalidad del torneo (la media de niveles de rango). El admin puede reordenar a mano antes de generar.
- **Generar bracket** con el constructor actual (`bracket-builder`). El suizo usa `swiss.ts`. Los huecos de un torneo que no es potencia de 2 son byes y el equipo pasa directo.
- **Predicción de la IA:** al generar el bracket se pide una predicción completa a partir de los equipos y sus rangos. Se guarda **congelada**: se ve el campeón previsto y, al terminar, cuántos cruces acertó.

## 4. Página pública del torneo

- **URL:**
  - privado: `/tournaments/<slug>-<código aleatorio>`, con `noindex`, sin listar y sin entrar en el sitemap;
  - público: `/tournaments/<slug>`, listado en Torneos.
- **Cabecera:** nombre, modalidad, formato, fecha, estado (con un indicador "En directo"), número de equipos, campeón previsto por la IA y "Mi próximo partido" si el usuario participa.
- **Pestañas:** Bracket · Equipos · Normas · Directo (solo si hay retransmisión).
- **Bracket en escritorio:**
  - columnas por ronda y tarjetas de partido con seed, logo, tag, nombre, marcador y estado;
  - el ganador resaltado y el perdedor atenuado;
  - en doble eliminación, la parte superior y la inferior en dos bloques;
  - en torneos grandes, botones de ronda para saltar y un "ir a mi partido".
- **Bracket en móvil:**
  - **ronda a ronda**, con pestañas deslizables (R1 · R2 · Cuartos · Semis · Final) y tarjetas a todo el ancho;
  - no se intenta meter el cuadro entero en la pantalla.
- **Equipos:** cada equipo con seed, logo, tag y jugadores, con su rango declarado y un enlace a su perfil de comunidad.
- **Directo:** reproductor de Twitch o YouTube junto al bracket, que sigue actualizándose. Hay que ampliar la CSP para admitir `player.twitch.tv` (`youtube-nocookie.com` ya está permitido).
- **Actualización:** consulta periódica, como el live bracket actual, y tiempo real en la fase 3.
- Además, una vista **limpia para OBS** (`?overlay=1`) con solo el bracket y fondo transparente.

## 5. Ficha del partido

Se abre al tocar una tarjeta y tiene URL propia (`/tournaments/<slug>/m/<número>`) para poder compartirla.

- **Para todos:** equipos con roster, formato (Bo3/Bo5/Bo7), ronda, hora, estado y marcador por partida.
- **Para los dos equipos y los admins:**
  - **Sala:**
    - el nombre se genera como `C6-<CÓDIGO>-<Nº>` (por ejemplo, `C6-K7Q-M12`) y la contraseña con 6 caracteres sin ambigüedades (sin 0/O ni 1/l);
    - el nombre es único dentro del torneo (con una restricción en la base de datos);
    - los protege una política de acceso (RLS): nadie más puede leerlos;
    - el admin puede regenerarlos.
  - **Check-in del partido:** "Estamos en la sala". Con el primer check-in empieza a contar el tiempo de cortesía (10 min, configurable por torneo).
  - **Reportar resultado:** marcador de cada partida y adjuntos opcionales (capturas de hasta 5 MB y `.replay` de hasta 10 MB).
  - **Chat** del partido (fase 3).
  - **"Llamar a un admin"**, con un motivo (no aparece el rival, desconexión, resultado en disputa, otro) y un texto opcional (fase 3).

### Validación de resultados

Las reglas se evalúan sin cron:

- cada vez que alguien carga la ficha o actúa;
- y en la tarea `tick` (cada 15 min) como red de seguridad.

| Caso                                                                  | Resultado                                                                                                                |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Los dos capitanes reportan lo mismo                                   | **Confirmado**; se aplica con `applySeriesResult` y el ganador avanza                                                    |
| Solo reporta uno                                                      | El rival tiene **5 min** para confirmar o disputar; si no hace nada, se confirma                                         |
| Los reportes no coinciden                                             | **Disputa**: se piden capturas y se crea un aviso para los admins                                                        |
| Un equipo hace check-in y el otro no aparece en el tiempo de cortesía | Al acabar la cortesía, el presente gana por incomparecencia sin tener que hacer nada (ver 18); un admin puede corregirlo |
| Ninguno hace check-in                                                 | Aviso al admin tras el tiempo de cortesía, sin acción automática                                                         |

Toda acción automática queda registrada, y el admin puede deshacerla mientras no se haya jugado la serie siguiente (la regla `downstream_started` ya existe).

## 6. Administración

- **Lista de torneos:** crear, duplicar (para repetir un formato), archivar.
- **Control del torneo** (la pantalla principal durante el evento):
  - todos los partidos en una tabla con filtros por estado: esperando · en sala · jugando · reportado · **disputa** · terminado;
  - con la ronda, los equipos, el tiempo transcurrido y alertas visuales (cortesía vencida, reporte pendiente);
  - **acciones de un clic:** poner o corregir el resultado, dar la victoria, repetir el partido, regenerar la sala, cambiar un jugador del roster, descalificar o retirar a un equipo (sus partidos siguientes se dan como victoria al rival).
- **Inscripciones:** aprobar o rechazar, lista de espera, check-in manual, seeding con arrastrar y soltar.
- **Bandeja de avisos** en tiempo real:
  - incluye llamadas de admin, disputas, victorias por incomparecencia aplicadas y partidos parados;
  - estados: nuevo → atendido (con el admin que lo coge) → resuelto;
  - los nuevos se notifican con un contador en el panel y también en un **canal de Discord del staff** por webhook (el anunciador de Discord ya existe).
- **Registro de decisiones:** quién hizo qué, cuándo y por qué, consultable por partido.
- **Normas:** una plantilla con lo estándar de Rocket League, editable por torneo:
  - check-in y tiempo de cortesía;
  - desconexión antes del primer gol: se reinicia la partida;
  - desconexión después: se sigue jugando o se pausa, según lo que decida el torneo;
  - suplentes;
  - capturas obligatorias en disputa;
  - conducta;
  - la última palabra la tiene el admin.

## 7. Seguimiento automático de resultados (investigación, al final)

- No hay API oficial de Rocket League para partidas privadas.
- La opción viable es **subir el replay** y analizarlo con la API de ballchasing.com, que devuelve marcador, jugadores e IDs de plataforma. Hay que investigar si se puede vincular el replay al partido de forma fiable: por el nombre de la sala si viene en los metadatos, o por los IDs de los jugadores.
- Se descarta un plugin de BakkesMod porque solo funciona en PC y obliga a instalar algo.

## 8. Técnica

- **Capas:**
  - `domain/tournaments`: reglas puras de inscripción, validación de reportes, tiempos, sala y seeding;
  - `application/tournaments`: casos de uso;
  - `infrastructure`: Supabase;
  - `ui/features/tournaments`.
- **Motor de brackets:** vive en `domain/brackets`, compartido por el Pick'em y los torneos: el modelo de serie (`series.ts`, con el tipo `Series` y `BracketFormat`), el constructor (`bracket-builder`), el avance (`bracket-advance`), la reordenación (`bracket-order`) y el suizo (`swiss`, con `SwissRules`). `domain/pickem` lo reexporta con sus nombres (`PickemSeries`, `EventFormat`) y conserva lo que es solo suyo, como el cierre de predicciones.
- **Tablas nuevas** (migración aditiva, la aplicas tú):
  - `teams`, `team_members`, `team_invites`;
  - `tournaments`, `tournament_entries` (con la copia del equipo y el roster), `tournament_matches`, `tournament_games`, `tournament_reports`, `tournament_evidence`;
  - `tournament_messages`, `tournament_alerts`, `tournament_audit`.

  Todas con RLS.

- **Archivos:** un bucket privado de Supabase Storage para las pruebas, con URLs firmadas para los admins.
- **Tiempo real:** Supabase Realtime para el chat, los avisos y el bracket. Obliga a ampliar la CSP (`connect-src wss://<proyecto>.supabase.co`) y a usar el cliente de Supabase en el navegador con la clave pública y RLS.
- **Entornos:**
  - la página se crea como `soon` en `config/pages.ts` y se prueba en el despliegue de `dev`;
  - se publica cambiándola a `live`;
  - hoy dev y prod comparten la base de datos de Supabase, así que los torneos de prueba son datos reales. Se recomienda un **proyecto de Supabase para dev**; es opcional.

## 9. Fases (cada una, PR a dev, revisión y release a main)

1. **Cuentas y equipos:** login con Google, equipos, invitación por enlace y roster.
2. **Torneo básico:**
   - el admin crea el torneo;
   - inscripción, check-in, seeding y generación del bracket (los tres formatos);
   - página pública con el bracket de escritorio y móvil, equipos, normas y directo;
   - el admin pone los resultados;
   - predicción de la IA.

   Con esto ya se puede jugar un torneo de prueba.

3. **Partidos:** sala, check-in del partido, reportes con validación, pruebas, victoria por incomparecencia y disputas.
4. **Tiempo real:** chat, "llamar a un admin", bandeja de avisos, webhook de Discord y vista de OBS.
5. **Investigación:** seguimiento con replays.

## 10. Decisiones

- **Login con Google:** el código está listo tras el interruptor `GOOGLE_SIGN_IN_ENABLED` (`config/auth.ts`). Se activa cuando el proveedor esté configurado en Supabase.
- **Base de datos:** de momento se sigue con la de Supabase de siempre; los torneos de prueba son datos reales.
- **Motor de brackets:** movido a `domain/brackets` al empezar la fase 2. La dependencia va solo de `pickem` a `brackets`.
- **Gran final de doble eliminación:** con reset, configurable por torneo.

## 11. Fase 1 implementada

- **Tablas:** `teams`, `team_members` y `team_invites` (migración `20261218090000_add_teams.sql`), y el bucket `team-logos`.
- **Lectura y escritura:**
  - los equipos y sus miembros se leen en público;
  - toda escritura pasa por funciones `security definer`, que comprueban capitán, límites y perfil;
  - el token de invitación solo lo lee el capitán.
- **Límites:**
  - 8 jugadores por equipo;
  - 5 equipos como capitán y 10 como miembro;
  - nombre único sin distinguir mayúsculas;
  - tag de 2 a 6 caracteres, letras o números.
- **Páginas:**
  - `/account/teams` (mis equipos y crear, dentro de la zona de la cuenta junto a `/account`, que edita el perfil);
  - `/community/teams/<id>` (equipo; el dueño y los managers además gestionan la plantilla, el logo y la invitación);
  - `/community/teams/join/<token>` (aceptar la invitación);
  - `/sign-in` (elegir Discord o Google).

  Todas con `noindex`.

- **Perfil público:** enseña los equipos del jugador.
- **Requisito:** para crear un equipo o unirse hay que tener perfil global, que hoy se crea al aceptar las bases del Pick'em. En la fase 2 se valorará un alta propia de jugador de torneos.

## 12. Roles de equipo

Migración `20261219090000_add_team_roles.sql`: añade `is_manager` y `plays` a `team_members`.

- **Dueño** (`captain_id`): lo puede todo. Es el único que borra el equipo, lo traspasa y nombra o quita managers.
- **Manager** (hasta 2): gestiona plantilla, logo, invitación y, en la fase 2, las inscripciones. No puede borrar ni traspasar el equipo, ni sacar al dueño o a otro manager.
- **Miembro:** solo puede salir del equipo.
- **Staff:** cualquier miembro, dueño incluido, puede marcarse como staff (un coach, por ejemplo). No ocupa plaza de jugador y no puede entrar en el roster de un torneo. Máximo 2, aparte de los 8 jugadores.
- **Al traspasar** el equipo, el nuevo dueño deja de ser manager y el antiguo pasa a manager si queda hueco.
- **Titular o suplente** no se guarda en el equipo: se elige en cada inscripción.

## 13. Base de datos de torneos (fase 2)

Migración `20261220090000_add_tournaments.sql` y reglas puras en `domain/tournaments`.

- **Tablas:** `tournaments`, `tournament_entries` (con la copia de nombre, tag y logo), `tournament_entry_players` (el roster) y `tournament_matches`. Están cerradas: se leen y se escriben solo con funciones, y el panel usa la clave de servicio.
- **Torneo privado:** no sale en `public_tournaments` y su slug acaba en un código de 10 caracteres. Quien tiene el enlace lo ve.
- **Plazas:** solo ocupan plaza las inscripciones aceptadas. Con el torneo lleno se entra en lista de espera. Si queda un hueco y la aprobación es automática, sube el primero; si es manual, decide el admin.
- **Rechazadas:** la inscripción se conserva para que el equipo no la repita, pero sus jugadores quedan libres para ir con otro.
- **Retirarse:** hasta que empieza el torneo. Lo hacen el dueño, un manager o, en 1v1, el propio jugador.
- **Perfil:** para inscribirse basta con tener perfil. El rango de la modalidad no es obligatorio.
- **Borrar un equipo** no borra sus inscripciones.

## 14. Panel de torneos (fase 2)

En `/admin/tournaments`: crear, inscripciones, check-in manual, seeding, generar partidos, rondas del suizo, playoffs, resultados, terminar y borrar.

- **Empiezan** los aceptados con check-in. El resto no juega.
- **Seeding:** media del rango de los titulares en la modalidad. El admin cambia los números a mano.
- **Segunda final:** en doble eliminación con reset, solo se juega si la primera la gana quien viene del cuadro inferior.
- **Suizo con equipos impares:** descansa el peor clasificado que no lo haya hecho y se lleva la victoria.
- **Suizo con 2 grupos:** reparto en serpiente por seed. Los playoffs alternan a los clasificados de cada grupo.
- **Corregir un resultado:** mientras no se haya generado ni jugado nada que dependa de él.
- **Plazas:** de 4 a 64 en eliminación simple, hasta 256 en doble y 16 por grupo en suizo.

## 15. Página pública e inscripción (fase 2)

- **Invitar equipos:** al abrir la inscripción, el panel enseña el enlace del torneo con un botón para copiarlo.
- **`/tournaments/<slug>`:** cabecera, inscripción y pestañas (cuadro, equipos, normas y directo). Con `noindex` si es privado.
- **`/tournaments`:** lista de los públicos. La ruta está `live` porque `soon` taparía también los enlaces privados, pero no sale en el sitemap y lleva `noindex` mientras esté vacía.
- **Inscribirse:** el dueño o un manager elige titulares y suplentes; en 1v1, el propio jugador. Después puede retirarse y hacer el check-in.
- **En móvil:** una ronda por pantalla, deslizando o con los botones de ronda.

## 16. Predicción de la IA (fase 2)

Migración `20261222090000_add_tournament_ai_picks.sql`: el ganador previsto se guarda en cada partido.

- **Cuándo:** al generar el cuadro, en segundo plano. En un suizo, al crear los playoffs. El torneo empieza aunque la IA falle, y el panel permite pedirla a mano hasta el primer resultado.
- **Con qué:** seed, rangos declarados de los titulares y, en los playoffs, los resultados del suizo. No se le mandan nombres.
- **Congelada:** la base de datos rechaza una segunda predicción. Solo desaparece al volver al check-in, que borra los partidos.
- **Qué se ve:** el campeón previsto y cuántos cruces lleva acertados. Con segunda final, la final cuenta para quien gana el torneo.
- **Actualización:** mientras se juega, la página se vuelve a pedir cada 30 s y solo cambian la cabecera y el cuadro.
- **Directo:** reproductor de Twitch o YouTube; cualquier otro enlace se abre aparte.

## 16. Comunidad y "Mis torneos"

Migración `20261221090000_add_player_tournaments.sql`: solo añade `my_tournaments` y `player_tournaments`.

- **Menú:** "Comunidad" se despliega en Torneos, Predicciones (el Pick'em) y Jugadores. En móvil salen ya abiertos. Ligas y eventos se añadirán cuando existan.
- **`/account/tournaments`:** todo en lo que está inscrito el jugador, aunque lo apuntara su capitán: estado, titular o suplente, check-in y próximo partido.
- **Aviso:** si tiene un check-in pendiente, sale un punto en el menú de la cuenta.
- **Perfil público:** torneos públicos ya empezados en los que hizo el check-in. Los privados no salen nunca.

## 17. Página del partido (fase 3, paso 1)

- **`/tournaments/<slug>/m/<número>`:** equipos, roster, ronda, hora, cortesía, marcador y a dónde va cada equipo después. Se abre desde las tarjetas del cuadro. El número sale del orden del cuadro y no cambia.
- **Hora:** la primera ronda, a la del torneo. Las demás, 10 minutos después de conocerse los dos equipos, redondeado a 5. El admin puede cambiar la de cualquier partido sin jugar.
- **Hora aproximada:** mientras falta un equipo se enseña "aprox.", contando 25 minutos por Bo3, 40 por Bo5 y 55 por Bo7. No se guarda: se recalcula al ver la página.
- **Cortesía:** 10 minutos desde la hora del partido.

## 18. Sala y check-in del partido (fase 3, paso 2)

Migración `20261223090000_add_tournament_match_rooms.sql`.

- **Sala:** se crea la primera vez que la abre uno de los dos equipos (`C6-K7Q-M12` y 6 caracteres). Está en una tabla aparte, sin acceso público. La ven los jugadores inscritos y quien gestiona el equipo. El admin la ve y la cambia en el panel. Si cambia el rival, se borra.
- **Quién la crea:** siempre el primer equipo del cruce; el otro se une. Se ve bajo cada equipo, en la sala de cada uno y en el panel.
- **"Estamos listos":** desde 15 minutos antes. Lo pulsa cualquiera del equipo. Si cambia la hora o el rival, hay que repetirlo.
- **Cortesía:** cuenta desde la hora del partido, no desde el primer check-in. Se elige por torneo (de 5 a 60 minutos, 10 por defecto).
- **Sin check-in a tiempo:** al acabar la cortesía, el equipo que falta pierde solo y el otro avanza, sin ceder partidas. Se cierra al abrir cualquier página del torneo o al intentar una acción. Si ninguno llegó a tiempo, lo decide un admin. El admin puede corregirlo como cualquier resultado.
- **Hora del check-in:** se ve la de cada equipo en la página del partido y en el panel, también al terminar.
- **Avisos en el panel:** partidos en los que ha acabado la cortesía y falta un equipo o los dos.
- **Cambios a la vez:** cada guardado comprueba `matches_revision`; si otro ha cambiado los partidos, se vuelve a leer y a decidir.

## 19. Resultados de los equipos (fase 3, paso 3)

Migración `20261224090000_add_tournament_reports.sql`.

- **Quién y cuándo:** el dueño, un manager o, en 1v1, el jugador. Desde la hora del partido, o antes si los dos equipos están listos.
- **Qué se pone:** los goles de cada partida y, si se quiere, una captura. La captura se reduce en el navegador y solo la ve el admin.
- **El rival:** confirma o pone el suyo. Se compara el marcador de la serie, no los goles de cada partida. Si coincide, el ganador avanza.
- **Sin respuesta:** a los 5 minutos se da por bueno, con un aviso al rival al ponerse el resultado y otro a falta de 2. Se cierra cuando alguien abre el torneo, el partido o el panel y, si no, en la revisión de cada 5 minutos (ver 27).
- **Conflicto:** si no coinciden, primero lo intentan arreglar los equipos: aceptar el del rival, corregir el propio o mantenerlo con una captura, que entonces es obligatoria. Tienen hasta 30 minutos después del resultado más antiguo de los dos (siempre quedan al menos 25); reenviar el propio no lo alarga.
- **Disputa:** con las dos capturas, o al acabar ese plazo, pasa a un admin: sale como aviso en el panel, con los dos resultados y sus capturas. Da por bueno uno o pone otro. También se cierra si un equipo corrige el suyo y coincide.
- **Discord del staff:** un aviso al empezar el conflicto, con la hora límite, y otro si los dos adjuntan captura. Si se acaba el plazo, avisa la revisión (ver 27).
- **Cambios:** si cambia el rival o la hora, los resultados enviados se borran. El admin puede corregir un partido terminado con las mismas reglas de siempre.
- **Qué se ve:** al terminar, la página del partido enseña el marcador de cada partida.

## 20. Llamar a un admin (fase 4, paso 1)

Migración `20261225090000_add_tournament_admin_calls.sql`.

- **Quién y cuándo:** cualquiera de los dos equipos, mientras el torneo esté en juego, también con el partido cerrado (para protestar una incomparecencia). Elige un motivo y puede añadir hasta 300 caracteres.
- **Una abierta por equipo y partido:** hasta que un admin la resuelve no se puede abrir otra.
- **En el panel:** salen encima de los partidos y se actualizan solas cada 30 s, igual que los avisos. "Lo atiendo" se lo dice al equipo; "Resuelto" la cierra.
- **En Discord:** con `DISCORD_STAFF_WEBHOOK_URL`, las llamadas y las disputas se publican también en el canal del staff. Sin ella se quedan en el panel. Si Discord falla, el equipo no lo nota.
- **No frena nada:** los plazos del check-in y de los resultados siguen contando.

## 21. Chat del partido (fase 4, paso 2)

Migración `20261226090000_add_tournament_chat.sql`.

- **Quién:** los jugadores y gestores de los dos equipos, y los admins desde el panel ("Chat del partido", en cada partido). Nadie más lo lee: lo comprueba la base de datos con la sesión de cada uno.
- **Cuándo:** desde que se conocen los dos equipos y mientras el torneo esté en juego, también con el partido cerrado. Si cambia el rival, se borra.
- **Límites:** 500 caracteres por mensaje y 5 mensajes cada 10 segundos.
- **Sin Supabase Realtime:** pide los mensajes nuevos cada 5 segundos, solo con la pestaña a la vista (y en el panel, con el chat desplegado). Evita abrir la CSP y llevar el cliente de Supabase al navegador.

## 22. Cuadro para OBS (fase 4, paso 3)

- **`/tournaments/<slug>/overlay`:** solo el cuadro, con fondo transparente, escalado para llenar la fuente de navegador. El enlace está en el panel ("Cuadro para OBS").
- **Doble eliminación:** `?view=upper` o `?view=lower` enseñan solo ese cuadro, más grande.
- **Suizo:** la clasificación de los grupos hasta que se crean los playoffs; después, el cuadro.
- **Cuadros grandes:** las primeras rondas con más de 8 partidos desaparecen al terminar, para que el resto se lea.
- **Actualización:** cada 30 s. También cierra los partidos a los que se les ha pasado un plazo.

## 23. Descalificar o retirar a un equipo

- **Dónde:** en "Inscripciones" del panel, con el torneo en juego. Pide confirmación.
- **Qué pasa:** sus partidos con rival se dan al rival sin jugar. Los que aún no lo tienen se cierran solos cuando llega. Lo ya jugado no cambia.
- **Suizo:** queda eliminado: no se le vuelve a emparejar ni pasa a los playoffs.
- **En público:** sale como "Descalificado" en la lista de equipos y en la página del partido.
- **Readmitir:** quita la marca, pero no los resultados: los corrige el admin si aún se puede.
- **Base de datos:** `20261227090000_add_tournament_disqualification.sql` (`disqualified_at` en las inscripciones).

## 24. Duplicar un torneo y plantilla de normas

- **Duplicar:** enlace en la lista del panel. Rellena el formulario de "Nuevo torneo" con los ajustes y las normas del elegido, sin la fecha ni los equipos.
- **Normas:** un torneo nuevo trae escritas las de `config/tournament-rules.ts`, que se editan antes o después de crearlo.

## 25. Cambiar un jugador del roster

- **Quién:** solo un admin, en "Inscripciones" del panel, desde la inscripción hasta que termina el torneo. En 1v1 no hay cambios.
- **Qué se puede hacer:** que entre un miembro del equipo por otro jugador, que ocupe un hueco libre, o que un suplente pase a titular.
- **Contra las trampas:**
  - quien entra tiene que ser miembro del equipo y jugar (no staff);
  - no puede estar con otro equipo del torneo, ni haber salido de otro con el torneo en juego;
  - el panel enseña su rango y desde cuándo está en el equipo;
  - el motivo es obligatorio y cada cambio queda apuntado;
  - el rival lo ve en el chat de los partidos por jugar.
- **Sala:** si sale un jugador y aún no ha hecho nadie el check-in del partido, se crea una sala nueva, porque conoce la contraseña. Si ya están entrando, la puede renovar el admin.
- **Base de datos:** `20261228090000_add_tournament_roster_changes.sql`. Todo se comprueba ahí con el torneo bloqueado, así que dos cambios a la vez o un formulario viejo no estropean el roster.

## 26. Registro de decisiones

- **Qué se apunta:** todo lo que cambia un admin desde el panel: resultados, horas, salas, llamadas, inscripciones, roster, descalificaciones, ajustes y estado del torneo. Con el correo del admin, la hora y los nombres de ese momento.
- **Motivo obligatorio:** al corregir un resultado, descalificar y cambiar un jugador.
- **Dónde se ve:** en "Registro de decisiones" del panel y, las de un partido, en ese partido. No es público.
- **No se puede tocar:** la base de datos solo deja añadir y leer, ni el servidor puede editar o borrar. Se va si se borra el torneo.
- **Qué no se apunta:** lo que hace la web sola (incomparecencias y resultados que coinciden), los mensajes del chat y la predicción de la IA.
- **Si falla:** el cambio se queda hecho y el panel avisa de que no se ha apuntado.
- **Base de datos:** `20261229090000_add_tournament_decisions.sql`.

## 27. Revisión de los plazos

- **Qué hace:** `/api/cron/tick`, cada 15 minutos, cierra en los torneos en juego lo que haya vencido (incomparecencias y resultados sin respuesta) aunque nadie abra la web.
- **Avisa al staff en Discord** de lo que no puede decidir: un conflicto sin resolver al acabar el plazo o un partido sin nadie al acabar la cortesía.
- **Una sola vez:** cada plazo cae en un único turno de 15 minutos por reloj, así que no hace falta guardar qué se ha avisado. Si Vercel se salta un turno, ese aviso no sale en Discord, pero sigue en el panel.
- **Por qué cada 15:** es lo máximo del plan Hobby de Vercel (con menos, rechaza el despliegue), que además puede retrasar cada turno hasta 15 minutos y corta a las 5.000 ejecuciones al mes. Por eso Pick'em y torneos comparten tarea. Al abrir cualquier página del torneo los plazos se cierran al momento.

## 28. Equipos de prueba

- **Para qué:** probar un torneo entero sin gente. El panel añade los que se pidan, con el check-in hecho.
- **Solo en torneos privados** y antes de empezar, hasta llenar las plazas. Quedan apuntados en el registro de decisiones.
- **Qué son:** inscripciones sin equipo ni jugadores. No hacen el check-in de cada partido ni ponen resultados: eso lo hace el admin desde el panel.

## 29. Escala de letra

Los tamaños grandes que nacieron en torneos son ahora la escala única de toda la web (`_tokens.scss`): ningún texto baja de 14 px. Ya no existe `data-scale`.

Las normas se muestran en bloques separados por líneas en blanco; si la primera línea va en mayúsculas, es el título.

## 30. Una cuenta de Rocket League, un perfil verificado

Migración `20270101090000_add_unique_tracker_accounts.sql`.

- **El problema:** el enlace de RL Tracker no era único. Una persona con dos cuentas de Discord, o alguien que usara el Tracker de otro, podía estar verificado dos veces e inscribirse en dos equipos.
- **La cuenta:** `profiles.tracker_key` es el enlace sin dominio y en minúsculas (`epic/nombre`). `rocketleague.tracker.network` y `tracker.gg` cuentan como la misma.
- **Guardar sigue libre:** cualquiera puede poner cualquier enlace. Si se bloqueara al guardar, bastaría con poner el de un jugador para quitarle el sitio.
- **Al verificar:** el panel enseña los demás perfiles con ese Tracker y su estado. Si uno ya está verificado, no deja verificar y ofrece quitarle la verificación, con motivo, que le llega como un rechazo. La base de datos lo impide igualmente con un índice único sobre las revisiones verificadas.
- **Lo que ya había:** si una cuenta estaba verificada en dos perfiles, se queda la más antigua y las demás vuelven a pendientes.

## 31. Rango máximo por torneo

Migración `20270102090000_add_tournament_rank_cap.sql`.

- **Para qué:** torneos por niveles, por ejemplo "hasta Champion III".
- **Qué cuenta:** el peak verificado de cada jugador en la modalidad del torneo, titulares y suplentes. Quien no tenga peak en esa modalidad tampoco puede entrar.
- **Dónde se elige:** "Rango máximo" en el formulario del torneo, al crearlo o después. Vacío es sin límite.
- **Quién lo comprueba:** la base de datos, al meter a cada jugador en una inscripción (`over_rank_cap`, `rank_missing`). No se comprueba lo que hace el staff ni los equipos de prueba. Tampoco se vuelve a mirar si el límite cambia o un jugador sube después: el panel marca en "Inscripciones" a quien no lo cumple.
- **En público:** la cabecera del torneo enseña el rango máximo.

## 32. Moderación del chat

- **Reportar:** cada mensaje del rival lleva "Reportar" (`POST /api/tournaments/chat-report`). La base de datos comprueba que quien reporta juega el partido y que el mensaje es del otro equipo; un reporte por jugador y mensaje, como mucho 10 cada 10 minutos. Solo el primer reporte de un mensaje avisa al staff en Discord, sin el texto: se lee en el panel.
- **Ocultar:** el staff lo oculta desde el chat del partido o desde "Moderación del chat" en el panel del torneo. Los jugadores lo reciben sin texto ("Un admin ha ocultado este mensaje") y el panel lo sigue mostrando, marcado. Los ocultos vuelven en cada consulta del chat, así que quien ya lo tenía en pantalla lo ve cambiar sin recargar. Al volver a mostrarlo, el jugador lo ve al recargar.
- **Silenciar:** con motivo obligatorio, a quien escribió un mensaje, en todos los chats del torneo. Puede seguir leyendo; al escribir ve que está silenciado. Se quita desde la lista de silenciados.
- **Registro:** ocultar, mostrar, descartar reportes, silenciar y quitar el silencio quedan en el registro de decisiones con el autor del mensaje, pero sin copiar su texto, porque el registro se conserva cuando el chat se borre.
- **Base de datos:** `20270103090000_add_chat_moderation.sql`.

## 33. Avisos en la web (campana)

- **Fuente única:** la web. Los jugadores ya no reciben menciones en Discord (§34).
- **Qué avisa:** check-in abierto, partido listo, el rival ha puesto el resultado, un admin atiende la llamada y la verificación de rangos. Los tres primeros salen de `dueNotices`; el cuarto, de "Lo atiendo" en el panel; el último, de la revisión de rangos.
- **A quién:** a los jugadores activos de cada inscripción. Cada aviso tiene una clave con el torneo y no se repite a la misma persona.
- **Cómo se ve:** campana junto al menú de cuenta, solo con sesión, con el número sin leer (sale en `/api/players/session`). Al abrirla carga los 20 últimos (`GET /api/players/notifications`) y los da por leídos (`POST`). El texto se escribe en el idioma de quien lo lee; los enlaces de torneos privados van a "Mis torneos", porque el suyo lleva el código secreto.
- **Sin sondeo:** el número se actualiza al cambiar de página. La página del partido ya se refresca sola.
- **Base de datos:** `20270104090000_add_player_notifications.sql`.

## 34. Sin menciones a jugadores en Discord

- **Qué se quita:** el webhook del canal de torneos (`DISCORD_TOURNAMENT_WEBHOOK_URL`), que mencionaba a los jugadores al abrir el check-in, al estar listo su partido, al poner el rival el resultado y al verificar o rechazar sus rangos. Todo eso llega ahora solo a la campana.
- **Base de datos:** `20270105090000_drop_discord_player_notices.sql` borra el registro de avisos enviados (`tournament_player_notices`) y las funciones que leían el id de Discord (`tournament_discord_ids`, `player_discord_id`), y añade los avisos de rangos a la campana.
- **Lo que sigue en Discord:** el login, los avisos al staff (`DISCORD_STAFF_WEBHOOK_URL`) y los anuncios del Pick'em (`DISCORD_PICKEM_WEBHOOK_URL`).

## 35. Anuncios del staff

- **Para qué:** decir algo a todos los participantes a la vez, como un retraso o un cambio de servidor.
- **Dónde se escribe:** sección "Anuncios" del panel del torneo, en cuanto deja de ser borrador. Hasta 500 caracteres.
- **Quién lo recibe:** la campana de los jugadores activos de cada equipo aceptado que no se ha retirado ni ha sido descalificado. Sin ninguno, no se publica.
- **En público:** la página del torneo enseña los 3 últimos en "Avisos de la organización".
- **Borrar:** lo quita de la página y de la campana de todos.
- **Registro:** publicar y borrar quedan en el registro de decisiones con las primeras 80 letras del texto.
- **Base de datos:** `20270106090000_add_tournament_announcements.sql`.

## 36. Conservación de datos

- **Plazo:** 60 días desde que el torneo pasa a acabado (`RETENTION_DAYS`). El momento se guarda en `finished_at`; si se reabre, se borra, y al volver a cerrarlo empieza otra vez.
- **Qué se borra:** los mensajes del chat (y sus reportes), los silencios, las salas con su contraseña, los avisos de la campana del torneo y las capturas y repeticiones, tanto del almacenamiento como de los resultados.
- **Qué se queda:** el torneo, las inscripciones, los partidos con sus marcadores, los anuncios y el registro de decisiones, que nunca copia el texto de los mensajes (§32).
- **Cuándo:** en el cron cada 15 minutos, como mucho 5 torneos por pasada. Primero los ficheros y después la base de datos; si algo falla, el torneo queda pendiente y se reintenta. Al terminar se marca `data_purged_at`.
- **Torneos ya acabados:** cuentan desde el día en que se aplica la migración.
- **Base de datos:** `20270107090000_add_tournament_data_retention.sql`.

## 37. Revisión de torneos cada minuto

- **Por qué:** el plan Hobby de Vercel solo lanza el tick cada 15 minutos, así que un resultado sin respuesta o un check-in podían cerrarse hasta 15 minutos tarde.
- **Cómo:** pg_cron en Supabase llama cada minuto a `GET /api/cron/minute` con `Authorization: Bearer <CRON_SECRET>`, que solo ejecuta la tarea `tournaments`. La URL y la clave están en Vault (`cron_minute_url`, `cron_secret`); sin ellas la llamada no se hace.
- **Respaldo:** si la tarea de torneos nunca se ha ejecutado o lleva más de 7 minutos sin hacerlo, el tick de Vercel la lanza también. Si llega pero falla, no, porque el problema no es el turno.
- **Avisos al staff sin repetir:** cada plazo vencido se apunta en `tournament_escalations` (partido, motivo y vencimiento) antes de avisar. Ya no depende de turnos de 15 minutos, así que da igual la frecuencia, los retrasos o que coincidan dos ejecuciones.
- **Historial de pg_cron:** se borra lo de más de 7 días cada noche.
- **Base de datos:** `20270111090000_add_minute_tournament_cron.sql`.

## 38. Rangos verificados en la plantilla del equipo

- **Qué se ve:** junto a cada jugador, tres casillas fijas (1v1, 2v2 y 3v3), cada una con la insignia y la abreviatura de la comunidad (GC1, C2, D3, SSL), solo si el staff ha verificado sus rangos. El nombre completo sale al pasar el ratón y en el lector de pantalla. Nunca el MMR.
- **Modo sin rango:** la casilla queda vacía, con el corte en diagonal.
- **Sin verificar:** si ha declarado algún rango pero la revisión está pendiente, rechazada o no la ha pedido, las tres casillas salen vacías con "Rango sin verificar". No se enseña ningún rango declarado.
- **Sin rangos:** si no ha declarado ninguno, las casillas vacías con "Sin rangos declarados".
- **Quién lo ve:** cualquiera que abra el equipo; la plantilla es pública.
- **Base de datos:** `20270112090000_add_team_roster_rank_status.sql` (`team_roster` devuelve también `rank_status`).

## 39. Calendario y recordatorios por correo

- **Añadir al calendario:** en cada torneo que no ha acabado, un enlace a Google Calendar con el evento relleno y un `.ics` (Apple, Outlook y otros) con aviso una hora antes. El evento dura 3 horas, o hasta `finished_at` si ya acabó. El `UID` es estable (`tournament-<id>@crow6esports.com`), así que al descargarlo de nuevo se actualiza en vez de duplicarse.
- **Suscripción:** `/api/tournaments/calendar.ics?l=<idioma>` da todos los torneos públicos (sin borradores ni privados); la página de torneos lo enlaza con `webcal://` para que el sistema se suscriba. Sin `s=` es el feed; con `s=<slug>` es un solo torneo. La CDN lo guarda 5 minutos.
- **Recordatorios por correo:** opcionales y desactivados por defecto; cada jugador los activa en "Mi cuenta" (`profiles.reminder_locale`, el idioma en que los quiere, o null). Llegan al correo de su cuenta de Discord.
- **Cuándo:** `day_before`, en las 24 horas antes de `starts_at` con el torneo en inscripción o check-in, a los jugadores activos de las inscripciones aceptadas; `check_in_open`, en cuanto el staff abre el check-in, a quien aún no lo ha hecho. Los manda la tarea `tournaments` (cada minuto por pg_cron, §37).
- **Sin repetir:** cada envío se apunta antes en `tournament_reminder_log` (torneo, persona, tipo). Si Resend falla, se borra el apunte y se reintenta en la pasada siguiente. Se envía en lotes de 100, cada correo a un solo destinatario.
- **Privacidad:** la función `tournament_reminder_recipients` solo la llama el servidor con la clave de servicio; el correo nunca sale de ahí. El correo trae un enlace a la cuenta para desactivarlos. Se actualizaron la política de privacidad y las bases del Pick'em, que decían que el email no se usaba para escribir.
- **Sin `RESEND_API_KEY`:** no se manda nada. El remitente es `TRYOUT_EMAIL_FROM`.
- **Base de datos:** `20270115090000_add_tournament_email_reminders.sql`.
