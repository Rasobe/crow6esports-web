import { Controller, useFormContext } from "react-hook-form";
import type { Locale, Translate } from "@/ui/i18n";
import { getFieldError } from "@/ui/features/tryouts/lib/field-error";
import { formatPlainDate, toOptions } from "@/ui/features/tryouts/lib/options";
import { RESIDENCES, type ContactValues } from "@/ui/features/tryouts/schemas/fields";
import { ChoiceField } from "@/ui/shared/components/choice-field";
import { DateField } from "@/ui/shared/components/date-field";
import { TextField } from "@/ui/shared/components/text-field";
import type { Answer } from "./ApplicationWizard";

// Rango de años del selector de fecha de nacimiento, contado desde el año actual
const YOUNGEST_AGE = 10;
const OLDEST_AGE = 70;

/** El último paso de todos los formularios: cómo escribirle, su edad y dónde vive. */
export function ContactStep({ t, locale }: { t: Translate; locale: Locale }) {
  const {
    control,
    register,
    watch,
    formState: { errors },
  } = useFormContext<ContactValues>();
  const error = (field: keyof ContactValues) => getFieldError(errors, field, t);
  const currentYear = new Date().getFullYear();

  return (
    <>
      <TextField
        label={t("discord.label")}
        placeholder={t("discord.placeholder")}
        hint={t("discord.hint")}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        error={error("discord")}
        required
        {...register("discord")}
      />
      <Controller
        control={control}
        name="birthDate"
        render={({ field }) => (
          <DateField
            ref={field.ref}
            label={t("birth_date.label")}
            value={field.value ?? ""}
            onChange={field.onChange}
            locale={locale}
            minYear={currentYear - OLDEST_AGE}
            maxYear={currentYear - YOUNGEST_AGE}
            partLabels={{
              day: t("birth_date.day"),
              month: t("birth_date.month"),
              year: t("birth_date.year"),
            }}
            error={error("birthDate")}
            required
          />
        )}
      />
      <ChoiceField
        label={t("residence.label")}
        options={toOptions(RESIDENCES, "residence", t)}
        error={error("residence")}
        required
        {...register("residence")}
      />
      {watch("residence") === "other" && (
        <TextField
          label={t("country.label")}
          autoComplete="country-name"
          error={error("country")}
          required
          {...register("country")}
        />
      )}
    </>
  );
}

export function contactAnswers(
  { discord, birthDate, residence, country }: Partial<ContactValues>,
  t: Translate,
  locale: Locale,
): Answer[] {
  return [
    { label: t("discord.label"), value: discord },
    { label: t("birth_date.label"), value: birthDate && formatPlainDate(birthDate, locale) },
    {
      label: t("residence.label"),
      value: residence === "other" ? country : residence && t(`residence.options.${residence}`),
    },
  ];
}
