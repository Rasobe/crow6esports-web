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

  return (
    <div className="prediction__head">
      <p className="prediction__stage">
        {stage} · Bo{series.bestOf}
        {detail && <span className="prediction__time">{detail}</span>}
      </p>
      <p className={classNames("prediction__badge", `prediction__badge--${badge.tone}`)}>
        {badge.label}
      </p>
    </div>
  );
}
