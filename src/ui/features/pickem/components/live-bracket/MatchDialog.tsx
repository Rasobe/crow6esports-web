import "./match-dialog.scss";
import "@/ui/shared/components/button/button.scss";
import { useEffect, useRef } from "react";
import type { LiveBracket, LiveSeries } from "@/application/pickem/live-bracket";
import type { SeriesSlot } from "@/domain/pickem/pickem-series";
import { localizePath, type Locale, type Translate } from "@/ui/i18n";
import { classNames } from "@/ui/shared/lib/class-names";
import { aiPickInSeries, roundLabel, statusLabel, teamResults, type RoundRef } from "./match-view";
import { TeamRoster } from "../team-roster/TeamRoster";
import { TeamLogo } from "./TeamLogo";

interface MatchDialogProps {
  bracket: LiveBracket;
  series: LiveSeries;
  round: RoundRef;
  locale: Locale;
  t: Translate;
  onClose: () => void;
}

function AiPanel({ bracket, series, locale, t }: Omit<MatchDialogProps, "round" | "onClose">) {
  const { ai } = series;
  const team = ai ? bracket.teams[ai.winnerId] : undefined;
  if (!ai || !team) return <p className="match-dialog__muted">{t("ai_no_pick")}</p>;
  if (!aiPickInSeries(series)) {
    return <p className="match-dialog__muted">{t("ai_absent", { team: team.name })}</p>;
  }

  const score = `${Math.max(ai.scoreA, ai.scoreB)}-${Math.min(ai.scoreA, ai.scoreB)}`;
  return (
    <>
      <p className="match-dialog__pick">
        {t("ai_pick", { team: team.name, score })}
        {series.aiHit !== null && (
          <span
            className={classNames(
              "match-dialog__verdict",
              series.aiHit ? "match-dialog__verdict--hit" : "match-dialog__verdict--miss",
            )}
          >
            {t(series.aiHit ? "ai_hit" : "ai_miss")}
          </span>
        )}
      </p>
      <div className="match-dialog__confidence">
        <meter className="match-dialog__meter" min={0} max={100} value={ai.confidence} />
        <span>{t("ai_confidence", { n: ai.confidence })}</span>
      </div>
      <p className="match-dialog__muted">{ai.reason[locale]}</p>
    </>
  );
}

/** El detalle de una serie: marcador, plantillas, recorrido de cada equipo y lo que dice la IA. */
export function MatchDialog(props: MatchDialogProps) {
  const { bracket, series, round, locale, t, onClose } = props;
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const sides = (["a", "b"] as const).map((slot: SeriesSlot) => {
    const view = series.slots[slot];
    return {
      slot,
      ghost: view.ghost,
      team: view.teamId ? bracket.teams[view.teamId] : undefined,
      score: slot === "a" ? series.scoreA : series.scoreB,
    };
  });
  const [home, away] = sides as [(typeof sides)[number], (typeof sides)[number]];
  const title = `${home.team?.name ?? t("tbd")} - ${away.team?.name ?? t("tbd")}`;

  const hero = ({ team, ghost, slot }: (typeof sides)[number]) => (
    <div
      className={classNames(
        "match-dialog__hero",
        series.winnerId && series.winnerId !== team?.id && "match-dialog__hero--loser",
      )}
      key={slot}
    >
      <TeamLogo team={team} size="lg" />
      <span className="match-dialog__name">{team?.name ?? t("tbd")}</span>
      {team && (
        <span className="match-dialog__muted">
          {ghost ? t("ghost") : `${team.region} · ${t("seed", { n: team.seed })}`}
        </span>
      )}
    </div>
  );

  return (
    <dialog
      ref={ref}
      className="match-dialog"
      aria-label={title}
      onClose={onClose}
      // Un clic en el fondo (fuera del contenido) también cierra
      onClick={(event) => event.target === event.currentTarget && ref.current?.close()}
    >
      <div className="match-dialog__body">
        <header className="match-dialog__header">
          <p className="match-dialog__eyebrow">
            {round.side === "final" ? "" : `${t(`sides.${round.side}`)} · `}
            {roundLabel(round, t)} · Bo{series.bestOf}
          </p>
          <button
            type="button"
            className="match-dialog__close"
            aria-label={t("close")}
            onClick={() => ref.current?.close()}
          >
            ✕
          </button>
        </header>

        <div className="match-dialog__scoreboard">
          {hero(home)}
          <div className="match-dialog__center">
            <span className="match-dialog__score">
              {series.status === "pending" ? "VS" : `${home.score ?? 0} - ${away.score ?? 0}`}
            </span>
            <span className="match-dialog__status">{statusLabel(series, locale, t)}</span>
          </div>
          {hero(away)}
        </div>

        <div className="match-dialog__columns">
          {sides.map(({ slot, team, ghost }) => (
            <section className="match-dialog__column" key={slot}>
              {team && !ghost ? (
                <>
                  <h3 className="match-dialog__heading">
                    {team.name}
                    {team.tag && <span className="match-dialog__tag">{team.tag}</span>}
                  </h3>
                  <TeamRoster
                    team={team}
                    labels={{
                      averageMmr: (n) => t("average_mmr", { n }),
                      substitute: t("substitute"),
                    }}
                  />
                  <h4 className="match-dialog__subheading">{t("run")}</h4>
                  {teamResults(bracket, team.id).length === 0 ? (
                    <p className="match-dialog__muted">{t("no_results")}</p>
                  ) : (
                    <ul className="match-dialog__results">
                      {teamResults(bracket, team.id).map((result) => (
                        <li className="match-dialog__result" key={result.seriesId}>
                          <span
                            className={classNames(
                              "match-dialog__outcome",
                              result.won
                                ? "match-dialog__outcome--won"
                                : "match-dialog__outcome--lost",
                            )}
                            title={t(result.won ? "won" : "lost")}
                          >
                            {result.score}-{result.opponentScore}
                            <span className="match__sr">{t(result.won ? "won" : "lost")}</span>
                          </span>
                          {t("versus", {
                            team:
                              (result.opponentId && bracket.teams[result.opponentId]?.name) ||
                              t("tbd"),
                          })}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : (
                <p className="match-dialog__muted">{t("not_qualified")}</p>
              )}
            </section>
          ))}
        </div>

        {bracket.ai && (
          <section className="match-dialog__ai">
            <h3 className="match-dialog__subheading">{t("ai_title")}</h3>
            <AiPanel bracket={bracket} series={series} locale={locale} t={t} />
          </section>
        )}

        {series.community && (
          <section className="match-dialog__ai">
            <h3 className="match-dialog__subheading">{t("community_title")}</h3>
            <p className="match-dialog__pick">
              {t("community_pick", {
                share: series.community.share,
                team: bracket.teams[series.community.teamId]?.name ?? "?",
              })}
            </p>
            <div className="match-dialog__confidence">
              <meter
                className="match-dialog__meter"
                min={0}
                max={100}
                value={series.community.share}
              />
              <span>
                {t(series.community.total === 1 ? "community_votes_one" : "community_votes", {
                  n: series.community.total,
                })}
              </span>
            </div>
          </section>
        )}

        {series.status === "pending" && home.team && away.team && !home.ghost && !away.ghost && (
          <a className="btn btn--primary btn--sm" href={localizePath(locale, "/predictions/play")}>
            {t("predict")}
          </a>
        )}
      </div>
    </dialog>
  );
}
