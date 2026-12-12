import type { PlayTeam } from "@/application/pickem/play";
import type { PlayGroup } from "@/application/pickem/play-groups";
import { groupPickLines, type GroupPickLine, type GroupZone } from "@/domain/pickem/pickem-stage";
import type { Locale, Translate } from "@/ui/i18n";
import { classNames } from "@/ui/shared/lib/class-names";
import { TeamLogo } from "../live-bracket/TeamLogo";
import { zoneRows } from "./group-board-view";

interface ClosedGroupCardProps {
  group: PlayGroup;
  teams: Readonly<Record<string, PlayTeam>>;
  zones: readonly GroupZone[];
  locale: Locale;
  /** "public" en el directo: sin pronóstico propio y con el de la IA a la vista. */
  viewer: "player" | "public";
  /** La fase ya empezó: el directo lo dice aunque la IA no haya ordenado el grupo. */
  stageLocked: boolean;
  t: Translate;
}

const pointsLabel = (t: Translate, points: number) =>
  points === 1 ? t("point") : t("points", { n: points });

const sumPoints = (lines: readonly GroupPickLine[]) =>
  lines.reduce((sum, line) => sum + line.points, 0);

interface OrderListProps {
  lines: readonly GroupPickLine[];
  teams: Readonly<Record<string, PlayTeam>>;
  zones: readonly GroupZone[];
  /** Con el grupo terminado: dónde acabó cada equipo y sus puntos. */
  showResult: boolean;
  /** Sin posiciones cuando la lista no es un orden (los equipos de un grupo por jugar). */
  ranked?: boolean;
  t: Translate;
}

function OrderList({ lines, teams, zones, showResult, ranked = true, t }: OrderListProps) {
  const rows = zoneRows(lines.length, zones);
  return (
    <ol className="group-pick__list">
      {lines.map((line, index) => {
        const team = teams[line.teamId];
        const zone = rows[index].zone;
        return (
          <li
            key={line.teamId}
            className={classNames(
              "group-pick__row group-pick__row--static",
              !ranked && "group-pick__row--unranked",
            )}
            data-zone={zone ?? undefined}
          >
            {ranked && <span className="group-pick__position">{line.predicted}</span>}
            <TeamLogo team={team} />
            <span className="group-pick__name">
              {team?.name ?? "?"}
              {!showResult && zone && <span className="sr-only">, {t(`zones.${zone}`)}</span>}
            </span>
            {showResult && (
              <span className="group-pick__result">
                {line.actual && (
                  <span className="group-pick__actual">{t("actual", { n: line.actual })}</span>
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
  );
}

function finalLinesOf(group: PlayGroup): GroupPickLine[] {
  return (group.standings ?? []).map((teamId, index) => ({
    teamId,
    predicted: index + 1,
    actual: index + 1,
    points: 0,
  }));
}

function AiOrder({
  group,
  teams,
  zones,
  locale,
  open,
  t,
}: Omit<ClosedGroupCardProps, "viewer" | "stageLocked"> & { open: boolean }) {
  if (!group.ai) return null;
  const finished = group.standings !== null;
  const lines = groupPickLines(group.ai.order, group, zones);
  const total = group.ai.points ?? sumPoints(lines);
  return (
    <details className="group-pick__ai" open={open}>
      <summary className="group-pick__ai-summary">
        <span>{t("ai_order")}</span>
        {finished && <span className="group-pick__ai-points">{pointsLabel(t, total)}</span>}
      </summary>
      <p className="group-pick__ai-reason">{group.ai.reason[locale]}</p>
      <OrderList lines={lines} teams={teams} zones={zones} showResult={finished} t={t} />
    </details>
  );
}

/** En el directo: la tabla final cuando la hay (si no, los equipos) y el orden de la IA. */
function PublicGroupCard({
  group,
  teams,
  zones,
  locale,
  stageLocked,
  t,
}: Omit<ClosedGroupCardProps, "viewer">) {
  const finished = group.standings !== null;
  const lines = finished
    ? finalLinesOf(group)
    : group.teamIds.map((teamId, index) => ({
        teamId,
        predicted: index + 1,
        actual: null,
        points: 0,
      }));
  return (
    <article className="group-pick group-pick--closed" aria-labelledby={`group-${group.id}`}>
      <header className="group-pick__head">
        <h3 id={`group-${group.id}`} className="group-pick__title">
          {group.name}
        </h3>
        <p className="group-pick__status">
          {t(finished ? "status.finished" : stageLocked ? "status.playing" : "status.open")}
        </p>
      </header>
      <div>
        <h4 className="group-pick__caption">{t(finished ? "final" : "teams")}</h4>
        <OrderList
          lines={lines}
          teams={teams}
          zones={finished ? zones : []}
          showResult={false}
          ranked={finished}
          t={t}
        />
      </div>
      {group.ai ? (
        <AiOrder group={group} teams={teams} zones={zones} locale={locale} open t={t} />
      ) : (
        !stageLocked && <p className="group-pick__empty">{t("ai_hidden")}</p>
      )}
    </article>
  );
}

/** Un grupo cerrado: el pronóstico propio, el de la IA y, cuando termina, la tabla real. */
export function ClosedGroupCard({
  group,
  teams,
  zones,
  locale,
  viewer,
  stageLocked,
  t,
}: ClosedGroupCardProps) {
  if (viewer === "public") {
    return (
      <PublicGroupCard
        group={group}
        teams={teams}
        zones={zones}
        locale={locale}
        stageLocked={stageLocked}
        t={t}
      />
    );
  }
  const finished = group.standings !== null;
  const lines = group.pick ? groupPickLines(group.pick, group, zones) : [];
  const total = group.points ?? sumPoints(lines);
  const finalLines = finalLinesOf(group);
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
            <OrderList lines={lines} teams={teams} zones={zones} showResult={finished} t={t} />
          ) : (
            <p className="group-pick__empty">{t("no_pick")}</p>
          )}
        </div>

        {finished && (
          <div>
            <h4 className="group-pick__caption">{t("final")}</h4>
            <OrderList lines={finalLines} teams={teams} zones={zones} showResult={false} t={t} />
          </div>
        )}
      </div>

      {!finished && <p className="group-pick__empty">{t("waiting")}</p>}

      <AiOrder group={group} teams={teams} zones={zones} locale={locale} open={false} t={t} />
    </article>
  );
}
