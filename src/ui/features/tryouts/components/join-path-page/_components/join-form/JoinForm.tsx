import "./join-form.scss";
import { useEffect, useRef } from "react";
import { Controller } from "react-hook-form";
import { ROUTES } from "@config/routes";
import {
  AVAILABILITY_MAX,
  CREATOR_PLATFORMS,
  GAME_ROSTERS,
  JOIN_STAFF_ROLES,
  LINKS_MAX,
  type JoinPath,
} from "@/domain/tryouts/join-request";
import { LONG_TEXT_MAX, SHORT_TEXT_MAX } from "@/domain/tryouts/tryout-application";
import {
  createMessageTranslator,
  localizePath,
  type Locale,
  type Messages,
  type Translate,
} from "@/ui/i18n";
import { HONEYPOT_FIELD } from "@/ui/features/tryouts/api/submit-tryout-application";
import { getFieldError } from "@/ui/features/tryouts/lib/field-error";
import { toOptions } from "@/ui/features/tryouts/lib/options";
import type { JoinFormValues } from "@/ui/features/tryouts/schemas/join-form.schema";
import { FormButton } from "@/ui/shared/components/button/FormButton";
import { ChipGroupField } from "@/ui/shared/components/chip-group-field";
import { ChoiceField } from "@/ui/shared/components/choice-field";
import { DateField } from "@/ui/shared/components/date-field";
import { TextField } from "@/ui/shared/components/text-field";
import { TextareaField } from "@/ui/shared/components/textarea-field";
import { useJoinForm } from "./use-join-form";

interface JoinFormProps {
  path: JoinPath;
  locale: Locale;
  messages: Messages;
}

const YOUNGEST_AGE = 10;
const OLDEST_AGE = 70;

export function JoinForm({ path, locale, messages }: JoinFormProps) {
  const t = createMessageTranslator(messages);
  const { form, status, failure, honeypotRef, onSubmit } = useJoinForm(path, locale);
  const {
    control,
    register,
    formState: { errors },
  } = form;
  const error = (field: keyof JoinFormValues) => getFieldError(errors, field, t);
  const optional = (label: string) => `${label} (${t("optional")})`;
  const currentYear = new Date().getFullYear();
  const isSubmitting = status === "submitting";

  if (status === "success") return <JoinSuccess t={t} locale={locale} />;

  return (
    <form onSubmit={onSubmit} noValidate className="join-form">
      <input
        ref={honeypotRef}
        type="text"
        name={HONEYPOT_FIELD}
        className="join-form__honeypot"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
      />

      <header className="join-form__header">
        <h2 className="join-form__title">{t("title")}</h2>
        <p className="join-form__legend">
          <span aria-hidden="true">*</span> {t("required_legend")}
        </p>
      </header>

      <div className="join-form__body" inert={isSubmitting}>
        <TextField
          label={t("discord.label")}
          placeholder={t("discord.placeholder")}
          hint={t("discord.hint")}
          autoComplete="username"
          spellCheck={false}
          error={error("discord")}
          required
          {...register("discord")}
        />

        <div className="join-form__row">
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
          <TextField
            label={t("country.label")}
            placeholder={t("country.placeholder")}
            autoComplete="country-name"
            error={error("country")}
            required
            {...register("country")}
          />
        </div>

        {path === "staff" && (
          <ChoiceField
            label={t("staff_role.label")}
            options={toOptions(JOIN_STAFF_ROLES, "staff_role", t)}
            error={error("staffRole")}
            required
            {...register("staffRole")}
          />
        )}

        {path === "creator" && (
          <Controller
            control={control}
            name="platforms"
            render={({ field }) => (
              <ChipGroupField
                ref={field.ref}
                name={field.name}
                label={t("platforms.label")}
                options={toOptions(CREATOR_PLATFORMS, "platforms", t)}
                value={field.value ?? []}
                onChange={field.onChange}
                error={error("platforms")}
                required
              />
            )}
          />
        )}

        {path === "game" && (
          <>
            <TextField
              label={t("game.label")}
              placeholder={t("game.placeholder")}
              maxLength={SHORT_TEXT_MAX}
              error={error("game")}
              required
              {...register("game")}
            />
            <ChoiceField
              label={t("game_roster.label")}
              options={toOptions(GAME_ROSTERS, "game_roster", t)}
              error={error("gameRoster")}
              required
              {...register("gameRoster")}
            />
          </>
        )}

        <TextField
          label={path === "creator" ? t(`links.${path}.label`) : optional(t(`links.${path}.label`))}
          placeholder={t(`links.${path}.placeholder`)}
          maxLength={LINKS_MAX}
          error={error("links")}
          required={path === "creator"}
          {...register("links")}
        />

        <TextareaField
          label={t(`experience.${path}`)}
          hint={t("long_text_hint")}
          maxLength={LONG_TEXT_MAX}
          error={error("experience")}
          required
          {...register("experience")}
        />

        <TextareaField
          label={t("motivation.label")}
          hint={t("long_text_hint")}
          maxLength={LONG_TEXT_MAX}
          error={error("motivation")}
          required
          {...register("motivation")}
        />

        <TextField
          label={optional(t("availability.label"))}
          placeholder={t("availability.placeholder")}
          maxLength={AVAILABILITY_MAX}
          error={error("availability")}
          {...register("availability")}
        />
      </div>

      {status === "error" && (
        <p className="join-form__error" role="alert">
          {t(`error.${failure}`)}
        </p>
      )}

      <footer className="join-form__footer">
        <p className="join-form__privacy">
          {t("privacy_before")}{" "}
          <a href={localizePath(locale, ROUTES.privacy)} target="_blank" rel="noopener">
            {t("privacy_link")}
          </a>
          .
        </p>
        <FormButton type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
          {isSubmitting ? t("submitting") : t("submit")}
        </FormButton>
      </footer>
    </form>
  );
}

interface JoinSuccessProps {
  t: Translate;
  locale: Locale;
}

function JoinSuccess({ t, locale }: JoinSuccessProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  // El formulario desaparece: el foco va al título para anunciar el resultado.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section className="join-success" aria-labelledby="join-success-title">
      <div className="join-success__mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M20 6L9 17l-5-5" strokeLinecap="square" strokeLinejoin="miter" />
        </svg>
      </div>
      <h2 ref={headingRef} id="join-success-title" tabIndex={-1} className="join-success__title">
        {t("success.title")}
      </h2>
      <p className="join-success__desc">{t("success.desc")}</p>
      <a href={localizePath(locale, ROUTES.join)} className="btn btn--outline btn--md">
        {t("success.back")}
      </a>
    </section>
  );
}
