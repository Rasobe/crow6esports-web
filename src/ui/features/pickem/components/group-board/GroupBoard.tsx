import "@/ui/shared/components/button/button.scss";
import "./group-board.scss";
import type { PlayTeam } from "@/application/pickem/play";
import type { PlayGroupStage } from "@/application/pickem/play-groups";
import { ZONE_KEYS } from "@/domain/pickem/pickem-stage";
import { createMessageTranslator, type Locale, type Messages } from "@/ui/i18n";
import { formatTime } from "../prediction-board/format";
import { ClosedGroupCard } from "./ClosedGroupCard";
import { OpenGroupCard } from "./OpenGroupCard";

interface GroupBoardProps {
  stage: PlayGroupStage;
  teams: Readonly<Record<string, PlayTeam>>;
  locale: Locale;
  messages: Messages;
}

export function GroupBoard({ stage, teams, locale, messages }: GroupBoardProps) {
  const t = createMessageTranslator(messages, "play.groups");
  const usedZones = ZONE_KEYS.filter((key) => stage.zones.some((zone) => zone.key === key));
  const intro = stage.locked
    ? t("intro_locked")
    : stage.startsAt
      ? t("intro_open", { time: formatTime(locale, stage.startsAt) })
      : t("intro_open_no_time");

  return (
    <section className="group-board" aria-labelledby="group-board-title">
      <div className="group-board__head">
        <h2 id="group-board-title" className="group-board__title">
          {stage.name}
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

      <div className="group-board__grid">
        {stage.groups.map((group) =>
          stage.locked || group.standings ? (
            <ClosedGroupCard key={group.id} group={group} teams={teams} zones={stage.zones} t={t} />
          ) : (
            <OpenGroupCard key={group.id} group={group} teams={teams} zones={stage.zones} t={t} />
          ),
        )}
      </div>
    </section>
  );
}
