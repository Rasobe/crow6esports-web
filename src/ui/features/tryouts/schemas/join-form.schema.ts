import { z } from "zod/mini";
import {
  AVAILABILITY_MAX,
  CREATOR_PLATFORMS,
  GAME_ROSTERS,
  JOIN_PATHS,
  JOIN_STAFF_ROLES,
  LINKS_MAX,
  type GameRoster,
  type JoinApplication,
  type JoinPath,
  type JoinStaffRole,
} from "@/domain/tryouts/join-request";
import {
  DISCORD_USERNAME_PATTERN,
  LONG_TEXT_MAX,
  LONG_TEXT_MIN,
  SHORT_TEXT_MAX,
  isPlausibleBirthDate,
} from "@/domain/tryouts/tryout-application";

const TOO_LONG = "validation.too_long";

const text = (minimum: number, maximum: number, message: string) =>
  z.string().check(z.trim(), z.minLength(minimum, message), z.maxLength(maximum, TOO_LONG));
const optionalText = (maximum: number) =>
  z.optional(z.string().check(z.trim(), z.maxLength(maximum, TOO_LONG)));
const enumValue = <T extends readonly [string, ...string[]]>(values: T, message: string) =>
  z.enum(values, { error: () => ({ message }) });
const longText = () => text(LONG_TEXT_MIN, LONG_TEXT_MAX, "validation.long_text_required");

// Un solo formulario para las tres vías: los campos propios de cada una son opcionales aquí
// y las comprobaciones de abajo los exigen según la vía. `when` las hace correr aunque otro
// campo ya falle, para enseñar todos los errores a la vez.
export const joinFormSchema = z
  .object({
    path: z.enum(JOIN_PATHS),
    discord: text(1, SHORT_TEXT_MAX, "validation.discord_required").check(
      z.regex(DISCORD_USERNAME_PATTERN, "validation.discord_invalid"),
    ),
    birthDate: text(1, SHORT_TEXT_MAX, "validation.birth_date_required").check(
      z.refine((value) => isPlausibleBirthDate(value), "validation.birth_date_invalid"),
    ),
    country: text(1, SHORT_TEXT_MAX, "validation.country_required"),
    staffRole: z.optional(enumValue(JOIN_STAFF_ROLES, "validation.staff_role_required")),
    platforms: z.optional(z.array(z.enum(CREATOR_PLATFORMS))),
    game: optionalText(SHORT_TEXT_MAX),
    gameRoster: z.optional(enumValue(GAME_ROSTERS, "validation.game_roster_required")),
    links: optionalText(LINKS_MAX),
    availability: optionalText(AVAILABILITY_MAX),
    experience: longText(),
    motivation: longText(),
  })
  .check(
    requiredFor("staff", "staffRole", "validation.staff_role_required", isChosen),
    requiredFor("creator", "platforms", "validation.platforms_required", (value) =>
      Array.isArray(value) ? value.length > 0 : false,
    ),
    requiredFor("creator", "links", "validation.links_required", isFilled),
    requiredFor("game", "game", "validation.game_required", isFilled),
    requiredFor("game", "gameRoster", "validation.game_roster_required", isChosen),
  );

export type JoinFormValues = z.infer<typeof joinFormSchema>;

// Escritos a mano: derivarlos del esquema sería circular, porque el esquema los usa.
type PathField = "staffRole" | "platforms" | "links" | "game" | "gameRoster";
type PathFields = { path?: unknown } & Partial<Record<PathField, unknown>>;

function isChosen(value: unknown): boolean {
  return value !== undefined && value !== null && value !== "";
}

function isFilled(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function requiredFor(
  path: JoinPath,
  field: PathField,
  message: string,
  isValid: (value: unknown) => boolean,
) {
  return z.refine<PathFields>(
    (values: PathFields) => values.path !== path || isValid(values[field]),
    { when: () => true, path: [field], message },
  );
}

export const defaultJoinFormValues = (path: JoinPath): Partial<JoinFormValues> => ({
  path,
  discord: "",
  birthDate: "",
  country: "",
  platforms: [],
  game: "",
  links: "",
  availability: "",
  experience: "",
  motivation: "",
});

/** Lo que se manda a la API: solo los campos de la vía elegida. */
export function toJoinApplication(values: JoinFormValues): JoinApplication {
  const base = {
    discord: values.discord,
    birthDate: values.birthDate,
    country: values.country,
    experience: values.experience,
    motivation: values.motivation,
    availability: values.availability || undefined,
  };
  const links = values.links || undefined;
  // El esquema ya exige el rol y el tipo de equipo en su vía

  switch (values.path) {
    case "staff":
      return { ...base, path: "staff", staffRole: values.staffRole as JoinStaffRole, links };
    case "creator":
      return { ...base, path: "creator", platforms: values.platforms ?? [], links: links ?? "" };
    case "game":
      return {
        ...base,
        path: "game",
        game: values.game ?? "",
        gameRoster: values.gameRoster as GameRoster,
        links,
      };
  }
}
