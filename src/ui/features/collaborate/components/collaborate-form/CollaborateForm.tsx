import "./collaborate-form.scss";
import { useEffect, useRef } from "react";
import { useWatch } from "react-hook-form";
import { ROUTES } from "@config/routes";
import {
  COLLABORATOR_KINDS,
  EMAIL_MAX,
  LINK_MAX,
  MESSAGE_MAX,
  NAME_MAX,
  type CollaboratorKind,
} from "@/domain/collaborations/collaboration";
import {
  createMessageTranslator,
  localizePath,
  type Locale,
  type Messages,
  type Translate,
} from "@/ui/i18n";
import { HONEYPOT_FIELD } from "@/ui/features/tryouts/api/submit-tryout-application";
import { getFieldError } from "@/ui/features/tryouts/lib/field-error";
import type { CollaborateFormValues } from "@/ui/features/collaborate/schemas/collaborate-form.schema";
import { FormButton } from "@/ui/shared/components/button/FormButton";
import { STROKED_ICONS, type StrokedIconName } from "@/ui/shared/components/icons/icon-paths";
import { TextField } from "@/ui/shared/components/text-field";
import { TextareaField } from "@/ui/shared/components/textarea-field";
import { useCollaborateForm } from "./use-collaborate-form";

interface CollaborateFormProps {
  locale: Locale;
  messages: Messages;
}

const KINDS: Record<CollaboratorKind, { icon: StrokedIconName; ideas: readonly number[] }> = {
  brand: { icon: "medal", ideas: [1, 2, 3] },
  league: { icon: "trophy", ideas: [1, 2, 3] },
  creator: { icon: "video", ideas: [1, 2, 3] },
  other: { icon: "message", ideas: [1] },
};

export function CollaborateForm({ locale, messages }: CollaborateFormProps) {
  const t = createMessageTranslator(messages);
  const { form, status, failure, honeypotRef, onSubmit } = useCollaborateForm();
  const {
    control,
    register,
    formState: { errors },
  } = form;
  const kind = useWatch({ control, name: "kind" });
  const error = (field: keyof CollaborateFormValues) => getFieldError(errors, field, t);
  const isSubmitting = status === "submitting";

  if (status === "success") return <CollaborateSuccess t={t} />;

  return (
    <form onSubmit={onSubmit} noValidate className="collaborate-form">
      <input
        ref={honeypotRef}
        type="text"
        name={HONEYPOT_FIELD}
        className="collaborate-form__honeypot"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
      />

      <fieldset className="collaborate-kinds" disabled={isSubmitting}>
        <legend className="collaborate-kinds__label">{t("kind.label")}</legend>
        <div className="collaborate-kinds__grid">
          {COLLABORATOR_KINDS.map((value) => (
            <label key={value} className={`collaborate-kind collaborate-kind--${value}`}>
              <input
                type="radio"
                className="collaborate-kind__input"
                value={value}
                {...register("kind")}
              />
              <span className="collaborate-kind__icon" aria-hidden="true">
                <KindIcon name={KINDS[value].icon} />
              </span>
              <span className="collaborate-kind__name">{t(`kinds.${value}.name`)}</span>
              <span className="collaborate-kind__ideas">
                {KINDS[value].ideas.map((idea) => (
                  <span key={idea} className="collaborate-kind__idea">
                    {t(`kinds.${value}.ideas.${idea}`)}
                  </span>
                ))}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="collaborate-form__panel">
        {/* En móvil las cards solo llevan el nombre: las ideas de la elegida salen aquí */}
        <ul className="collaborate-form__ideas" aria-live="polite">
          {KINDS[kind].ideas.map((idea) => (
            <li key={idea} className="collaborate-form__idea">
              {t(`kinds.${kind}.ideas.${idea}`)}
            </li>
          ))}
        </ul>
        <div className="collaborate-form__body" inert={isSubmitting}>
          <div className="collaborate-form__fields">
            <TextField
              label={t(`kinds.${kind}.organization`)}
              autoComplete="organization"
              maxLength={NAME_MAX}
              error={error("organization")}
              required
              {...register("organization")}
            />
            <TextField
              label={t("contact_name")}
              autoComplete="name"
              maxLength={NAME_MAX}
              error={error("contactName")}
              required
              {...register("contactName")}
            />
            <TextField
              type="email"
              label={t("email")}
              autoComplete="email"
              maxLength={EMAIL_MAX}
              error={error("email")}
              required
              {...register("email")}
            />
            <TextField
              label={`${t("link")} (${t("optional")})`}
              autoComplete="url"
              inputMode="url"
              maxLength={LINK_MAX}
              error={error("link")}
              {...register("link")}
            />
          </div>
          <TextareaField
            className="collaborate-form__message"
            label={t("message")}
            rows={6}
            maxLength={MESSAGE_MAX}
            error={error("message")}
            required
            {...register("message")}
          />
        </div>

        {status === "error" && (
          <p className="collaborate-form__error" role="alert">
            {t(`error.${failure}`)}
          </p>
        )}

        <footer className="collaborate-form__footer">
          <p className="collaborate-form__privacy">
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
      </div>
    </form>
  );
}

function KindIcon({ name }: { name: StrokedIconName }) {
  const { strokeWidth, paths } = STROKED_ICONS[name];
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths.map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
}

function CollaborateSuccess({ t }: { t: Translate }) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  // El formulario desaparece: el foco va al título para anunciar el resultado.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section className="collaborate-success" aria-labelledby="collaborate-success-title">
      <span className="collaborate-kind__icon collaborate-success__icon" aria-hidden="true">
        <KindIcon name="check" />
      </span>
      <h2
        ref={headingRef}
        id="collaborate-success-title"
        tabIndex={-1}
        className="collaborate-success__title"
      >
        {t("success.title")}
      </h2>
      <p className="collaborate-success__desc">{t("success.desc")}</p>
    </section>
  );
}
