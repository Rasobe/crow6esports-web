import type { PlayTeam } from "@/application/pickem/play";
import type { PlayGroup } from "@/application/pickem/play-groups";
import { groupPickLines, type GroupZone } from "@/domain/pickem/pickem-stage";
import type { Translate } from "@/ui/i18n";
import { classNames } from "@/ui/shared/lib/class-names";
import { TeamLogo } from "../live-bracket/TeamLogo";
import { zoneRows } from "./group-board-view";

interface ClosedGroupCardProps {
  group: PlayGroup;
  teams: Readonly<Record<string, PlayTeam>>;
  zones: readonly GroupZone[];
  t: Translate;
}

const pointsLabel = (t: Translate, points: number) =>
  points === 1 ? t("point") : t("points", { n: points });

/** Un grupo cerrado: el pronóstico propio y, cuando termina, la tabla real con los puntos. */
export function ClosedGroupCard({ group, teams, zones, t }: ClosedGroupCardProps) {
  const lines = group.pick ? groupPickLines(group.pick, group, zones) : [];
  const finished = group.standings !== null;
  const total = group.points ?? lines.reduce((sum, line) => sum + line.points, 0);
  const pickRows = zoneRows(lines.length, zones);
  const realRows = zoneRows(group.standings?.length ?? 0, zones);

  return (
    <article className="group-pick group-pick--closed" aria-labelledby={`group-${group.id}`}>
      <header className="group-pick__head">
        <h3 id={`group-${group.id}`} className="group-pick__title">
          {group.name}
        </h3>
        <p
          className={classNames(
            "group-pick__status",
            finished && group.pick ? "group-pick__status--points" : "group-pick__status--locked",
          )}
        >
          {finished && group.pick ? pointsLabel(t, total) : t("status.locked")}
        </p>
      </header>

      <div className={classNames("group-pick__columns", finished && "group-pick__columns--two")}>
        <div>
          <h4 className="group-pick__caption">{t("your_order")}</h4>
          {group.pick ? (
            <ol className="group-pick__list">
              {lines.map((line, index) => {
                const team = teams[line.teamId];
                const zone = pickRows[index].zone;
                return (
                  <li
                    key={line.teamId}
                    className="group-pick__row group-pick__row--static"
                    data-zone={zone ?? undefined}
                  >
                    <span className="group-pick__position">{line.predicted}</span>
                    <TeamLogo team={team} />
                    <span className="group-pick__name">{team?.name ?? "?"}</span>
                    {finished && (
                      <span className="group-pick__result">
                        {line.actual && (
                          <span className="group-pick__actual">
                            {t("actual", { n: line.actual })}
                          </span>
                        )}
                        <span
                          className={classNames(
                            "group-pick__earned",
                            line.points === 0 && "group-pick__earned--none",
                          )}
                        >
                          +{line.points}
                        </span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="group-pick__empty">{t("no_pick")}</p>
          )}
        </div>

        {finished && group.standings && (
          <div>
            <h4 className="group-pick__caption">{t("final")}</h4>
            <ol className="group-pick__list">
              {group.standings.map((teamId, index) => {
                const team = teams[teamId];
                const zone = realRows[index].zone;
                return (
                  <li
                    key={teamId}
                    className="group-pick__row group-pick__row--static"
                    data-zone={zone ?? undefined}
                  >
                    <span className="group-pick__position">{index + 1}</span>
                    <TeamLogo team={team} />
                    <span className="group-pick__name">
                      {team?.name ?? "?"}
                      {zone && <span className="sr-only">, {t(`zones.${zone}`)}</span>}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>

      {!finished && <p className="group-pick__empty">{t("waiting")}</p>}
    </article>
  );
}
