import "@/ui/shared/components/button/button.scss";
import "./prediction-board.scss";
import { useState } from "react";
import type { PlaySeries, PlayTeam } from "@/application/pickem/play";
import type { CommunitySeries } from "@/domain/pickem/community";
import type { PlayerPick } from "@/domain/pickem/player";
import type { SeriesPick } from "@/domain/pickem/scoring";
import { createMessageTranslator, type Locale, type Messages } from "@/ui/i18n";
import { classNames } from "@/ui/shared/lib/class-names";
import { pickState, splitBoard } from "./board-view";
import { ClosedSeriesCard } from "./ClosedSeriesCard";
import { OpenSeriesCard } from "./OpenSeriesCard";

interface PredictionBoardProps {
  series: readonly PlaySeries[];
  teams: Readonly<Record<string, PlayTeam>>;
  picks: readonly PlayerPick[];
  community: Readonly<Record<string, CommunitySeries>>;
  aiPicks: Readonly<Record<string, SeriesPick>>;
  locale: Locale;
  messages: Messages;
}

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
  // Se ordena una sola vez: que al guardar una tarjeta no salte de sitio
  const [{ open, closed }] = useState(() => splitBoard(series, saved, new Date()));

  const onSaved = (pick: SeriesPick) =>
    setSaved((current) => new Map(current).set(pick.seriesId, { ...pick, points: null }));

  const missing = open.filter((item) => !saved.has(item.id)).length;
  const progress =
    missing === 0
      ? t("progress.done")
      : t(missing === 1 ? "progress.one" : "progress.many", { n: missing });

  return (
    <section className="prediction-board" aria-labelledby="prediction-board-title">
      <h2 id="prediction-board-title" className="prediction-board__title">
        {t("title")}
      </h2>

      {series.length === 0 && <p className="prediction-board__empty">{t("empty")}</p>}

      {open.length > 0 && (
        <>
          <div
            className={classNames(
              "prediction-board__progress",
              missing === 0 && "prediction-board__progress--done",
            )}
          >
            <p className="prediction-board__progress-text" aria-live="polite">
              {progress}
            </p>
            <p className="prediction-board__progress-count">
              {t("progress.count", { done: open.length - missing, total: open.length })}
            </p>
            <div className="prediction-board__bar" aria-hidden="true">
              {open.map((item, index) => (
                <span
                  key={item.id}
                  className={classNames(
                    "prediction-board__step",
                    index < open.length - missing && "prediction-board__step--done",
                  )}
                />
              ))}
            </div>
          </div>

          <ol className="prediction-board__list">
            {open.map((item) => (
              <OpenSeriesCard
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
        </>
      )}

      {closed.length > 0 && (
        <>
          <h3 className="prediction-board__subtitle">{t("closed_title")}</h3>
          <ol className="prediction-board__list prediction-board__list--closed">
            {closed.map((item) => (
              <ClosedSeriesCard
                key={item.id}
                series={item}
                teams={teams}
                saved={saved.get(item.id)}
                state={pickState(item, saved.get(item.id), new Date())}
                community={community[item.id]}
                aiPick={aiPicks[item.id]}
                t={t}
                tLive={tLive}
              />
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
