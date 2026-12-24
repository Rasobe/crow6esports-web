import { z } from "zod";
import { BRACKET_FORMATS } from "@/domain/brackets/series";
import { isPublicId } from "@/domain/players/public-player";
import { isRlRank, PLAYLISTS } from "@/domain/players/rl-profile";
import { REASON_LENGTH } from "@/domain/tournaments/decision";
import { RULES_MAX, RULE_TITLE_MAX, serializeRules } from "@/domain/tournaments/rules";
import {
  APPROVAL_MODES,
  COURTESY_MINUTES,
  TOURNAMENT_FORMATS,
  TOURNAMENT_STATUSES,
} from "@/domain/tournaments/tournament";
import { madridLocalToIso } from "@/infrastructure/pickem/madrid-time";

const bestOf = z.coerce.number().pipe(z.union([z.literal(3), z.literal(5), z.literal(7)]));
const checkbox = z
  .string()
  .optional()
  .transform((value) => value === "on");

/** Hora peninsular del `datetime-local` del panel. */
const localDateTime = z
  .string()
  .trim()
  .transform((value, context) => {
    const iso = madridLocalToIso(value);
    if (iso) return iso;
    context.addIssue({ code: "custom", message: "invalid date" });
    return z.NEVER;
  });

const RULE_FIELD = /^rule_(title|text)_(\d{1,3})$/;
/** Lo envía el editor de normas: sin bloques, las normas quedan vacías. */
const RULES_EDITOR_FIELD = "rulesEditor";

/**
 * El editor manda cada bloque en `rule_title_N` y `rule_text_N`; se juntan en `rules` en el orden
 * de N. Sin el editor (o sin JavaScript en otro formulario), se deja `rules` como venga.
 */
export function withRuleSections(fields: Record<string, string>): Record<string, string> {
  if (fields[RULES_EDITOR_FIELD] !== "1") return fields;
  const sections = new Map<number, { title: string; text: string }>();
  for (const [name, value] of Object.entries(fields)) {
    const match = RULE_FIELD.exec(name);
    if (!match) continue;
    const index = Number(match[2]);
    const section = sections.get(index) ?? { title: "", text: "" };
    if (match[1] === "title") section.title = value.slice(0, RULE_TITLE_MAX);
    else section.text = value;
    sections.set(index, section);
  }
  const ordered = [...sections.entries()].toSorted(([a], [b]) => a - b).map(([, s]) => s);
  return { ...fields, rules: serializeRules(ordered) };
}

export const rulesTemplateSchema = z.object({
  id: z.uuid().optional(),
  name: z
    .string()
    .transform((value) => value.trim().replace(/\s+/g, " "))
    .pipe(z.string().min(1).max(80)),
  rules: z.string().trim().max(RULES_MAX).default(""),
  isDefault: checkbox,
});

export const testEntriesSchema = z.object({ count: z.coerce.number().int().min(1).max(256) });

const settingsFields = {
  name: z
    .string()
    .transform((value) => value.trim().replace(/\s+/g, " "))
    .pipe(z.string().min(3).max(80)),
  capacity: z.coerce.number().int(),
  approval: z.enum(APPROVAL_MODES),
  startsAt: localDateTime,
  /** Vacío: sin fecha límite; al crear, el margen por defecto. */
  registrationClosesAt: z
    .literal("")
    .transform(() => null)
    .or(localDateTime)
    .default(null),
  /** Vacío: se juega en un solo día. */
  secondDayStartsAt: z
    .literal("")
    .transform(() => null)
    .or(localDateTime)
    .default(null),
  courtesyMinutes: z.coerce
    .number()
    .int()
    .min(COURTESY_MINUTES.min)
    .max(COURTESY_MINUTES.max)
    .default(COURTESY_MINUTES.default),
  rules: z.string().trim().max(RULES_MAX).default(""),
  streamUrl: z
    .string()
    .trim()
    .max(500)
    .default("")
    .refine((value) => value === "" || /^https:\/\/\S+$/.test(value))
    .transform((value) => value || null),
  /** Vacío: sin límite de rango. */
  maxRank: z
    .string()
    .default("")
    .refine((value) => value === "" || isRlRank(value))
    .transform((value) => value || null),
};

export const tournamentSettingsSchema = z.object(settingsFields);

export const createTournamentSchema = z
  .object({
    ...settingsFields,
    mode: z.enum(PLAYLISTS),
    format: z.enum(TOURNAMENT_FORMATS),
    isPrivate: checkbox,
    grandFinalReset: checkbox,
    bestOf,
    bestOfFinal: bestOf,
    swissGroups: z.enum(["1", "2"]).default("1"),
    swissWins: z.coerce.number().int().min(1).max(5).default(3),
    swissLosses: z.coerce.number().int().min(1).max(5).default(3),
    playoffFormat: z.enum(BRACKET_FORMATS).default("single_elim"),
  })
  .transform(
    ({
      bestOf: common,
      bestOfFinal,
      swissGroups,
      swissWins,
      swissLosses,
      playoffFormat,
      ...rest
    }) => ({
      ...rest,
      bestOf: { upper: common, lower: common, swiss: common, final: bestOfFinal },
      swiss:
        rest.format === "swiss"
          ? {
              groups: swissGroups === "2" ? (2 as const) : (1 as const),
              wins: swissWins,
              losses: swissLosses,
              playoffFormat,
            }
          : null,
    }),
  );

export const statusChangeSchema = z.object({ status: z.enum(TOURNAMENT_STATUSES) });
export const entryIdSchema = z.object({ entryId: z.uuid() });

export const reasonSchema = z.string().trim().min(REASON_LENGTH.min).max(REASON_LENGTH.max);

/** Sin `playerOut`, entra en un hueco libre. */
export const rosterChangeSchema = z.object({
  entryId: z.uuid(),
  playerOut: z
    .string()
    .refine((value) => value === "" || isPublicId(value))
    .transform((value) => value || null),
  playerIn: z.string().refine(isPublicId),
  reason: reasonSchema,
});

const score = z
  .string()
  .regex(/^[0-4]$/)
  .transform(Number);
export const matchIdSchema = z.object({ matchId: z.uuid() });
export const callIdSchema = z.object({ callId: z.uuid() });
export const chatMessageIdSchema = z.object({ messageId: z.coerce.number().int().positive() });
export const chatUserIdSchema = z.object({ userId: z.uuid() });
export const reportTargetSchema = z.object({
  matchId: z.uuid(),
  slot: z.enum(["a", "b"]),
  reportedAt: z.string().min(1).max(40),
});
export const matchTimeSchema = z.object({ matchId: z.uuid(), startsAt: localDateTime });
export const matchResultSchema = z.object({ matchId: z.uuid(), scoreA: score, scoreB: score });

const SEED_PREFIX = "seed:";
export const seedField = (entryId: string) => `${SEED_PREFIX}${entryId}`;

/** Los campos `seed:<id>` del formulario; los vacíos o no numéricos se ignoran. */
export function parseSeedPositions(fields: Record<string, string>): Map<string, number> {
  const positions = new Map<string, number>();
  for (const [name, value] of Object.entries(fields)) {
    if (!name.startsWith(SEED_PREFIX) || value.trim() === "") continue;
    const position = Number(value);
    if (Number.isFinite(position)) positions.set(name.slice(SEED_PREFIX.length), position);
  }
  return positions;
}
