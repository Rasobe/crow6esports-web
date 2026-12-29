import { z } from "zod/mini";
import {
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
  CONTACT_DEFAULTS,
  CONTACT_FIELDS,
  contactShape,
  countryRule,
  enumValue,
  isFilled,
  longText,
  optionalText,
  rule,
  toContact,
} from "./fields";

/** Cuántas horas a la semana puede dedicar alguien del staff. */
export const WEEKLY_HOURS = ["1-3", "3-5", "5-10", "10+"] as const;

type PathField = "staffRole" | "hours" | "platforms" | "links" | "game" | "gameRoster";
type PathFields = { path?: unknown } & Partial<Record<PathField, unknown>>;

const requiredFor = (path: JoinPath, field: PathField, message: string) =>
  rule<PathFields>(field, message, (values) => values.path !== path || isFilled(values[field]));

// Un solo formulario para las tres vías: los campos propios de cada una son opcionales aquí
// y las comprobaciones de abajo los exigen según la vía.
export const joinFormSchema = z
  .object({
    path: z.enum(JOIN_PATHS),
    staffRole: z.optional(enumValue(JOIN_STAFF_ROLES, "validation.staff_role_required")),
    hours: z.optional(enumValue(WEEKLY_HOURS, "validation.hours_required")),
    platforms: z.optional(z.array(z.enum(CREATOR_PLATFORMS))),
    game: optionalText(),
    gameRoster: z.optional(enumValue(GAME_ROSTERS, "validation.game_roster_required")),
    links: optionalText(LINKS_MAX),
    experience: longText(),
    motivation: longText(),
    ...contactShape,
  })
  .check(
    requiredFor("staff", "staffRole", "validation.staff_role_required"),
    requiredFor("staff", "hours", "validation.hours_required"),
    requiredFor("creator", "platforms", "validation.platforms_required"),
    requiredFor("creator", "links", "validation.links_required"),
    requiredFor("game", "game", "validation.game_required"),
    requiredFor("game", "gameRoster", "validation.game_roster_required"),
    countryRule,
  );

export type JoinFormValues = z.infer<typeof joinFormSchema>;

export const defaultJoinFormValues = (path: JoinPath): Partial<JoinFormValues> => ({
  path,
  platforms: [],
  game: "",
  links: "",
  experience: "",
  motivation: "",
  ...CONTACT_DEFAULTS,
});

type JoinSteps = Record<string, readonly (keyof JoinFormValues)[]>;

export const JOIN_STEPS = {
  staff: {
    role: ["staffRole"],
    about: ["hours", "experience", "motivation", "links"],
    contact: CONTACT_FIELDS,
  },
  creator: {
    channels: ["platforms", "links"],
    about: ["experience", "motivation"],
    contact: CONTACT_FIELDS,
  },
  game: {
    game: ["game", "gameRoster"],
    about: ["experience", "motivation", "links"],
    contact: CONTACT_FIELDS,
  },
} as const satisfies Record<JoinPath, JoinSteps>;

/** Lo que se manda a la API: solo los campos de la vía elegida. */
export function toJoinApplication(values: JoinFormValues): JoinApplication {
  const base = {
    ...toContact(values),
    experience: values.experience,
    motivation: values.motivation,
  };
  const links = values.links || undefined;

  // El esquema ya exige los datos propios de cada vía
  switch (values.path) {
    case "staff":
      return {
        ...base,
        path: "staff",
        staffRole: values.staffRole as JoinStaffRole,
        availability: `${values.hours} h/semana`,
        links,
      };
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
