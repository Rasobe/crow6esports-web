# Pick'em por fases: grupos + playoffs

Fase 1 del motor de torneos. Objetivo: que el Pick'em soporte eventos con varias fases encadenadas, empezando por **fase de grupos + playoffs** (FIFAe World Cup 2026, 11 y 12 de enero de 2027), sin romper los eventos existentes y dejando la base para el suizo y la futura Crow 6 Cup.

## 1. Caso de referencia: FIFAe World Cup 2026

- 16 selecciones, 2 grupos de 8, doble round robin.
- Enfrentamientos de 2 partidas (So2): puede haber empate. Puntúa 3 / 1 / 0.
- 1º y 2º de cada grupo → cuartos. 3º a 6º → octavos. 7º y 8º → eliminados.
- Playoffs: eliminación directa con 12 equipos, todo Bo7. Los 4 primeros de grupo tienen bye en octavos.

## 2. Qué se pronostica en una fase de grupos

Pronosticar los 112 enfrentamientos uno a uno no es jugable. Cada jugador **ordena los equipos de cada grupo** antes de que empiece la fase.

Puntuación por equipo (propuesta, ajustable):

| Acierto                                                 | Puntos |
| ------------------------------------------------------- | ------ |
| Zona correcta (pasa directo / va a octavos / eliminado) | 1      |
| Además, posición exacta                                 | +1     |

Un grupo de 8 da como máximo 16 puntos y los dos grupos del FIFAe, 32. Los playoffs del FIFAe (11 series con la puntuación actual: ganador 1, marcador exacto +2, final ×2) dan como máximo 36. Las dos fases pesan parecido.

Las **zonas** las define la fase, no el código, para que el mismo modelo valga para otros torneos:

```json
[
  { "from": 1, "to": 2, "key": "direct" },
  { "from": 3, "to": 6, "key": "playoffs" },
  { "from": 7, "to": 8, "key": "eliminated" }
]
```

- **Cierre:** las predicciones de grupos se cierran a la hora de inicio de la fase.
- **Resultado:** el admin introduce la **clasificación final** de cada grupo cuando termina. Los desempates los decide el organizador, así que no se recalculan aquí. Al guardarla se puntúan todas las predicciones de ese grupo.

## 3. Modelo de dominio

Contexto nuevo dentro de `src/domain/pickem/` (sin dependencias de Astro):

```ts
type StageKind = "groups" | "bracket"; // "swiss" en una fase posterior

interface PickemStage {
  id: string;
  eventId: string;
  position: number; // orden dentro del evento, desde 0
  kind: StageKind;
  name: string; // "Fase de grupos", "Playoffs"
  startsAt: string | null; // cierre de las predicciones de la fase
  bracketFormat: EventFormat | null; // solo en "bracket"
  zones: GroupZone[]; // solo en "groups"
}

interface GroupZone {
  from: number;
  to: number;
  key: "direct" | "playoffs" | "eliminated";
}

interface PickemGroup {
  id: string;
  stageId: string;
  name: string; // "Grupo A"
  position: number;
  teamIds: string[];
  /** Clasificación final (ids en orden); null hasta que el admin la introduce. */
  standings: string[] | null;
}

interface GroupPick {
  groupId: string;
  order: string[];
} // ids en el orden pronosticado
```

Funciones puras con sus tests:

- `scoreGroupPick(pick, group, zones)` → puntos o `null` si el grupo aún no tiene clasificación.
- `zoneOf(position, zones)`.
- `isValidGroupPick(pick, group)`: el orden contiene exactamente los equipos del grupo, sin repetir.
- `isStageLocked(stage, now)`.
- `seedsFromStandings(groups, seedMap)` → equipos de playoffs con su seed (ver sección 6).

## 4. Base de datos (migración aditiva)

```sql
create table public.pickem_stages (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.pickem_events (id) on delete cascade,
  position integer not null check (position >= 0),
  kind text not null check (kind in ('groups', 'bracket')),
  name text not null check (char_length(name) between 1 and 60),
  starts_at timestamptz,
  bracket_format text check (bracket_format in ('single_elim', 'double_elim')),
  zones jsonb not null default '[]',
  unique (event_id, position),
  check ((kind = 'bracket') = (bracket_format is not null))
);

create table public.pickem_groups (
  id uuid primary key default gen_random_uuid(),
  stage_id uuid not null references public.pickem_stages (id) on delete cascade,
  name text not null,
  position integer not null,
  team_ids uuid[] not null,
  standings uuid[]                                 -- null hasta que termina
);

create table public.pickem_group_predictions (
  user_id uuid not null references auth.users (id) on delete cascade,
  group_id uuid not null references public.pickem_groups (id) on delete cascade,
  team_order uuid[] not null,
  points integer check (points >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, group_id)
);

create table public.pickem_ai_group_predictions (
  group_id uuid primary key references public.pickem_groups (id) on delete cascade,
  team_order uuid[] not null,
  reason_es text not null, reason_en text not null,
  points integer check (points >= 0)
);

alter table public.pickem_series add column stage_id uuid references public.pickem_stages (id) on delete cascade;
```

