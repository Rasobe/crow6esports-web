import { z } from "zod/mini";
import {
  DISCORD_USERNAME_PATTERN,
  LONG_TEXT_MAX,
  LONG_TEXT_MIN,
  SHORT_TEXT_MAX,
  isPlausibleBirthDate,
} from "@/domain/tryouts/tryout-application";

// zod/mini: misma validación con un tercio del peso en el cliente. Las comprobaciones se
// encadenan con `.check()` y se ejecutan en orden, así que el primer error es el que se muestra.
const TOO_LONG = "validation.too_long";

export const text = (minimum: number, maximum: number, message: string) =>
  z.string().check(z.trim(), z.minLength(minimum, message), z.maxLength(maximum, TOO_LONG));
export const required = (message: string) => text(1, SHORT_TEXT_MAX, message);
export const longText = () => text(LONG_TEXT_MIN, LONG_TEXT_MAX, "validation.long_text_required");
export const optionalText = (maximum = SHORT_TEXT_MAX) =>
  z.optional(z.string().check(z.trim(), z.maxLength(maximum, TOO_LONG)));
export const enumValue = <T extends readonly [string, ...string[]]>(values: T, message: string) =>
  z.enum(values, { error: () => ({ message }) });

export const isFilled = (value: unknown): boolean =>
  Array.isArray(value) ? value.length > 0 : typeof value === "string" && value.trim() !== "";

/**
 * Una comprobación que depende de otro campo. Zod salta estas comprobaciones si otro campo ya
 * falla (los de los pasos siguientes están vacíos): `when` hace que corran siempre.
 */
export const rule = <T extends object>(
  field: keyof T & string,
  message: string,
  isValid: (values: T) => boolean,
) => z.refine<T>(isValid, { when: () => true, path: [field], message });

export const RESIDENCES = ["spain", "other"] as const;
/** Se guarda así en los dos idiomas, para que el panel no lo tenga escrito de dos formas. */
const SPAIN = "España";

/** El paso de contacto, igual en todos los formularios. */
export const contactShape = {
  discord: required("validation.discord_required").check(
    z.regex(DISCORD_USERNAME_PATTERN, "validation.discord_invalid"),
  ),
  birthDate: required("validation.birth_date_required").check(
    z.refine((value) => isPlausibleBirthDate(value), "validation.birth_date_invalid"),
  ),
  residence: enumValue(RESIDENCES, "validation.residence_required"),
  country: optionalText(),
};

export interface ContactValues {
  discord: string;
  birthDate: string;
  residence: (typeof RESIDENCES)[number];
  country?: string;
}

export const CONTACT_FIELDS = ["discord", "birthDate", "residence", "country"] as const;

export const CONTACT_DEFAULTS = { discord: "", birthDate: "", country: "" };

export const countryRule = rule<{ residence?: unknown; country?: unknown }>(
  "country",
  "validation.country_required",
  ({ residence, country }) => residence !== "other" || isFilled(country),
);

export const toContact = ({ discord, birthDate, residence, country }: ContactValues) => ({
  discord,
  birthDate,
  country: residence === "spain" ? SPAIN : (country ?? ""),
});
