import { useEffect, useRef } from "react";
import { DISCORD_URL } from "@config/site";
import type { Translate } from "@/ui/i18n";
import { StrokedIcon } from "@/ui/shared/components/icons/StrokedIcon";

interface ApplicationSuccessProps {
  t: Translate;
  discord: string;
  /** Si se da un plazo de respuesta (los tryouts). */
  hasDeadline: boolean;
}

export function ApplicationSuccess({ t, discord, hasDeadline }: ApplicationSuccessProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  // El formulario desaparece: el foco va al título para anunciar el resultado.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section className="application-success" aria-labelledby="application-success-title">
      <span className="application-success__mark">
        <StrokedIcon name="check" size={32} />
      </span>
      <h2
        ref={headingRef}
        id="application-success-title"
        tabIndex={-1}
        className="application__question"
      >
        {t("success.title")}
      </h2>
      <ol className="application-success__list">
        <li>{t("success.received")}</li>
        <li>{t("success.contact", { discord })}</li>
        {hasDeadline && <li>{t("success.player_wait")}</li>}
      </ol>
      <p className="application-success__note">{t("success.join_server")}</p>
      <a href={DISCORD_URL} target="_blank" rel="noopener" className="btn btn--primary btn--md">
        {t("success.discord")}
      </a>
    </section>
  );
}