- **Eventos existentes:** la migración crea, por cada evento, una fase `bracket` en la posición 0 con su `format`, y rellena `stage_id` en sus series. `pickem_events.format` se mantiene por compatibilidad; la quitaría en una migración posterior, cuando nada la lea.
- **Puntuación en la base de datos:** como ahora con las series. Un trigger puntúa la predicción al guardarla y otro repuntúa todo el grupo cuando cambia `standings`. La fórmula vive en SQL (`pickem_group_pick_points`) y en TypeScript (`scoreGroupPick`), con un comentario en ambas que obliga a cambiarlas juntas. La migración se probó en un Postgres local con los mismos casos que los tests de TypeScript.
- **RLS:** cada jugador lee y escribe solo sus predicciones, y solo mientras la fase no esté cerrada (comprobado en la política con `starts_at`). Las de la IA y los grupos son de lectura pública.
- **Rankings:** aciertos y predicciones siguen contando solo series; los puntos de grupos suman al total. `pickem_leaderboard`, `pickem_season_leaderboard` y `pickem_player_history` pasan a sumar `pickem_predictions.points + pickem_group_predictions.points`. Es el único cambio que toca funciones existentes. Va en la misma migración, con `create or replace`, y devuelve exactamente las mismas columnas, para que el código desplegado siga funcionando antes y después.

## 5. Flujo del admin

1. Crear el evento como hoy y elegir su estructura: "Solo cuadro" (como ahora) o "Grupos + playoffs".
2. **Fase de grupos:**
   - número de grupos y nombre de cada uno;
   - zonas (con valores por defecto para el formato FIFAe);
   - hora de inicio, que es la de cierre;
   - asignar los equipos a cada grupo.
3. Abrir el evento: los jugadores ordenan los grupos y la IA genera su orden.
4. Al acabar cada grupo, el admin introduce la clasificación final. Se puntúa al momento.
5. Con todos los grupos cerrados, **"Crear playoffs desde los grupos"**:
   - aplica el mapa de seeds y genera el cuadro con el constructor actual, que ya resuelve los byes;
   - el admin lo revisa en la vista del cuadro, ajusta horarios y lo publica.
6. A partir de ahí, el flujo de series es el de siempre.

## 6. De grupos a playoffs: mapa de seeds

La fase de playoffs guarda de dónde sale cada seed:

```json
{
  "1": "A1",
  "2": "B1",
  "3": "A2",
  "4": "B2",
  "5": "A3",
  "6": "B3",
  "7": "A4",
  "8": "B4",
  "9": "A5",
  "10": "B5",
  "11": "A6",
  "12": "B6"
}
```

Con el cruce estándar del constructor, los seeds 1 a 4 tienen bye y en octavos se juega 5-12, 6-11, 7-10 y 8-9. Si el cruce oficial es distinto, el admin cambia el mapa antes de crear el cuadro. La vista previa del cuadro, que ya existe, sirve para comprobarlo.

## 7. Jugador

- **Página de juego:** una pestaña o bloque por fase. En grupos, cada grupo es una lista ordenable:
  - botones subir y bajar en cada equipo, accesibles con teclado y lectores de pantalla;
  - arrastrar y soltar como mejora en escritorio;
  - la lista pinta las zonas (directo, octavos, eliminado), para que se entienda qué se juega cada posición.
- **Estado:** guardado automático con aviso de "Guardado", y bloqueo visible al cerrar la fase.
- **Durante y después:** la tabla real junto al pronóstico propio y el de la IA, con los puntos por equipo.
- **Ranking e historial:** sin cambios visuales; los puntos de grupos suman en el total del evento.

## 8. IA

`AiPredictor` gana un método para ordenar grupos. Recibe los equipos con su región, sus jugadores y el contexto que ya usa, y devuelve un orden con su razonamiento en español e inglés. Mismo modelo, mismo adaptador de Claude y misma protección ante respuestas inválidas: se valida que el orden contenga exactamente los equipos del grupo.

## 9. Fuera de esta fase

- Suizo, como tipo de fase nuevo sobre esta misma base.
- Pronóstico partido a partido dentro de los grupos.
- Grupos en el modo libre, en las imágenes para compartir y en la importación automática desde Liquipedia. La importación de equipos ya funciona y sirve igual.
- Todo lo de la Crow 6 Cup: inscripciones, check-in, reporte de resultados, salas y resultados automáticos.

## 10. Entrega por PR

| PR  | Contenido                                                                                                                                          | Migración                                  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| 1   | Dominio de fases y grupos y su puntuación, con tests. Tablas, triggers, RLS y relleno de fases de los eventos existentes. Rankings sumando grupos. | Sí, aditiva. Se ejecuta antes de fusionar. |
| 2   | Admin: estructura del evento, grupos, clasificación final y creación de playoffs desde los grupos.                                                 | No                                         |
| 3   | Jugador: ordenar grupos, cierre, resultados y puntos.                                                                                              | No                                         |
| 4   | IA de grupos y su presencia en el directo y el resumen del evento.                                                                                 | No                                         |

Cada PR deja la web funcionando. Hasta que no exista un evento con grupos, nada cambia para los jugadores.

## 11. Decisiones

1. **Puntuación de grupos:** 1 por zona y +1 por posición exacta (decidido el 12-12-2026).
2. **Cierre:** uno para toda la fase de grupos, a la hora de inicio de la fase (decidido el 12-12-2026).
3. **Playoffs del FIFAe:** pendiente de confirmar el cruce oficial cuando se publique el cuadro.
