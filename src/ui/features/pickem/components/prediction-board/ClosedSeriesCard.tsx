import type { PlaySeries, PlayTeam } from "@/application/pickem/play";
import type { PlayerPick } from "@/domain/pickem/player";
import type { Translate } from "@/ui/i18n";
import { classNames } from "@/ui/shared/lib/class-names";
import { TeamLogo } from "../live-bracket/TeamLogo";
import type { PickState } from "./board-view";
import { scoreText } from "./format";
import { SeriesHeader, type BadgeTone } from "./SeriesHeader";

interface ClosedSeriesCardProps {
  series: PlaySeries;
  teams: Readonly<Record<string, PlayTeam>>;
  saved: PlayerPick | undefined;
  state: PickState;
  t: Translate;
  tLive: Translate;
}

const TONES: Partial<Record<PickState, BadgeTone>> = { hit: "done", miss: "bad" };

/** Una serie que ya no admite cambios: el marcador, lo que dijiste y los puntos que te dio. */
export function ClosedSeriesCard({ series, teams, saved, state, t, tLive }: ClosedSeriesCardProps) {
  const rows = [
    { team: teams[series.teamAId], score: series.scoreA },
    { team: teams[series.teamBId], score: series.scoreB },
  ];
  const points = saved?.points;
  const label =
    state === "hit" && points
      ? `${t("badge.hit")} · ${t(points === 1 ? "point" : "points", { n: points })}`
      : t(`badge.${state}`);

  return (
    <li className={classNames("prediction", `prediction--${state}`)}>
      <SeriesHeader
        series={series}
        detail={series.status === "live" ? t("live") : null}
        badge={{ tone: TONES[state] ?? "neutral", label }}
        tLive={tLive}
      />
      <ul className="prediction__result">
        {rows.map(({ team, score }) =>
          team ? (
            <li
              key={team.id}
              className={classNames(
                "prediction__line",
                series.winnerId !== null && series.winnerId !== team.id && "prediction__line--out",
              )}
            >
              <TeamLogo team={team} />
              <span className="prediction__name">{team.name}</span>
              {saved?.winnerId === team.id && (
                <span className="prediction__mine">
                  {t("your_pick", { score: scoreText(saved) })}
                </span>
              )}
              <span className="prediction__final">{score ?? "–"}</span>
            </li>
          ) : null,
        )}
      </ul>
    </li>
  );
}
