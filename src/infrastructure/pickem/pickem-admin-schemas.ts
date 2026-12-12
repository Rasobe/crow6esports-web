import { z } from "zod";
import {
  EVENT_FORMATS,
  EVENT_STATUSES,
  PLAYERS_MAX,
  PLAYERS_MIN,
} from "@/domain/pickem/pickem-event";
import { EVENT_STRUCTURES, type SeedMap } from "@/domain/pickem/pickem-stage";
import { madridLocalToIso } from "./madrid-time";

export const slugSchema = z
  .string()
  .trim()
  .max(80)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

export const seriesIdSchema = z.uuid();

const seasonField = z.coerce.number().int().min(2020).max(2100);

export const eventSeasonSchema = z.object({ season: seasonField });

export const createEventSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    slug: slugSchema,
    startsOn: z.iso.date(),
    endsOn: z.iso.date(),
    format: z.enum(EVENT_FORMATS),
    season: seasonField,
    structure: z.enum(EVENT_STRUCTURES).default("bracket"),
  })
  .refine(({ startsOn, endsOn }) => endsOn >= startsOn, { path: ["endsOn"] });

export const eventStatusSchema = z.object({ status: z.enum(EVENT_STATUSES) });

/** Un jugador por línea o separados por comas: así se pegan desde Liquipedia sin retocar. */
const playersSchema = z
  .string()
  .transform((raw) =>
    raw
      .split(/[\n,]/)
      .map((name) => name.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.string().max(32)).min(PLAYERS_MIN).max(PLAYERS_MAX));

export const teamSchema = z.object({
  name: z.string().trim().min(1).max(60),
  region: z.string().trim().min(1).max(20),
  seed: z.coerce.number().int().min(1).max(64),
  logoUrl: z
    .string()
    .trim()
    .max(500)
    .refine((url) => url === "" || /^(https:\/\/|\/)/.test(url))
    .transform((url) => (url === "" ? null : url)),
  players: playersSchema,
});

export const importUrlSchema = z.object({ url: z.url().max(500) });

export const teamIdSchema = z.object({ teamId: z.uuid() });

const bestOfSchema = z.coerce
  .number()
  .refine((value): value is 3 | 5 | 7 => value === 3 || value === 5 || value === 7);

/** Vacío para dejar la serie sin hora; si no, hora peninsular del input del panel. */
export const scheduleSchema = z.object({
  startsAt: z
    .string()
    .trim()
    .transform((value, context) => {
      if (value === "") return null;
      const iso = madridLocalToIso(value);
      if (!iso) context.addIssue({ code: "custom", message: "invalid date" });
      return iso;
    }),
  bestOf: bestOfSchema,
});

const scoreSchema = z
  .string()
  .trim()
  .regex(/^[0-4]?$/);

/** Marcador opcional: los dos vacíos no tocan el resultado; uno solo relleno no es válido. */
export const resultSchema = z
  .object({ scoreA: scoreSchema.default(""), scoreB: scoreSchema.default("") })
  .refine(({ scoreA, scoreB }) => (scoreA === "") === (scoreB === ""))
  .transform(({ scoreA, scoreB }) =>
    scoreA === "" ? null : { scoreA: Number(scoreA), scoreB: Number(scoreB) },
  );

/** Campos de una serie dentro del formulario del cuadro entero: `bestOf:<id>`, `scoreA:<id>`… */
export const seriesField = (name: "startsAt" | "bestOf" | "scoreA" | "scoreB", id: string) =>
  `${name}:${id}`;

/** El desplegable "perdedor de…" de un hueco del lower: `drop:<id>:<a|b>`. */
export const dropField = (seriesId: string, slot: "a" | "b") => `drop:${seriesId}:${slot}`;

/** Lee el hueco del botón "Cambiar" (`<id>:<a|b>`) y la serie elegida en su desplegable. */
export function parseDropChange(fields: Record<string, string>) {
  const [id = "", slot = ""] = (fields.move ?? "").split(":");
  const parsed = z
    .object({ seriesId: seriesIdSchema, slot: z.enum(["a", "b"]), sourceId: seriesIdSchema })
    .safeParse({ seriesId: id, slot, sourceId: fields[`drop:${id}:${slot}`] });
  if (!parsed.success) return null;
  const { sourceId, ...target } = parsed.data;
  return { target, sourceId };
}

export const teamField = (seriesId: string, slot: "a" | "b") => `team:${seriesId}:${slot}`;

/** El botón "Corregir" de una fila: la serie y los dos equipos elegidos ("" = por decidir). */
export function parseTeamsFix(fields: Record<string, string>) {
  const id = fields.fixTeams ?? "";
  const team = z.union([z.literal("").transform(() => null), z.uuid()]);
  const parsed = z.object({ seriesId: seriesIdSchema, a: team, b: team }).safeParse({
    seriesId: id,
    a: fields[teamField(id, "a")] ?? "",
    b: fields[teamField(id, "b")] ?? "",
  });
  return parsed.success ? parsed.data : null;
}

