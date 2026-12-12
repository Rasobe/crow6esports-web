# Pick'em: fase suiza

Estado: aprobado. PR 1 y PR 2 implementados.

Segundo tipo de fase del motor de torneos, sobre la base de fases de `2026-12-12-pickem-stages-groups-design.md`. Objetivo: eventos con estructura **suizo + playoffs**, como las RLCS.

## 1. Caso de referencia

- 16 equipos. Pasa quien llega a 3 victorias y queda fuera quien suma 3 derrotas.
- 5 rondas como mucho: 8, 8, 8, 6 y 3 series (33 en total). Bo5 por defecto; el admin puede cambiarlo por serie, como hoy.
- Los 8 clasificados van a playoffs (cuadro de eliminación simple o doble, el constructor actual).

Los parámetros (victorias para pasar, derrotas para caer) son de la fase y no del código, para que valga para otros torneos.

## 2. Qué pronostican los jugadores (decidido)

**Serie a serie**, como en el cuadro: ganador y marcador de cada serie, con la misma puntuación (1 por ganador, +2 por marcador exacto). Cada ronda aparece en la página de juego cuando el admin la genera, y cada serie se cierra a su hora.

Lo que se reutiliza sin cambios: tabla de predicciones, puntuación en la base de datos (trigger actual), RLS, rankings, jugador de la jornada, avisos de Discord y la actualización automática de la IA, que ya predice las series abiertas con los dos equipos conocidos.

## 3. Emparejamientos (decidido: automáticos y editables)

Botón **«Generar ronda N»**, disponible cuando todas las series de la ronda anterior tienen resultado:

1. Se calcula el balance de cada equipo vivo (victorias-derrotas) con las series terminadas de la fase.
2. Se agrupan por balance (2-0, 1-1, 0-2…).
3. Dentro de cada grupo, ordenados por seed, **el mejor contra el peor** (1 contra 16 en la primera ronda), evitando repetir rival. Si no hay forma de evitarlo, se permite la revancha.
4. Si un grupo queda impar, el peor seed baja al grupo siguiente (no pasa con 16 equipos y 3/3, pero el algoritmo lo cubre).

Después el admin puede **retocar los cruces** de la ronda mientras sus series no hayan empezado. Si cambia los equipos de una serie, se borran las predicciones que ya no encajan (el helper `deleteUserPicksOutside` ya existe). Si el cruce oficial usa otra regla, se ajusta a mano.

## 4. Clasificación y paso a playoffs

Función pura `swissStandings(stage, teams, series)`: por equipo, victorias, derrotas, diferencia de partidas, rivales y estado (`alive`, `advanced`, `eliminated`).

Orden de los clasificados para el seed de playoffs (propuesta):

1. Balance (3-0, luego 3-1, luego 3-2).
2. Diferencia de partidas.
3. Seed inicial.

**«Crear playoffs desde el suizo»**, con todos los equipos ya decididos: el admin ve el orden propuesto, puede reordenarlo (mismo control que la clasificación de grupos) y se genera el cuadro con el constructor actual. Se puede rehacer mientras ninguna serie de playoffs se haya jugado.

## 5. Modelo y base de datos (migración aditiva)

```sql
alter table public.pickem_stages drop constraint <kind_check>;
alter table public.pickem_stages add constraint pickem_stages_kind_check
  check (kind in ('groups', 'bracket', 'swiss'));
alter table public.pickem_stages
  add column swiss_wins integer check (swiss_wins between 1 and 5),
  add column swiss_losses integer check (swiss_losses between 1 and 5),
  add check ((kind = 'swiss') = (swiss_wins is not null and swiss_losses is not null));

alter table public.pickem_series drop constraint <side_check>;
alter table public.pickem_series add constraint pickem_series_side_check
  check (side in ('upper', 'lower', 'final', 'swiss'));
```

- `side = 'swiss'` y `round` = ronda suiza. Sin `winner_to` ni `loser_to`: el siguiente cruce no está fijado de antemano.
- La puntuación no cambia: solo `final` multiplica.
- En el dominio: `SeriesSide = BracketSide | "swiss"`, `StageKind` gana `"swiss"`, la fase gana `swiss: { wins, losses } | null`, y `EventStructure` gana `"swiss_bracket"`.

**Separar el suizo del cuadro.** Hoy todo lo que lee las series da por hecho que son del cuadro (unas 30 llamadas: proyección, cuadro en directo, admin, resultados, IA, imágenes, resumen). Dos cambios para que nada se mezcle:

- Un helper `bracketSeries(series)` que filtra las del cuadro, usado en todo lo que dibuja o recorre el cuadro. Lo que solo cuenta series (rankings, avisos, estadísticas) sigue viéndolas todas.
- `replaceSeries` borra solo las series de la fase de cuadro, no las del evento entero. Las series del suizo se crean con un método nuevo, `addStageSeries(stageId, series)`.

## 6. Admin

1. Al crear el evento, estructura nueva: **«Suizo + playoffs»**.
2. Fase suiza: victorias para pasar y derrotas para caer (3 y 3 por defecto).
3. Ronda a ronda: generar, retocar cruces, poner horarios y meter resultados. Los resultados usan el mismo formulario que las series del cuadro.
4. Tabla de balances en vivo en el panel.
5. Crear playoffs desde el suizo (sección 4).

## 7. Jugador y público

- **Página de juego:** las series del suizo aparecen por ronda, con el balance en juego («Ronda 3 · 1-1»). Mismo componente de predicción que el cuadro.
- **Página pública del evento:** vista del suizo con la tabla de balances (quién ha pasado, quién está fuera) y las rondas en columnas, agrupadas por balance, reutilizando `MatchCard` y el diálogo de la serie. Con los playoffs creados, el cuadro aparece debajo o en una pestaña.
- **IA:** sin trabajo nuevo de predicción: la actualización automática ya cubre las series abiertas con equipos conocidos. Al generar una ronda, el admin también puede pedirla a mano.

## 8. Fuera de esta fase

- Pick'em de golpe (3-0, 0-3 y clasificados).
- Suizo en el modo libre y en las imágenes para compartir.
- Emparejamientos con Buchholz u otras reglas de desempate.

## 9. Entrega por PR

| PR  | Contenido                                                                                                                                                                                                        | Migración                                  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| 1   | Dominio del suizo (balances, emparejamientos, orden de clasificados) con tests. Migración. Separar suizo y cuadro (`bracketSeries`, `replaceSeries` sin tocar el suizo, `addStageSeries`). Sin cambios visibles. | Sí, aditiva. Se ejecuta antes de fusionar. |
| 2   | Admin: estructura «Suizo + playoffs», ajustes de la fase, generar y retocar rondas, tabla de balances y crear playoffs desde el suizo.                                                                           | No                                         |
| 3   | Jugador y público: rondas en la página de juego, vista pública del suizo y su presencia en el resumen del evento.                                                                                                | No                                         |

Cada PR deja la web funcionando. Hasta que exista un evento suizo, nada cambia para los jugadores.

## 10. Decisiones

1. **Qué se pronostica:** serie a serie (decidido el 12-12-2026).
2. **Emparejamientos:** automáticos, el mejor contra el peor dentro de cada balance y sin revanchas, editables por el admin (decidido el 12-12-2026).
3. **Peso del suizo en el ranking:** cada serie del suizo puntúa igual que una del cuadro (1 por ganador, +2 por marcador exacto), como es habitual en los pick'em serie a serie. El suizo pesa más porque tiene más series (decidido el 12-12-2026).
4. **Orden de los clasificados para playoffs:** balance, diferencia de partidas y seed, editable (propuesta).
