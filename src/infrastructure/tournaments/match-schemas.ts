import { z } from "zod";
import { CALL_MESSAGE_MAX, CALL_REASONS } from "@/domain/tournaments/admin-call";
import type { GameScore } from "@/domain/tournaments/match-report";
import { slugSchema } from "@/infrastructure/pickem/pickem-admin-schemas";

/** El número de partido que va en la URL, desde 1. */
export const matchNumberSchema = z
  .string()
  .regex(/^[1-9]\d{0,3}$/)
  .transform(Number);

export const matchTargetSchema = z.object({ slug: slugSchema, number: matchNumberSchema });

export const adminCallSchema = z.object({
  reason: z.enum(CALL_REASONS),
  // El navegador cuenta cada salto de línea como uno y lo envía como dos
  message: z
    .string()
    .default("")
    .transform((value) => value.trim().replace(/\s+/g, " "))
    .pipe(z.string().max(CALL_MESSAGE_MAX)),
});

const MAX_GAMES = 7;
const goals = z
  .string()
  .trim()
  .regex(/^\d{1,2}$/)
  .transform(Number);

/** Los campos `a1`, `b1`, `a2`… hasta la primera partida vacía. Null si hay algún hueco. */
export function parseGames(fields: Record<string, string>): GameScore[] | null {
  const rows = Array.from({ length: MAX_GAMES }, (_, index) => ({
    a: fields[`a${index + 1}`]?.trim() ?? "",
    b: fields[`b${index + 1}`]?.trim() ?? "",
  }));
  const played = rows.slice(0, rows.findLastIndex(({ a, b }) => a !== "" || b !== "") + 1);
  const parsed = z
    .array(z.object({ a: goals, b: goals }))
    .min(1)
    .safeParse(played);
  return parsed.success ? parsed.data : null;
}
