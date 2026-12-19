import { z } from "zod";
import {
  AVAILABILITY_MAX,
  CREATOR_PLATFORMS,
  GAME_ROSTERS,
  JOIN_STAFF_ROLES,
  LINKS_MAX,
} from "@/domain/tryouts/join-request";
import {
  DISCORD_USERNAME_PATTERN,
  LONG_TEXT_MAX,
  LONG_TEXT_MIN,
  SHORT_TEXT_MAX,
  SUBMISSION_LOCALES,
  isPlausibleBirthDate,
} from "@/domain/tryouts/tryout-application";
import { attributionFields } from "./tryout-application.schema";

const shortText = z.string().trim().min(1).max(SHORT_TEXT_MAX);
const longText = z.string().trim().min(LONG_TEXT_MIN).max(LONG_TEXT_MAX);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

const base = {
  discord: z.string().trim().regex(DISCORD_USERNAME_PATTERN),
  birthDate: z.iso.date().refine((value) => isPlausibleBirthDate(value)),
  country: shortText,
  experience: longText,
  motivation: longText,
  availability: optionalText(AVAILABILITY_MAX),
  locale: z.enum(SUBMISSION_LOCALES),
  ...attributionFields,
};

/** Lo que llega a POST /api/join: los datos comunes y los propios de cada vía. */
export const joinSubmissionSchema = z.discriminatedUnion("path", [
  z.object({
    ...base,
    path: z.literal("staff"),
    staffRole: z.enum(JOIN_STAFF_ROLES),
    links: optionalText(LINKS_MAX),
  }),
  z.object({
    ...base,
    path: z.literal("creator"),
    platforms: z.array(z.enum(CREATOR_PLATFORMS)).min(1).max(CREATOR_PLATFORMS.length),
    links: z.string().trim().min(1).max(LINKS_MAX),
  }),
  z.object({
    ...base,
    path: z.literal("game"),
    game: shortText,
    gameRoster: z.enum(GAME_ROSTERS),
    links: optionalText(LINKS_MAX),
  }),
]);
