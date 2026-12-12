import "./swiss-board.scss";
import type {
  LiveBracket,
  LiveRound,
  LiveSeries,
  LiveSwiss,
} from "@/application/pickem/live-bracket";
import type { Locale, Translate } from "@/ui/i18n";
import { MatchCard } from "./MatchCard";
import { TeamLogo } from "./TeamLogo";

interface SwissBoardProps {
  bracket: LiveBracket;
  rounds: readonly LiveRound[];
  locale: Locale;
  t: Translate;
  onOpen: (seriesId: string) => void;
}

interface Pool {
  key: string;
  label: string;
  series: LiveSeries[];
}

/** Las series de una ronda agrupadas por el balance con el que llegan, del mejor al peor. */
function poolsOf(round: LiveRound): Pool[] {
  const pools = new Map<string, Pool & { wins: number; losses: number }>();
  for (const series of round.series) {
    const wins = series.record?.wins ?? 0;
    const losses = series.record?.losses ?? 0;
    const key = `${wins}-${losses}`;
    const pool = pools.get(key) ?? { key, label: key, wins, losses, series: [] };
    pool.series.push(series);
    pools.set(key, pool);
  }
  return [...pools.values()].sort((a, b) => b.wins - a.wins || a.losses - b.losses);
}

function SwissTable({
  swiss,
  bracket,
  t,
}: {
  swiss: LiveSwiss;
  bracket: LiveBracket;
  t: Translate;
}) {
  return (
    <div className="swiss-board__table-wrap">
      <table className="swiss-board__table">
        <caption className="swiss-board__caption">
          {t("swiss_rules", { wins: swiss.rules.wins, losses: swiss.rules.losses })}
        </caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="match__sr">{t("swiss_position")}</span>
            </th>
            <th scope="col">{t("swiss_team")}</th>
            <th scope="col">{t("swiss_record")}</th>
            <th scope="col" className="swiss-board__diff">
              <abbr title={t("swiss_diff_long")}>{t("swiss_diff")}</abbr>
            </th>
          </tr>
        </thead>
        <tbody>
          {swiss.standings.map((record, index) => {
            const team = bracket.teams[record.teamId];
            return (
              <tr key={record.teamId} className="swiss-board__row" data-status={record.status}>
                <td className="swiss-board__position">{index + 1}</td>
                <th scope="row" className="swiss-board__team">
                  <TeamLogo team={team} />
                  <span className="swiss-board__name">{team?.name ?? "?"}</span>
                  {record.status !== "alive" && (
                    <span className="swiss-board__status">{t(`swiss_${record.status}`)}</span>
                  )}
                </th>
                <td className="swiss-board__record">
                  {record.wins}-{record.losses}
                </td>
                <td className="swiss-board__diff">
                  {record.gameDiff > 0 ? `+${record.gameDiff}` : record.gameDiff}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** El suizo en directo: la tabla de balances y cada ronda con sus series agrupadas por balance. */
export function SwissBoard({ bracket, rounds, locale, t, onOpen }: SwissBoardProps) {
  return (
    <section className="live-bracket__side swiss-board" aria-labelledby="bracket-swiss">
      <h2 className="live-bracket__side-title" id="bracket-swiss">
        {t("sides.swiss")}
      </h2>
      {bracket.swiss && <SwissTable swiss={bracket.swiss} bracket={bracket} t={t} />}
      <div
        className="live-bracket__scroller"
        tabIndex={0}
        role="region"
        aria-label={t("scroll", { side: t("sides.swiss") })}
      >
        <ol className="live-bracket__rounds">
          {rounds.map((round) => (
            <li className="live-bracket__round swiss-board__round" key={round.round}>
              <h3 className="live-bracket__round-title">{t("round", { n: round.round })}</h3>
              {poolsOf(round).map((pool) => (
                <div className="swiss-board__pool" key={pool.key}>
                  <h4 className="swiss-board__pool-title">{pool.label}</h4>
                  <ol className="live-bracket__matches">
                    {pool.series.map((series) => (
                      <MatchCard
                        key={series.id}
                        series={series}
                        teams={bracket.teams}
                        locale={locale}
                        t={t}
                        onOpen={onOpen}
                      />
                    ))}
                  </ol>
                </div>
              ))}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
