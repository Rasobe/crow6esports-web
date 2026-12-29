import "./application-wizard.scss";
import { useEffect, useRef, type ReactNode } from "react";
import { FormProvider, type FieldValues } from "react-hook-form";
import { ROUTES } from "@config/routes";
import type { RecruitmentPath } from "@/domain/tryouts/recruitment-path";
import { localizePath, type Locale, type Translate } from "@/ui/i18n";
import { HONEYPOT_FIELD } from "@/ui/features/tryouts/api/submit-tryout-application";
import { FormButton } from "@/ui/shared/components/button/FormButton";
import { StrokedIcon } from "@/ui/shared/components/icons/StrokedIcon";
import { classNames } from "@/ui/shared/lib/class-names";
import { ApplicationSuccess } from "./ApplicationSuccess";
import type { useApplicationWizard } from "./use-application-wizard";

export interface Answer {
  label: string;
  value?: string;
}

export interface WizardStep {
  key: string;
  content: ReactNode;
  /** Lo contestado, para el resumen. */
  answers: Answer[];
}

interface ApplicationWizardProps<V extends FieldValues> {
  path: RecruitmentPath;
  t: Translate;
  locale: Locale;
  wizard: ReturnType<typeof useApplicationWizard<V>>;
  steps: WizardStep[];
  /** Qué se busca ahora, escrito por el staff en el panel. */
  summary?: string | null;
}

const REVIEW = "review";

/** Una solicitud en pasos cortos, con el progreso a la vista y un resumen antes de enviar. */
export function ApplicationWizard<V extends FieldValues>({
  path,
  t,
  locale,
  wizard,
  steps,
  summary,
}: ApplicationWizardProps<V>) {
  const { form, step, reached, reviewStep, status, isCorrecting, honeypotRef, goTo, onSubmit } =
    wizard;
  const isSubmitting = status === "submitting";
  const isReview = step === reviewStep;
  const keys = [...steps.map(({ key }) => key), REVIEW];

  // Al cambiar de paso, el foco va a su título para que el lector de pantalla lo anuncie y la
  // vista suba al inicio.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    headingRef.current?.focus();
  }, [step]);

  const heading = (
    <header className="application__header">
      <a className="application__back" href={localizePath(locale, ROUTES.join)}>
        <StrokedIcon name="arrow-left" size={16} />
        {t("success.back")}
      </a>
      <h1 className="application__title">{t(`heading.${path}`)}</h1>
      {summary && <p className="application__summary">{summary}</p>}
    </header>
  );

  if (status === "success") {
    return (
      <Frame>
        <div className="application__side">{heading}</div>
        <ApplicationSuccess
          t={t}
          discord={String(form.getValues("discord" as never))}
          hasDeadline={path === "player"}
        />
      </Frame>
    );
  }

  return (
    <Frame>
      <div className="application__side">
        {heading}
        <nav className="application-steps" aria-label={t("progress")}>
          <p className="application-steps__counter">
            {t("counter", { current: step + 1, total: keys.length })}
          </p>
          <ol className="application-steps__list">
            {keys.map((key, index) => (
              <li
                key={key}
                className={classNames(
                  "application-steps__item",
                  index < reached && "application-steps__item--done",
                  index === step && "application-steps__item--active",
                )}
              >
                <button
                  type="button"
                  className="application-steps__button"
                  disabled={index > reached || isSubmitting}
                  aria-current={index === step ? "step" : undefined}
                  onClick={() => goTo(index)}
                >
                  <span className="application-steps__mark" aria-hidden="true">
                    {index < reached && index !== step ? (
                      <StrokedIcon name="check" size={16} />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span className="application-steps__name">{t(`steps.${key}.short`)}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </div>

      <FormProvider {...form}>
        <form onSubmit={onSubmit} noValidate className="application__form">
          {/* Campo trampa contra bots: fuera de pantalla, sin foco ni autocompletado */}
          <input
            ref={honeypotRef}
            type="text"
            name={HONEYPOT_FIELD}
            className="application__honeypot"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
          />

          <div key={keys[step]} className="application__step" inert={isSubmitting}>
            <h2 ref={headingRef} tabIndex={-1} className="application__question">
              {t(`steps.${keys[step]}.title`)}
            </h2>
            {isReview ? (
              <Review t={t} steps={steps} onEdit={goTo} />
            ) : (
              <div className="application__fields">{steps[step].content}</div>
            )}
          </div>

          {isReview && (
            <p className="application__privacy">
              {t("privacy_before")}{" "}
              <a href={localizePath(locale, ROUTES.privacy)} target="_blank" rel="noopener">
                {t("privacy_link")}
              </a>
              .
            </p>
          )}

          <footer className="application__nav">
            {step > 0 && !isCorrecting && (
              <FormButton variant="ghost" onClick={() => goTo(step - 1)} disabled={isSubmitting}>
                {t("back")}
              </FormButton>
            )}
            <FormButton type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
              {t(submitLabel({ isReview, isSubmitting, isCorrecting }))}
            </FormButton>
          </footer>
        </form>
      </FormProvider>
    </Frame>
  );
}

// Las mismas variantes que la portada y la página de entrar
const BACKGROUND_WIDTHS = [640, 960, 1280, 1731];
const backgroundSrcset = (format: "avif" | "webp") =>
  BACKGROUND_WIDTHS.map((width) => `/images/hero-bg-${width}.${format} ${width}w`).join(", ");

/** La página: la imagen de la portada detrás del título y los pasos, y el formulario al lado. */
function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="application">
      <div className="application__scene" aria-hidden="true">
        <picture>
          <source type="image/avif" srcSet={backgroundSrcset("avif")} sizes="100vw" />
          <img
            className="application__image"
            src="/images/hero-bg-1280.webp"
            srcSet={backgroundSrcset("webp")}
            sizes="100vw"
            alt=""
            width="1731"
            height="909"
            decoding="async"
          />
        </picture>
      </div>
      <div className="application__inner">{children}</div>
    </div>
  );
}

function submitLabel(state: { isReview: boolean; isSubmitting: boolean; isCorrecting: boolean }) {
  if (state.isSubmitting) return "submitting";
  if (state.isReview) return "submit";
  return state.isCorrecting ? "to_review" : "next";
}

interface ReviewProps {
  t: Translate;
  steps: WizardStep[];
  onEdit: (step: number) => void;
}

function Review({ t, steps, onEdit }: ReviewProps) {
  return (
    <div className="application-review">
      {steps.map(({ key, answers }, index) => (
        <section key={key} className="application-review__group">
          <h3 className="application-review__title">{t(`steps.${key}.short`)}</h3>
          <button
            type="button"
            className="application-review__edit"
            aria-label={t("edit_step", { step: t(`steps.${key}.short`) })}
            onClick={() => onEdit(index)}
          >
            {t("edit")}
          </button>
          <dl className="application-review__answers">
            {answers
              .filter(({ value }) => value)
              .map(({ label, value }) => (
                <div key={label} className="application-review__answer">
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
