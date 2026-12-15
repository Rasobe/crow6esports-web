import type { PlaySeries, PlayTeam } from "@/application/pickem/play";
import { communityShare, isAgainstTheGrain, type CommunitySeries } from "@/domain/pickem/community";
import type { PlayerPick } from "@/domain/pickem/player";
import type { SeriesPick } from "@/domain/pickem/scoring";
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
  community?: CommunitySeries;
  aiPick?: SeriesPick;
  t: Translate;
  tLive: Translate;
}

/** Lo que votó la comunidad y lo que dijo la IA, debajo del resultado. */
function Comparison({
  series,
  teams,
  saved,
  community,
  aiPick,
  t,
}: Pick<ClosedSeriesCardProps, "series" | "teams" | "saved" | "community" | "aiPick" | "t">) {
  const name = (id: string) => teams[id]?.name ?? "?";
  const favourite = community
    ? [series.teamAId, series.teamBId].sort(
        (a, b) => communityShare(community, b) - communityShare(community, a),
      )[0]!
    : undefined;
  const verdict = (winnerId: string | undefined) =>
    series.status === "finished" && winnerId
      ? winnerId === series.winnerId
        ? ` · ${t("compare.hit")}`
        : ` · ${t("compare.miss")}`
      : "";

  return (
    <div className="prediction__compare">
      <p className="prediction__compare-row">
        <span className="prediction__compare-label">{t("compare.community")}</span>
        {community && favourite
          ? `${t(
              community.total === 1 ? "compare.community_value_one" : "compare.community_value",
              {
                share: communityShare(community, favourite),
                team: name(favourite),
                n: community.total,
              },
            )}${verdict(favourite)}`
          : t("compare.no_votes")}
      </p>
      <p className="prediction__compare-row prediction__compare-row--ai">
        <span className="prediction__compare-label">{t("compare.ai")}</span>
        {aiPick
          ? `${name(aiPick.winnerId)} ${scoreText(aiPick)}${verdict(aiPick.winnerId)}`
          : t("compare.none")}
      </p>
      {saved && isAgainstTheGrain(community, saved.winnerId, series.winnerId) && (
        <p className="prediction__badge">{t("compare.against_the_grain")}</p>
      )}
    </div>
  );
}

const TONES: Partial<Record<PickState, BadgeTone>> = { hit: "done", miss: "bad" };

/** Una serie que ya no admite cambios: el marcador, lo que dijiste y los puntos que te dio. */
export function ClosedSeriesCard({
  series,
  teams,
  saved,
  state,
  community,
  aiPick,
  t,
  tLive,
}: ClosedSeriesCardProps) {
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
      <Comparison
        series={series}
        teams={teams}
        saved={saved}
        community={community}
        aiPick={aiPick}
        t={t}
      />
    </li>
  );
}
