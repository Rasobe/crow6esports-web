import "./live-bracket.scss";
import { useState } from "react";
import type { LiveBracket as LiveBracketData, LiveRound } from "@/application/pickem/live-bracket";
import { createMessageTranslator, type Locale, type Messages, type Translate } from "@/ui/i18n";
import { classNames } from "@/ui/shared/lib/class-names";
import { MatchCard } from "./MatchCard";
import { MatchDialog } from "./MatchDialog";
import { roundLabel } from "./match-view";
import { SwissBoard } from "./SwissBoard";
import { useLiveBracket } from "./use-live-bracket";

interface LiveBracketProps {
  initial: LiveBracketData;
  messages: Messages;
  locale: Locale;
  /** Refrescar el cuadro en directo; el admin lo apaga para los borradores. */
  poll?: boolean;
}

/** Cómo se une una ronda con la siguiente: dos series en una, o cada una con la suya. */
function connector(round: LiveRound, next: LiveRound | undefined) {
  if (!next) return null;
  if (next.series.length * 2 === round.series.length) return "merge";
  return next.series.length === round.series.length ? "straight" : null;
}

function AiCounter({
  bracket,
  locale,
  t,
}: {
  bracket: LiveBracketData;
  locale: Locale;
  t: Translate;
}) {
  const { ai } = bracket;
  if (!ai) return null;

  if (bracket.event.status === "finished" && ai.decided > 0) {
    const percent = new Intl.NumberFormat(locale, { style: "percent" }).format(
      ai.hits / ai.decided,
    );
    return (
      <p className="live-bracket__summary">
        {t("ai_summary", { hits: ai.hits, decided: ai.decided, percent, exact: ai.exact })}
      </p>
    );
  }

  return (
    <p className="live-bracket__counter" aria-live="polite">
      <span className="live-bracket__counter-tag" aria-hidden="true">
        {t("ai_tag")}
      </span>
      {ai.decided > 0 ? t("ai_counter", { hits: ai.hits, decided: ai.decided }) : t("ai_waiting")}
    </p>
  );
}

export function LiveBracket({ initial, messages, locale, poll = true }: LiveBracketProps) {
  const t = createMessageTranslator(messages, "live");
  const bracket = useLiveBracket(initial, poll);
  const live = poll && bracket.event.status !== "finished";
  // Se guarda el id y no la serie: el pop-up sigue al día cuando llega el refresco
  const [openId, setOpenId] = useState<string | null>(null);
  const open = bracket.sides
    .flatMap(({ side, rounds }) =>
      rounds.flatMap(({ round, isLast, series }) =>
        series.map((item) => ({ series: item, round: { side, round, isLast } })),
      ),
    )
    .find((item) => item.series.id === openId);

  return (
    <div className="live-bracket">
      <div className="live-bracket__bar">
        <AiCounter bracket={bracket} locale={locale} t={t} />
        <p className="live-bracket__notes">
          {bracket.ai && <span>{t("legend")}</span>}
          {live && <span>{t("updates")}</span>}
        </p>
      </div>

      {bracket.sides.map(({ side, rounds }) =>
        side === "swiss" ? (
          <SwissBoard
            key={side}
            bracket={bracket}
            rounds={rounds}
            locale={locale}
            t={t}
            onOpen={setOpenId}
          />
        ) : (
          <section className="live-bracket__side" key={side} aria-labelledby={`bracket-${side}`}>
            <h2 className="live-bracket__side-title" id={`bracket-${side}`}>
              {t(`sides.${side}`)}
            </h2>
            <div
              className="live-bracket__scroller"
              // Con teclado también se tiene que poder desplazar el cuadro
              tabIndex={0}
              role="region"
              aria-label={t("scroll", { side: t(`sides.${side}`) })}
            >
              <ol className="live-bracket__rounds">
                {rounds.map((round, index) => (
                  <li
                    className={classNames(
                      "live-bracket__round",
                      connector(round, rounds[index + 1]) &&
                        `live-bracket__round--${connector(round, rounds[index + 1])}`,
                    )}
                    key={round.round}
                  >
                    <h3 className="live-bracket__round-title">
                      {roundLabel({ side, ...round }, t)}
                    </h3>
                    <ol className="live-bracket__matches">
                      {round.series.map((series) => (
                        <MatchCard
                          key={series.id}
                          series={series}
                          teams={bracket.teams}
                          locale={locale}
                          t={t}
                          onOpen={setOpenId}
                        />
                      ))}
                    </ol>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        ),
      )}

      {open && (
        <MatchDialog
          key={open.series.id}
          bracket={bracket}
          series={open.series}
          round={open.round}
          locale={locale}
          t={t}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}
