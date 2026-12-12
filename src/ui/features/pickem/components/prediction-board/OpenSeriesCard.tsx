import { useState } from "react";
import type { PlaySeries, PlayTeam } from "@/application/pickem/play";
import { possibleScores } from "@/domain/pickem/pickem-series";
import type { PlayerPick } from "@/domain/pickem/player";
import type { SeriesPick } from "@/domain/pickem/scoring";
import type { Locale, Translate } from "@/ui/i18n";
import { classNames } from "@/ui/shared/lib/class-names";
import { TeamLogo } from "../live-bracket/TeamLogo";
import { TeamRoster } from "../team-roster/TeamRoster";
import { formatTime, scoreText } from "./format";
import { SeriesHeader, type BadgeTone } from "./SeriesHeader";

type SaveState = { status: "idle" } | { status: "saving" } | { status: "error"; code: string };

interface OpenSeriesCardProps {
  series: PlaySeries;
  teams: Readonly<Record<string, PlayTeam>>;
  saved: PlayerPick | undefined;
  onSaved: (pick: SeriesPick) => void;
  locale: Locale;
  t: Translate;
  tLive: Translate;
}

/** Una serie que aún se puede predecir: tocas el equipo ganador, eliges marcador y guardas. */
export function OpenSeriesCard({
  series,
  teams,
  saved,
  onSaved,
  locale,
  t,
  tLive,
}: OpenSeriesCardProps) {
  const pair = [teams[series.teamAId], teams[series.teamBId]].filter((team) => team !== undefined);
  const [winnerId, setWinnerId] = useState<string | null>(saved?.winnerId ?? null);
  const [score, setScore] = useState<{ scoreA: number; scoreB: number } | null>(
    saved ? { scoreA: saved.scoreA, scoreB: saved.scoreB } : null,
  );
  const [state, setState] = useState<SaveState>({ status: "idle" });

  const options = possibleScores(series.bestOf).filter((option) =>
    winnerId === series.teamAId ? option.scoreA > option.scoreB : option.scoreB > option.scoreA,
  );
  const unchanged =
    saved !== undefined &&
    saved.winnerId === winnerId &&
    saved.scoreA === score?.scoreA &&
    saved.scoreB === score?.scoreB;

  const badge: { tone: BadgeTone; label: string } = unchanged
    ? { tone: "done", label: t("badge.picked") }
    : saved
      ? { tone: "unsaved", label: t("badge.unsaved") }
      : { tone: "missing", label: t("badge.missing") };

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
      setState({ status: "idle" });
    } catch {
      setState({ status: "error", code: "failed" });
    }
  };

  return (
    <li className={classNames("prediction", saved ? "prediction--done" : "prediction--missing")}>
      <SeriesHeader
        series={series}
        detail={series.startsAt ? t("closes", { time: formatTime(locale, series.startsAt) }) : null}
        badge={badge}
        tLive={tLive}
      />

      <form
        className="prediction__form"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <fieldset className="prediction__teams">
          <legend className="sr-only">{t("pick_winner")}</legend>
          {pair.map((team) => (
            <label
              key={team.id}
              className={classNames(
                "prediction__team",
                winnerId === team.id && "prediction__team--picked",
              )}
            >
              <input
                className="sr-only"
                type="radio"
                name={`winner-${series.id}`}
                checked={winnerId === team.id}
                onChange={() => {
                  setWinnerId(team.id);
                  setScore(null);
                  setState({ status: "idle" });
                }}
              />
              <TeamLogo team={team} size="lg" />
              <span className="prediction__name">{team.name}</span>
              {winnerId === team.id && <span className="prediction__tag">{t("winner_tag")}</span>}
            </label>
          ))}
        </fieldset>

        {!winnerId && <p className="prediction__hint">{t("hint")}</p>}

        {winnerId && (
          <fieldset className="prediction__scores">
            <legend className="prediction__label">{t("pick_score")}</legend>
            {options.map((option) => {
              const active = score?.scoreA === option.scoreA && score?.scoreB === option.scoreB;
              return (
                <label
                  key={`${option.scoreA}-${option.scoreB}`}
                  className={classNames("prediction__score", active && "prediction__score--picked")}
                >
                  <input
                    className="sr-only"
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
          </fieldset>
        )}

        {winnerId && !unchanged && (
          <button
            type="submit"
            className="btn btn--primary btn--sm prediction__save"
            disabled={!score || state.status === "saving"}
          >
            {state.status === "saving" ? t("saving") : saved ? t("update") : t("save")}
          </button>
        )}

        <p
          className={classNames(
            "prediction__message",
            state.status === "error" && "prediction__message--error",
          )}
          role="status"
        >
          {state.status === "error"
            ? t(`errors.${state.code}`)
            : unchanged &&
              t("saved_summary", {
                team: teams[saved.winnerId]?.name ?? "?",
                score: scoreText(saved),
              })}
        </p>
      </form>

      <details className="prediction__rosters">
        <summary className="prediction__rosters-toggle">{t("rosters")}</summary>
        <div className="prediction__rosters-list">
          {pair.map((team) => (
            <div key={team.id} className="prediction__roster">
              <strong>
                {team.name}
                {team.tag && <span className="prediction__roster-tag">{team.tag}</span>}
              </strong>
              <span>
                #{team.seed} · {team.region}
              </span>
              <TeamRoster
                team={team}
                labels={{
                  averageMmr: (n) => t("average_mmr", { n }),
                  substitute: t("substitute"),
                }}
              />
            </div>
          ))}
        </div>
      </details>
    </li>
  );
}
