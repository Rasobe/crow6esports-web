import "@/ui/shared/components/button/button.scss";
import "./prediction-board.scss";
import { useState } from "react";
import type { PlaySeries, PlayTeam } from "@/application/pickem/play";
import { communityShare, isAgainstTheGrain, type CommunitySeries } from "@/domain/pickem/community";
import { isSeriesLocked, possibleScores } from "@/domain/pickem/pickem-series";
import type { PlayerPick } from "@/domain/pickem/player";
import type { SeriesPick } from "@/domain/pickem/scoring";
import { createMessageTranslator, type Locale, type Messages, type Translate } from "@/ui/i18n";
import { classNames } from "@/ui/shared/lib/class-names";

interface PredictionBoardProps {
  series: readonly PlaySeries[];
  teams: Readonly<Record<string, PlayTeam>>;
  picks: readonly PlayerPick[];
  community: Readonly<Record<string, CommunitySeries>>;
  aiPicks: Readonly<Record<string, SeriesPick>>;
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

/** Tú, la comunidad y la IA, uno debajo de otro, en una serie ya cerrada. */
function Comparison({
  series,
  teams,
  saved,
  community,
  aiPick,
  t,
}: {
  series: PlaySeries;
  teams: Readonly<Record<string, PlayTeam>>;
  saved: PlayerPick | undefined;
  community: CommunitySeries | undefined;
  aiPick: SeriesPick | undefined;
  t: Translate;
}) {
  const name = (id: string | null | undefined) => teams[id ?? ""]?.name ?? "?";
  const finished = series.status === "finished";
  const hit = (winnerId: string | undefined) =>
    finished && winnerId !== undefined ? winnerId === series.winnerId : null;
  const favourite = community
    ? [series.teamAId, series.teamBId].sort(
        (a, b) => communityShare(community, b) - communityShare(community, a),
      )[0]!
    : undefined;
  const rows = [
    {
      key: "you",
      label: t("compare.you"),
      value: saved ? `${name(saved.winnerId)} ${scoreText(saved)}` : t("compare.none"),
      hit: hit(saved?.winnerId),
    },
    {
      key: "community",
      label: t("compare.community"),
      value:
        community && favourite
          ? t("compare.community_value", {
              share: communityShare(community, favourite),
              team: name(favourite),
              n: community.total,
            })
          : t("compare.no_votes"),
      hit: hit(favourite),
    },
    {
      key: "ai",
      label: t("compare.ai"),
      value: aiPick ? `${name(aiPick.winnerId)} ${scoreText(aiPick)}` : t("compare.none"),
      hit: hit(aiPick?.winnerId),
    },
  ];

  return (
    <div className="prediction__outcome">
      {finished && series.scoreA !== null && series.scoreB !== null && (
        <p className="prediction__result">
          {t("result", {
            score: `${name(series.winnerId)} ${scoreText({ scoreA: series.scoreA, scoreB: series.scoreB })}`,
          })}
          {saved?.points !== null && saved?.points !== undefined && (
            <strong className="prediction__points">
              {" "}
              · {t(saved.points === 1 ? "point" : "points", { n: saved.points })}
            </strong>
          )}
        </p>
      )}
      <dl className="prediction__compare">
        {rows.map((row) => (
          <div key={row.key} className="prediction__compare-row">
            <dt>{row.label}</dt>
            <dd>
              {row.value}
              {row.hit !== null && (
                <span
                  className={classNames(
                    "prediction__verdict",
                    row.hit ? "prediction__verdict--hit" : "prediction__verdict--miss",
                  )}
                >
                  {row.hit ? t("compare.hit") : t("compare.miss")}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {saved && isAgainstTheGrain(community, saved.winnerId, series.winnerId) && (
        <p className="prediction__badge">{t("compare.against_the_grain")}</p>
      )}
    </div>
  );
}

function SeriesCard({
  series,
  teams,
  saved,
  community,
  aiPick,
  onSaved,
  locale,
  t,
  tLive,
}: {
  series: PlaySeries;
  teams: Readonly<Record<string, PlayTeam>>;
  saved: PlayerPick | undefined;
  community: CommunitySeries | undefined;
  aiPick: SeriesPick | undefined;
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
            <Comparison
              series={series}
              teams={teams}
              saved={saved}
              community={community}
              aiPick={aiPick}
              t={t}
            />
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

const STATUS_ORDER = { live: 0, finished: 1, pending: 2 } as const;

export function PredictionBoard({
  series,
  teams,
  picks,
  community,
  aiPicks,
  locale,
  messages,
}: PredictionBoardProps) {
  const t = createMessageTranslator(messages, "play.board");
  const tLive = createMessageTranslator(messages, "live");
  const [saved, setSaved] = useState(() => new Map(picks.map((pick) => [pick.seriesId, pick])));

  const onSaved = (pick: SeriesPick) =>
    setSaved((current) => new Map(current).set(pick.seriesId, { ...pick, points: null }));

  // Primero lo que aún se puede predecir, por hora; las cerradas, plegadas al final
  const now = new Date();
  const byStart = (a: PlaySeries, b: PlaySeries) =>
    (a.startsAt ?? "9999").localeCompare(b.startsAt ?? "9999");
  const open = series.filter((item) => !isSeriesLocked(item, now)).sort(byStart);
  const closed = series
    .filter((item) => isSeriesLocked(item, now))
    .sort(
      (a, b) =>
        STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.round - a.round || byStart(b, a),
    );

  const card = (item: PlaySeries) => (
    <SeriesCard
      key={item.id}
      series={item}
      teams={teams}
      saved={saved.get(item.id)}
      community={community[item.id]}
      aiPick={aiPicks[item.id]}
      onSaved={onSaved}
      locale={locale}
      t={t}
      tLive={tLive}
    />
  );

  return (
    <section className="prediction-board" aria-labelledby="prediction-board-title">
      <h2 id="prediction-board-title" className="prediction-board__title">
        {t("title")}
      </h2>
      {series.length === 0 ? (
        <p className="prediction-board__empty">{t("empty")}</p>
      ) : (
        <>
          {open.length > 0 ? (
            <ol className="prediction-board__list">{open.map(card)}</ol>
          ) : (
            <p className="prediction-board__empty">{t("none_open")}</p>
          )}
          {closed.length > 0 && (
            <details className="prediction-board__closed">
              <summary className="prediction-board__closed-title">
                {t("closed_title", { n: closed.length })}
              </summary>
              <ol className="prediction-board__list">{closed.map(card)}</ol>
            </details>
          )}
        </>
      )}
    </section>
  );
}
