import { z } from "zod";
import {
  EVENT_FORMATS,
  EVENT_STATUSES,
  PLAYERS_MAX,
  PLAYERS_MIN,
} from "@/domain/pickem/pickem-event";
import { madridLocalToIso } from "./madrid-time";

export const slugSchema = z
  .string()
  .trim()
  .max(80)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

export const seriesIdSchema = z.uuid();

export const createEventSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    slug: slugSchema,
    startsOn: z.iso.date(),
    endsOn: z.iso.date(),
    format: z.enum(EVENT_FORMATS),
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

export const seriesFormSchema = z.object({ event: slugSchema });
