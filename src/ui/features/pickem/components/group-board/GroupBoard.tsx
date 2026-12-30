import "@/ui/shared/components/button/button.scss";
import "./group-board.scss";
import type { PlayTeam } from "@/application/pickem/play";
import type { PlayGroupStage } from "@/application/pickem/play-groups";
import { hasFinalStandings, ZONE_KEYS } from "@/domain/pickem/pickem-stage";
import { createMessageTranslator, type Locale, type Messages, type Translate } from "@/ui/i18n";
import { classNames } from "@/ui/shared/lib/class-names";
import { formatTime } from "../prediction-board/format";
import { ClosedGroupCard } from "./ClosedGroupCard";
import { OpenGroupCard } from "./OpenGroupCard";

interface GroupBoardProps {
  stage: PlayGroupStage;
  /** "live" en el directo público: solo lectura, sin JavaScript. */
  mode?: "play" | "live";
  teams: Readonly<Record<string, PlayTeam>>;
  locale: Locale;
  messages: Messages;
}

/** Textos que en una liga cambian: hay una tabla, no varios grupos. */
const LEAGUE_KEYS = new Set([
  "intro_open",
  "intro_open_no_time",
  "intro_locked",
  "intro_finished",
  "live_intro_open",
  "live_intro_open_no_time",
  "live_intro_locked",
  "zones.direct",
  "no_pick",
  "ai_hidden",
  "errors.locked",
]);

export function GroupBoard({ stage, mode = "play", teams, locale, messages }: GroupBoardProps) {
  const translate = createMessageTranslator(messages, "play.groups");
  const t: Translate = (key, values) =>
    translate(stage.league && LEAGUE_KEYS.has(key) ? `league.${key}` : key, values);
  const groups = stage.league
    ? stage.groups.map((group) => ({ ...group, name: t("league.table") }))
    : stage.groups;
  const usedZones = ZONE_KEYS.filter((key) => stage.zones.some((zone) => zone.key === key));
  const live = mode === "live";
  const finished = hasFinalStandings(stage.groups);
  const intro = finished
    ? t("intro_finished")
    : stage.locked
      ? t(live ? "live_intro_locked" : "intro_locked")
      : stage.startsAt
        ? t(live ? "live_intro_open" : "intro_open", { time: formatTime(locale, stage.startsAt) })
        : t(live ? "live_intro_open_no_time" : "intro_open_no_time");

  return (
    <section className="group-board" aria-labelledby="group-board-title">
      <div className="group-board__head">
        <h2 id="group-board-title" className="group-board__title">
          {stage.league ? t("league.title") : stage.name}
        </h2>
        <p className="group-board__intro">{intro}</p>
        <p className="group-board__scoring">{t("scoring")}</p>
        {usedZones.length > 0 && (
          <ul className="group-board__legend" aria-label={t("legend")}>
            {usedZones.map((key) => (
              <li key={key} className="group-board__legend-item" data-zone={key}>
                {t(`zones.${key}`)}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={classNames("group-board__grid", stage.league && "group-board__grid--league")}>
        {groups.map((group) =>
          live || stage.locked || group.standings ? (
            <ClosedGroupCard
              key={group.id}
              group={group}
              teams={teams}
              zones={stage.zones}
              locale={locale}
              viewer={live ? "public" : "player"}
              stageLocked={stage.locked}
              t={t}
            />
          ) : (
            <OpenGroupCard key={group.id} group={group} teams={teams} zones={stage.zones} t={t} />
          ),
        )}
      </div>
    </section>
  );
}
