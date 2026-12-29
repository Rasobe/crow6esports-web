import { z } from "zod/mini";
import { TRACKER_PLATFORMS, parseMmr, trackerUrlFor } from "@/domain/players/rl-profile";
import {
  PLAYSTYLES,
  SHORT_TEXT_MAX,
  TEAM_STATUSES,
  WEEKDAYS,
  type TryoutApplication,
} from "@/domain/tryouts/tryout-application";
import {
  CONTACT_DEFAULTS,
  CONTACT_FIELDS,
  contactShape,
  countryRule,
  enumValue,
  isFilled,
  longText,
  optionalText,
  required,
  rule,
  toContact,
} from "./fields";

/** Las franjas que se eligen de un toque; `custom` pide las horas. */
export const TIME_SLOTS = ["afternoon", "evening", "both", "custom"] as const;
export type TimeSlot = (typeof TIME_SLOTS)[number];

const SLOT_HOURS: Record<Exclude<TimeSlot, "custom">, { from: string; to: string }> = {
  afternoon: { from: "16:00", to: "19:00" },
  evening: { from: "19:00", to: "22:00" },
  both: { from: "16:00", to: "22:00" },
};

const mmr = () =>
  required("validation.mmr_required").check(
    z.refine((value) => parseMmr(value) !== null, "validation.mmr_required"),
  );

interface PlayerRules {
  platform?: string;
  nick?: string;
  rank?: string;
  peak?: string;
  timeSlot?: string;
  scheduleFrom?: string;
  scheduleTo?: string;
}

const hasProfile = ({ platform, nick }: PlayerRules) =>
  !platform || !isFilled(nick) || trackerUrlFor(platform, nick ?? "") !== null;

const isPeakPlausible = ({ rank = "", peak = "" }: PlayerRules) => {
  const [current, best] = [parseMmr(rank), parseMmr(peak)];
  return current === null || best === null || best >= current;
};

export const playerFormSchema = z
  .object({
    platform: enumValue(TRACKER_PLATFORMS, "validation.platform_required"),
    nick: required("validation.nick_required"),
    rank: mmr(),
    peak: mmr(),
    availableDays: z
      .array(z.enum(WEEKDAYS))
      .check(z.minLength(1, "validation.available_days_required")),
    timeSlot: enumValue(TIME_SLOTS, "validation.time_slot_required"),
    scheduleFrom: z.optional(z.string()),
    scheduleTo: z.optional(z.string()),
    teamStatus: enumValue(TEAM_STATUSES, "validation.team_status_required"),
    previousTeams: optionalText(),
    highlights: z.optional(
      z.union([
        z.literal(""),
        z
          .url({ protocol: /^https?$/, error: "validation.highlights_invalid" })
          .check(z.maxLength(SHORT_TEXT_MAX, "validation.too_long")),
      ]),
    ),
    playstyle: enumValue(PLAYSTYLES, "validation.playstyle_required"),
    reactionToMistakes: longText(),
    lookingFor: longText(),
    ...contactShape,
  })
  .check(
    rule<PlayerRules>(
      "nick",
      "validation.steam_invalid",
      (values) => values.platform !== "steam" || hasProfile(values),
    ),
    rule<PlayerRules>(
      "nick",
      "validation.nick_invalid",
      (values) => values.platform === "steam" || hasProfile(values),
    ),
    rule<PlayerRules>("peak", "validation.peak_low", isPeakPlausible),
    rule<PlayerRules>(
      "scheduleFrom",
      "validation.schedule_from_required",
      ({ timeSlot, scheduleFrom }) => timeSlot !== "custom" || isFilled(scheduleFrom),
    ),
    rule<PlayerRules>(
      "scheduleTo",
      "validation.schedule_to_required",
      ({ timeSlot, scheduleTo }) => timeSlot !== "custom" || isFilled(scheduleTo),
    ),
    rule<PlayerRules>(
      "scheduleTo",
      "validation.schedule_same_time",
      ({ timeSlot, scheduleFrom, scheduleTo }) =>
        timeSlot !== "custom" || !scheduleTo || scheduleFrom !== scheduleTo,
    ),
    countryRule,
  );

export type PlayerFormValues = z.infer<typeof playerFormSchema>;

// Las preguntas de opción no llevan valor por defecto: el candidato tiene que elegir.
export const PLAYER_DEFAULTS: Partial<PlayerFormValues> = {
  nick: "",
  rank: "",
  peak: "",
  availableDays: [],
  scheduleFrom: "",
  scheduleTo: "",
  previousTeams: "",
  highlights: "",
  reactionToMistakes: "",
  lookingFor: "",
  ...CONTACT_DEFAULTS,
};

export const PLAYER_STEPS = {
  level: ["platform", "nick", "rank", "peak"],
  schedule: ["availableDays", "timeSlot", "scheduleFrom", "scheduleTo"],
  team: ["teamStatus", "previousTeams", "highlights"],
  play: ["playstyle", "reactionToMistakes", "lookingFor"],
  contact: CONTACT_FIELDS,
} as const satisfies Record<string, readonly (keyof PlayerFormValues)[]>;

/** Las horas elegidas; con `custom`, las que haya puesto la persona. */
export function scheduleHours({
  timeSlot,
  scheduleFrom = "",
  scheduleTo = "",
}: Partial<Pick<PlayerFormValues, "timeSlot" | "scheduleFrom" | "scheduleTo">>) {
  if (!timeSlot) return undefined;
  return timeSlot === "custom" ? { from: scheduleFrom, to: scheduleTo } : SLOT_HOURS[timeSlot];
}

/** Lo que se manda a la API: sin las respuestas que quedaron ocultas por otra. */
export function toTryoutApplication(values: PlayerFormValues, timeZone: string): TryoutApplication {
  const hours = scheduleHours(values);
  return {
    ...toContact(values),
    availableDays: values.availableDays,
    scheduleType: "fixed",
    scheduleFrom: hours?.from,
    scheduleTo: hours?.to,
    timeZone,
    // El esquema ya ha comprobado que sale un perfil válido
    rltracker: trackerUrlFor(values.platform, values.nick) ?? "",
    rank: values.rank,
    peak: values.peak,
    playstyle: values.playstyle,
    highlights: values.highlights || undefined,
    teamStatus: values.teamStatus,
    previousTeams: values.teamStatus === "never" ? undefined : values.previousTeams || undefined,
    reactionToMistakes: values.reactionToMistakes,
    lookingFor: values.lookingFor,
  };
}
