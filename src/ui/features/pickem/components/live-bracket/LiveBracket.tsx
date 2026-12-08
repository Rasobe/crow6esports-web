import "./live-bracket.scss";
import type { LiveBracket as LiveBracketData, LiveRound } from "@/application/pickem/live-bracket";
import type { BracketSide } from "@/domain/pickem/pickem-series";
import { createMessageTranslator, type Locale, type Messages, type Translate } from "@/ui/i18n";
import { MatchCard } from "./MatchCard";
import { useLiveBracket } from "./use-live-bracket";

interface LiveBracketProps {
  initial: LiveBracketData;
  messages: Messages;
  locale: Locale;
}

function roundLabel(side: BracketSide, round: LiveRound, t: Translate): string {
  if (side === "final") return t("sides.final");
  if (round.isLast) return t(side === "upper" ? "upper_final" : "lower_final");
  return t("round", { n: round.round });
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

export function LiveBracket({ initial, messages, locale }: LiveBracketProps) {
  const t = createMessageTranslator(messages, "live");
  const bracket = useLiveBracket(initial);
  const live = bracket.event.status !== "finished";

  return (
    <div className="live-bracket">
      <div className="live-bracket__bar">
        <AiCounter bracket={bracket} locale={locale} t={t} />
        <p className="live-bracket__notes">
          {bracket.ai && <span>{t("legend")}</span>}
          {live && <span>{t("updates")}</span>}
        </p>
      </div>

      {bracket.sides.map(({ side, rounds }) => (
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
              {rounds.map((round) => (
                <li className="live-bracket__round" key={round.round}>
                  <h3 className="live-bracket__round-title">{roundLabel(side, round, t)}</h3>
                  <ol className="live-bracket__matches">
                    {round.series.map((series) => (
                      <MatchCard
                        key={series.id}
                        series={series}
                        teams={bracket.teams}
                        locale={locale}
                        t={t}
                      />
                    ))}
                  </ol>
                </li>
              ))}
            </ol>
          </div>
        </section>
      ))}
    </div>
  );
}