const SERIES_KEY = /^bestOf:(.+)$/;

/**
 * Lee del formulario del cuadro las series que trae, en su orden. Con `only`, solo esa (el botón
 * "Guardar" de una fila). Null si alguna serie no es válida.
 */
export function parseSeriesBatch(fields: Record<string, string>) {
  const ids = Object.keys(fields)
    .map((key) => SERIES_KEY.exec(key)?.[1])
    .filter((id): id is string => id !== undefined)
    .filter((id) => !fields.only || id === fields.only);
  if (ids.length === 0) return null;

  const edits = [];
  for (const id of ids) {
    const seriesId = seriesIdSchema.safeParse(id);
    const schedule = scheduleSchema.safeParse({
      startsAt: fields[seriesField("startsAt", id)] ?? "",
      bestOf: fields[seriesField("bestOf", id)],
    });
    const score = resultSchema.safeParse({
      scoreA: fields[seriesField("scoreA", id)],
      scoreB: fields[seriesField("scoreB", id)],
    });
    if (!seriesId.success || !schedule.success || !score.success) return null;
    edits.push({ seriesId: seriesId.data, schedule: schedule.data, score: score.data });
  }
  return edits;
}

/** Desplegable de grupo de cada equipo: `group:<teamId>` = "A", "B"… o "" si no juega grupos. */
export const groupField = (teamId: string) => `group:${teamId}`;

const GROUP_KEY = /^group:(.+)$/;
const LETTER = /^[A-H]$/;

/**
 * Reparto de equipos por letra, en orden A, B, C… Null si un id no es válido o las letras usadas
 * no empiezan en A sin saltos.
 */
export function parseGroupAssignment(fields: Record<string, string>): string[][] | null {
  const byLetter = new Map<string, string[]>();
  for (const [key, value] of Object.entries(fields)) {
    const teamId = GROUP_KEY.exec(key)?.[1];
    if (teamId === undefined || value === "") continue;
    if (!z.uuid().safeParse(teamId).success || !LETTER.test(value)) return null;
    byLetter.set(value, [...(byLetter.get(value) ?? []), teamId]);
  }
  const letters = [...byLetter.keys()].sort();
  if (letters.some((letter, index) => letter !== String.fromCharCode(65 + index))) return null;
  return letters.map((letter) => byLetter.get(letter)!);
}

export const groupCountSchema = z.object({ groupCount: z.coerce.number().int().min(2).max(8) });

const countField = z.coerce.number().int().min(0).max(32);

export const groupScheduleSchema = z.object({
  startsAt: scheduleSchema.shape.startsAt,
  direct: countField,
  playoffs: countField,
});

/** Puesto de cada equipo en la clasificación: `place:<n>` = teamId, desde 1. */
export const placeField = (position: number) => `place:${position}`;

const PLACE_KEY = /^place:(\d+)$/;

/** Los equipos de los campos `place:<n>`, en orden de puesto. Null si falta o sobra algo. */
export function parsePlaces(fields: Record<string, string>): string[] | null {
  const places = Object.entries(fields)
    .map(([key, value]) => ({ position: Number(PLACE_KEY.exec(key)?.[1] ?? Number.NaN), value }))
    .filter(({ position }) => !Number.isNaN(position))
    .sort((a, b) => a.position - b.position);
  if (places.length === 0 || places.some(({ value }) => !z.uuid().safeParse(value).success)) {
    return null;
  }
  return places.map(({ value }) => value);
}

export function parseStandings(fields: Record<string, string>) {
  const groupId = z.uuid().safeParse(fields.groupId);
  const standings = parsePlaces(fields);
  if (!groupId.success || !standings) return null;
  return { groupId: groupId.data, standings };
}

const swissCount = z.coerce.number().int().min(1).max(5);

export const swissRulesSchema = z.object({ wins: swissCount, losses: swissCount });

const SEED_LINE = /^(\d{1,2})\s*=\s*([A-H])(\d{1,2})$/;

/** "1=A1, 2=B1…" (comas o saltos de línea). Null si alguna línea no tiene esa forma. */
export function parseSeedMap(raw: string | undefined): SeedMap | null {
  const lines = (raw ?? "")
    .split(/[\n,]/)
    .map((line) => line.trim().toUpperCase())
    .filter(Boolean);
  if (lines.length === 0) return null;
  const map: SeedMap = {};
  for (const line of lines) {
    const match = SEED_LINE.exec(line);
    if (!match || map[Number(match[1])]) return null;
    map[Number(match[1])] = `${match[2]}${match[3]}`;
  }
  const seeds = Object.keys(map)
    .map(Number)
    .sort((a, b) => a - b);
  return seeds.every((seed, index) => seed === index + 1) ? map : null;
}

/** El mapa como texto editable, una plaza por línea. */
export const formatSeedMap = (map: SeedMap) =>
  Object.entries(map)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([seed, slot]) => `${seed}=${slot}`)
    .join("\n");
