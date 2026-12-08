import "@/ui/shared/components/button/button.scss";
import "./prediction-board.scss";
import { useState } from "react";
import type { PlaySeries, PlayTeam } from "@/application/pickem/play";
import { isSeriesLocked, possibleScores } from "@/domain/pickem/pickem-series";
import type { PlayerPick } from "@/domain/pickem/player";
import type { SeriesPick } from "@/domain/pickem/scoring";
import { createMessageTranslator, type Locale, type Messages, type Translate } from "@/ui/i18n";
import { classNames } from "@/ui/shared/lib/class-names";

interface PredictionBoardProps {
  series: readonly PlaySeries[];
  teams: Readonly<Record<string, PlayTeam>>;
  picks: readonly PlayerPick[];
  locale: Locale;
  messages: Messages;
}

type SaveState =
  | { status: "idle" }
  | { status: "saving" }
  | { status: "saved" }
  | { status: "error"; code: string };

const formatTime = (locale: Locale, iso: string) =>
  new Intl.DateTimeFormat(locale, {
    timeZone: "Europe/Madrid",
    weekday: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(iso));

const scoreText = (pick: { scoreA: number; scoreB: number }) =>
  `${Math.max(pick.scoreA, pick.scoreB)}-${Math.min(pick.scoreA, pick.scoreB)}`;

function stageLabel(series: PlaySeries, tLive: Translate): string {
  if (series.side === "final") return tLive("sides.final");
  return `${tLive(`sides.${series.side}`)} · ${tLive("round", { n: series.round })}`;
}

function SeriesCard({
  series,
  teams,
  saved,
  onSaved,
  locale,
  t,
  tLive,
}: {
  series: PlaySeries;
  teams: Readonly<Record<string, PlayTeam>>;
  saved: PlayerPick | undefined;
  onSaved: (pick: SeriesPick) => void;
  locale: Locale;
  t: Translate;
  tLive: Translate;
}) {
  const teamA = teams[series.teamAId];
  const teamB = teams[series.teamBId];
  const [winnerId, setWinnerId] = useState<string | null>(saved?.winnerId ?? null);
  const [score, setScore] = useState<{ scoreA: number; scoreB: number } | null>(
    saved ? { scoreA: saved.scoreA, scoreB: saved.scoreB } : null,
  );
  const [state, setState] = useState<SaveState>({ status: "idle" });
  // Se calcula al pintar: si la pestaña lleva abierta un rato, la serie puede haber empezado
  const locked = isSeriesLocked(series, new Date());

  const options = possibleScores(series.bestOf).filter((option) =>
    winnerId === series.teamAId ? option.scoreA > option.scoreB : option.scoreB > option.scoreA,
  );

  const save = async () => {
    if (!winnerId || !score) return;
    setState({ status: "saving" });
    const pick = { seriesId: series.id, winnerId, ...score };
    try {
      const response = await fetch("/api/pickem/predictions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pick),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setState({ status: "error", code: body.error ?? "failed" });
        return;
      }
      onSaved(pick);
      setState({ status: "saved" });
    } catch {
      setState({ status: "error", code: "failed" });
    }
  };

  const statusLabel =
    series.status === "live"
      ? t("live")
      : series.status === "finished"
        ? t("finished")
        : locked
          ? t("locked")
          : series.startsAt
            ? t("closes", { time: formatTime(locale, series.startsAt) })
            : t("open");

  return (
    <li className={classNames("prediction", locked && "prediction--locked")}>
      <details>
        <summary className="prediction__summary">
          <span className="prediction__stage">
            {stageLabel(series, tLive)} · Bo{series.bestOf}
          </span>
          <span className="prediction__matchup">
            {teamA?.name} <span className="prediction__vs">vs</span> {teamB?.name}
          </span>
          <span className={classNames("prediction__status", saved && "prediction__status--done")}>
            {saved
              ? t("your_pick", {
                  team: teams[saved.winnerId]?.name ?? "?",
                  score: scoreText(saved),
                })
              : statusLabel}
          </span>
        </summary>

        <div className="prediction__body">
          <div className="prediction__rosters">
            {[teamA, teamB].map((team) =>
              team ? (
                <div key={team.id} className="prediction__roster">
                  <p className="prediction__team">
                    <span className="prediction__seed">{team.seed}</span> {team.name}
                    <span className="prediction__region">{team.region}</span>
                  </p>
                  <p className="prediction__players">
                    <span className="prediction__label">{t("players")}:</span>{" "}
                    {team.players.join(" · ")}
                  </p>
                </div>
              ) : null,
            )}
          </div>

          {locked ? (
            <div className="prediction__outcome">
              <p>
                {saved
                  ? t("your_pick", {
                      team: teams[saved.winnerId]?.name ?? "?",
                      score: scoreText(saved),
                    })
                  : t("no_pick")}
              </p>
              {series.status === "finished" && series.scoreA !== null && series.scoreB !== null && (
                <p>
                  {t("result", {
                    score: `${teams[series.winnerId ?? ""]?.name ?? ""} ${scoreText({ scoreA: series.scoreA, scoreB: series.scoreB })}`,
                  })}
                  {saved?.points !== null && saved?.points !== undefined && (
                    <strong className="prediction__points">
                      {" "}
                      · {t(saved.points === 1 ? "point" : "points", { n: saved.points })}
                    </strong>
                  )}
                </p>
              )}
            </div>
          ) : (
            <form
              className="prediction__form"
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              <fieldset className="prediction__group">
                <legend className="prediction__label">{t("pick_winner")}</legend>
                <div className="prediction__choices">
                  {[teamA, teamB].map((team) =>
                    team ? (
                      <label
                        key={team.id}
                        className={classNames(
                          "prediction__choice",
                          winnerId === team.id && "prediction__choice--active",
                        )}
                      >
                        <input
                          type="radio"
                          name={`winner-${series.id}`}
                          checked={winnerId === team.id}
                          onChange={() => {
                            setWinnerId(team.id);
                            setScore(null);
                            setState({ status: "idle" });
                          }}
                        />
                        {team.name}
                      </label>
                    ) : null,
                  )}
                </div>
              </fieldset>

              {winnerId && (
                <fieldset className="prediction__group">
                  <legend className="prediction__label">{t("pick_score")}</legend>
                  <div className="prediction__choices">
                    {options.map((option) => {
                      const active =
                        score?.scoreA === option.scoreA && score?.scoreB === option.scoreB;
                      return (
                        <label
                          key={`${option.scoreA}-${option.scoreB}`}
                          className={classNames(
                            "prediction__choice",
                            "prediction__choice--score",
                            active && "prediction__choice--active",
                          )}
                        >
                          <input
                            type="radio"
                            name={`score-${series.id}`}
                            checked={active}
                            onChange={() => {
                              setScore(option);
                              setState({ status: "idle" });
                            }}
                          />
                          {scoreText(option)}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              <div className="prediction__actions">
                <button
                  type="submit"
                  className="btn btn--primary btn--sm"
                  disabled={!winnerId || !score || state.status === "saving"}
                >
                  {state.status === "saving" ? t("saving") : saved ? t("update") : t("save")}
                </button>
                <p
                  className={classNames(
                    "prediction__message",
                    state.status === "error" && "prediction__message--error",
                  )}
                  role="status"
                >
                  {state.status === "saved" && t("saved")}
                  {state.status === "error" && t(`errors.${state.code}`)}
                </p>
              </div>
            </form>
          )}
        </div>
      </details>
    </li>
  );
}

export function PredictionBoard({ series, teams, picks, locale, messages }: PredictionBoardProps) {
  const t = createMessageTranslator(messages, "play.board");
  const tLive = createMessageTranslator(messages, "live");
  const [saved, setSaved] = useState(() => new Map(picks.map((pick) => [pick.seriesId, pick])));

  const onSaved = (pick: SeriesPick) =>
    setSaved((current) => new Map(current).set(pick.seriesId, { ...pick, points: null }));

  return (
    <section className="prediction-board" aria-labelledby="prediction-board-title">
      <h2 id="prediction-board-title" className="prediction-board__title">
        {t("title")}
      </h2>
      {series.length === 0 ? (
        <p className="prediction-board__empty">{t("empty")}</p>
      ) : (
        <ol className="prediction-board__list">
          {series.map((item) => (
            <SeriesCard
              key={item.id}
              series={item}
              teams={teams}
              saved={saved.get(item.id)}
              onSaved={onSaved}
              locale={locale}
              t={t}
              tLive={tLive}
            />
          ))}
        </ol>
      )}
    </section>
  );
}
