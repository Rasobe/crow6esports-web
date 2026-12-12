# Equipos por CSV con MMR

Fecha: 12-12-2026. Estado: PR 1 implementado.

## 1. Objetivo

Cargar todos los equipos de un evento de golpe desde una hoja de cálculo, con el **peak de MMR de 2v2** de cada jugador. Con eso:

- se calcula el **MMR medio** de cada equipo;
- los **seeds** se ordenan solos por esa media;
- el MMR se ve en público, junto a cada plantilla.

Pensado para torneos amateur (BRSL, la futura Crow 6 Cup), donde no hay Liquipedia. La importación desde Liquipedia sigue igual para los torneos profesionales.

## 2. La plantilla

Se descarga desde el admin de cada evento. Es un CSV con una fila por equipo:

```
club;tag;region;logo_url;jugador1;mmr1;jugador2;mmr2;jugador3;mmr3;suplente;mmr_suplente
Crow 6 eSports;C6;EU;https://...;Gato;1650;Blackito;1590;Pychake;1610;;
```

- **Separador:** punto y coma, con BOM UTF-8, para que Excel en español lo abra en columnas y con tildes. Al subir se acepta también la coma, que es lo que exporta Google Sheets.
- **Obligatorios:** `club`, `region` y los 3 titulares con su MMR.
- **Opcionales:** `tag` (hasta 6 caracteres), `logo_url` (https) y el suplente.
- **MMR:** entero de 0 a 3000, el peak de 2v2. La columna del suplente es opcional aunque haya suplente.

## 3. Reglas

- **MMR medio** = media de los **3 titulares**, redondeada. El suplente no cuenta.
- **Seeds:** del MMR medio más alto al más bajo; a igual media, manda el orden del CSV. Decide los byes del cuadro, igual que hoy.
- **Cuándo se puede importar:** solo en borrador y sin cuadro. La importación **sustituye** a los equipos actuales, con confirmación. Así se puede corregir la hoja y volver a subirla.
- **Grupos ya repartidos:** la importación los vacía (avisándolo antes), porque apuntan a los equipos que se van. En borrador nadie los ha podido pronosticar, y con el botón de serpiente se vuelven a repartir en un clic.
- **Reparto en serpiente:** en el paso 1 de la fase de grupos, "Repartir por seed" con el número de grupos (solo los que dan grupos iguales de 2 o más). Va por seed: 1A, 2B, 3B, 4A… Con equipos de una hoja, el seed es el MMR medio. Después se puede retocar a mano.

## 4. Flujo en el admin

En la sección Equipos del evento:

1. **Descargar plantilla.**
2. **Subir CSV.** El servidor lo lee y enseña una **vista previa**, sin guardar nada todavía:
   - los equipos en el orden de seed que quedaría, con su MMR medio;
   - errores por fila: falta un titular, MMR no numérico o fuera de rango, club o tag repetido, logo que no es https.
3. **Confirmar importación**, solo si no hay errores. Se guardan todos los equipos o ninguno.

Lo que se ve en la vista previa es lo que se guarda: la confirmación reenvía el mismo CSV y se vuelve a validar en el servidor. La hoja se lee en UTF-8 y, si no lo es, en Windows-1252 (lo que guarda Excel con "CSV delimitado por comas").

## 5. Datos

Migración aditiva en `pickem_teams`:

```sql
alter table public.pickem_teams
  add column tag text check (tag is null or char_length(tag) between 1 and 6),
  add column player_mmr integer[] check (
    player_mmr is null
    or (cardinality(player_mmr) = jsonb_array_length(players)
        and 0 <= all (player_mmr) and 3000 >= all (player_mmr))
  );
```

- `player_mmr` va en el mismo orden que `players` (titulares y luego el suplente). Un suplente sin MMR se guarda como `null` dentro del array.
- Los equipos actuales quedan con `tag` y `player_mmr` a `null`: todo sigue funcionando y simplemente no enseñan MMR.
- Dominio: `PickemTeam` gana `tag` y `playerMmr`. Se añaden `teamAverageMmr(team)` (null si falta el MMR de algún titular) y `seedsByMmr(teams)`, con tests.

## 6. En público

- **Plantillas** (diálogo de la serie en el directo y "Ver plantillas" al predecir): cada jugador con su MMR, y el MMR medio del equipo.
- **Tag** junto al nombre donde haya sitio, por ejemplo en las tarjetas de la serie en móvil.
- Equipos sin MMR (los de Liquipedia): todo igual que ahora.

## 7. Arquitectura

- `domain/pickem`: `teamAverageMmr`, `seedsByMmr` y la validación de un equipo importado.
- `application/pickem`: `previewTeamImport(rows)`, `importTeamSheet(repository, stages, event, rows)` y `assignPickemGroupsBySeed`.
- `infrastructure/pickem`: lector CSV propio (sin dependencias: comillas, `;` o `,`, BOM y saltos de línea de Windows), el generador de la plantilla y los handlers. Rutas: `GET /api/admin/pickem/teams-template` para la plantilla, la página `/admin/pickem/<evento>/import` para subir y ver la vista previa, y la ruta de acciones del evento (`import_sheet`, `assign_groups_snake`) para confirmar.
- Límites: CSV de hasta 32 KB y 64 equipos.

## 8. Entrega

| PR  | Contenido                                                                                             | Migración                                  |
| --- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| 1   | Migración, dominio con tests, plantilla, lector CSV, vista previa, importación y reparto en serpiente | Sí, aditiva. Se ejecuta antes de fusionar. |
| 2   | MMR y tag en público (directo, predicciones y admin)                                                  | No                                         |

## 9. Decisiones

1. **MMR:** peak de 2v2 por jugador (decidido el 12-12-2026).
2. **Suplente:** no cuenta en la media (decidido el 12-12-2026).
3. **Datos del club:** nombre, tag, región y logo; sin redes ni contactos (decidido el 12-12-2026).
4. **Visibilidad:** el MMR medio y el de cada jugador son públicos (decidido el 12-12-2026).
5. **País:** solo región, sin país (12-12-2026; se puede añadir más adelante).
6. **Serpiente:** botón para repartir los grupos por seed en serpiente (decidido el 12-12-2026).
