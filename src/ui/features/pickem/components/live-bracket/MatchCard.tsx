import type { LiveSeries, LiveTeam } from "@/application/pickem/live-bracket";
import type { SeriesSlot } from "@/domain/pickem/pickem-series";
import type { Locale, Translate } from "@/ui/i18n";
import { classNames } from "@/ui/shared/lib/class-names";

interface MatchCardProps {
  series: LiveSeries;
  teams: Readonly<Record<string, LiveTeam>>;
  locale: Locale;
  t: Translate;
}

const ZONE = "Europe/Madrid";

function formatStart(locale: Locale, iso: string): string {
  // Siempre en hora peninsular: así coincide el HTML del servidor con el del navegador
  return new Intl.DateTimeFormat(locale, {
    timeZone: ZONE,
    weekday: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(iso));
}

function metaLabel(series: LiveSeries, locale: Locale, t: Translate): string {
  if (series.status === "live") return t("series_live");
  if (series.status === "finished") return t("series_finished");
  return series.startsAt ? formatStart(locale, series.startsAt) : t("series_pending");
}

export function MatchCard({ series, teams, locale, t }: MatchCardProps) {
  const showScore = series.status !== "pending";
  const bothReal =
    !series.slots.a.ghost &&
    !series.slots.b.ghost &&
    Boolean(series.slots.a.teamId && series.slots.b.teamId);
  const aiTeam = series.ai ? teams[series.ai.winnerId] : undefined;
  // La IA predijo el cuadro entero antes de empezar: su elegido puede haber caído en otra serie
  const aiTeamPlays =
    series.ai?.winnerId === series.slots.a.teamId || series.ai?.winnerId === series.slots.b.teamId;

  const row = (slot: SeriesSlot) => {
    const view = series.slots[slot];
    const team = view.teamId ? teams[view.teamId] : undefined;
    const score = slot === "a" ? series.scoreA : series.scoreB;
    const isWinner = Boolean(series.winnerId) && series.winnerId === view.teamId;
    const isLoser = Boolean(series.winnerId) && !isWinner && Boolean(view.teamId);

    return (
      <div
        className={classNames(
          "match__team",
          view.ghost && "match__team--ghost",
          !team && "match__team--tbd",
          isWinner && "match__team--winner",
          isLoser && "match__team--loser",
        )}
      >
        <span className="match__seed" aria-hidden="true">
          {team?.seed ?? ""}
        </span>
        <span className="match__name">
          {team?.name ?? t("tbd")}
          {view.ghost && (
            <>
              <span className="match__ghost-tag" aria-hidden="true">
                {t("ai_tag")}
              </span>
              <span className="match__sr">{t("ghost")}</span>
            </>
          )}
        </span>
        <span className="match__score">{showScore ? (score ?? "-") : ""}</span>
      </div>
    );
  };

  return (
    <li
      className={classNames("match", `match--${series.status}`)}
      aria-label={series.status === "live" ? t("series_live") : undefined}
    >
      <p className="match__meta">
        <span className={classNames(series.status === "live" && "match__live")}>
          {metaLabel(series, locale, t)}
        </span>
        <span>Bo{series.bestOf}</span>
      </p>
      {row("a")}
      {row("b")}
      {series.ai && series.status === "pending" && bothReal && aiTeam && (
        <p className="match__ai" title={aiTeamPlays ? series.ai.reason[locale] : undefined}>
          {aiTeamPlays ? (
            <>
              {t("ai_pick", {
                team: aiTeam.name,
                score: `${Math.max(series.ai.scoreA, series.ai.scoreB)}-${Math.min(series.ai.scoreA, series.ai.scoreB)}`,
              })}
              <span className="match__ai-confidence">
                {t("ai_confidence", { n: series.ai.confidence })}
              </span>
            </>
          ) : (
            t("ai_absent", { team: aiTeam.name })
          )}
        </p>
      )}
      {series.aiHit !== null && (
        <p
          className={classNames(
            "match__verdict",
            series.aiHit ? "match__verdict--hit" : "match__verdict--miss",
          )}
        >
          {t(series.aiHit ? "ai_hit" : "ai_miss")}
        </p>
      )}
    </li>
  );
}
