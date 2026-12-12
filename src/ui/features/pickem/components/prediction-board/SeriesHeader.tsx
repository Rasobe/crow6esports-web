import type { PlaySeries } from "@/application/pickem/play";
import type { Translate } from "@/ui/i18n";
import { classNames } from "@/ui/shared/lib/class-names";

export type BadgeTone = "missing" | "done" | "unsaved" | "bad" | "neutral" | "live";

interface SeriesHeaderProps {
  series: PlaySeries;
  detail: string | null;
  badge: { tone: BadgeTone; label: string };
  tLive: Translate;
}

/** Cabecera de una tarjeta: qué serie es y, bien a la vista, cómo va tu predicción. */
export function SeriesHeader({ series, detail, badge, tLive }: SeriesHeaderProps) {
  const stage =
    series.side === "final"
      ? tLive("sides.final")
      : `${tLive(`sides.${series.side}`)} · ${tLive("round", { n: series.round })}`;
  // En el suizo, con qué balance llegan: se juega distinto un 2-0 que un 2-2
  const record = series.record ? ` · ${series.record.wins}-${series.record.losses}` : "";

  return (
    <div className="prediction__head">
      <p className="prediction__stage">
        {stage}
        {record} · Bo{series.bestOf}
        {detail && <span className="prediction__time">{detail}</span>}
      </p>
      <p className={classNames("prediction__badge", `prediction__badge--${badge.tone}`)}>
        {badge.label}
      </p>
    </div>
  );
}
