import type { LiveSeries, LiveTeam } from "@/application/pickem/live-bracket";
import type { SeriesSlot } from "@/domain/pickem/pickem-series";
import type { Locale, Translate } from "@/ui/i18n";
import { classNames } from "@/ui/shared/lib/class-names";
import { aiPickInSeries, statusLabel } from "./match-view";
import { TeamLogo } from "./TeamLogo";

interface MatchCardProps {
  series: LiveSeries;
  teams: Readonly<Record<string, LiveTeam>>;
  locale: Locale;
  t: Translate;
  onOpen: (seriesId: string) => void;
}

export function MatchCard({ series, teams, locale, t, onOpen }: MatchCardProps) {
  const showScore = series.status !== "pending";
  const { a, b } = series.slots;
  // El chip de la IA solo cuando la serie ya tiene rivales reales y aún no se ha jugado
  const aiPick =
    series.status === "pending" && !a.ghost && !b.ghost && a.teamId && b.teamId
      ? aiPickInSeries(series)
      : null;

  const row = (slot: SeriesSlot) => {
    const view = series.slots[slot];
    const team = view.teamId ? teams[view.teamId] : undefined;
    const score = slot === "a" ? series.scoreA : series.scoreB;
    const isWinner = Boolean(series.winnerId) && series.winnerId === view.teamId;
    const isLoser = Boolean(series.winnerId) && !isWinner && Boolean(view.teamId);

    return (
      <span
        className={classNames(
          "match__team",
          view.ghost && "match__team--ghost",
          !team && "match__team--tbd",
          isWinner && "match__team--winner",
          isLoser && "match__team--loser",
          team?.tag && !team.logoUrl && "match__team--tag-only",
        )}
      >
        <TeamLogo team={team} />
        {team?.tag ? (
          <span className="match__name">
            <span className="match__full">{team.name}</span>
            <span className="match__short" aria-hidden="true">
              {team.tag}
            </span>
          </span>
        ) : (
          <span className="match__name">{team?.name ?? t("tbd")}</span>
        )}
        {view.ghost && <span className="match__sr">{t("ghost")}</span>}
        {(view.ghost || (aiPick && aiPick === view.teamId)) && (
          <span
            className={classNames("match__chip", view.ghost && "match__chip--ghost")}
            title={view.ghost ? t("ghost") : t("ai_favourite")}
          >
            {t("ai_tag")}
            {!view.ghost && <span className="match__sr">{t("ai_favourite")}</span>}
          </span>
        )}
        <span className="match__score">{showScore ? (score ?? "-") : ""}</span>
      </span>
    );
  };

  const content = (
    <>
      <span className="match__meta">
        <span className={classNames(series.status === "live" && "match__live")}>
          {statusLabel(series, locale, t)}
        </span>
        {series.aiHit === null ? (
          <span>Bo{series.bestOf}</span>
        ) : (
          <span
            className={classNames(
              "match__verdict",
              series.aiHit ? "match__verdict--hit" : "match__verdict--miss",
            )}
            title={t(series.aiHit ? "ai_hit" : "ai_miss")}
          >
            <span aria-hidden="true">
              {t("ai_tag")} {series.aiHit ? "✓" : "✕"}
            </span>
            <span className="match__sr">{t(series.aiHit ? "ai_hit" : "ai_miss")}</span>
          </span>
        )}
      </span>
      {row("a")}
      {row("b")}
    </>
  );

  const className = classNames("match", `match--${series.status}`);

  return (
    <li className="live-bracket__slot">
      {a.teamId || b.teamId ? (
        <button
          type="button"
          className={classNames(className, "match--clickable")}
          aria-haspopup="dialog"
          onClick={() => onOpen(series.id)}
        >
          {content}
          <span className="match__sr">{t("details")}</span>
        </button>
      ) : (
        <div className={className}>{content}</div>
      )}
    </li>
  );
}
