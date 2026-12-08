import "@/ui/shared/components/button/button.scss";
import "./free-bracket.scss";
import { useEffect, useState } from "react";
import type { FreeModeTeam } from "@/application/pickem/free-mode";
import {
  freeChampion,
  freeRounds,
  type FreeBracket as FreeBracketData,
} from "@/domain/pickem/free-bracket";
import { createMessageTranslator, type Locale, type Messages, type Translate } from "@/ui/i18n";
import { classNames } from "@/ui/shared/lib/class-names";
import { useFreeBracket, type FreeMode } from "./use-free-bracket";

interface FreeBracketProps {
  eventSlug: string;
  eventName: string;
  teams: readonly FreeModeTeam[];
  initial: FreeBracketData | null;
  locale: Locale;
  messages: Messages;
}

const MODES: readonly FreeMode[] = ["seeded", "random", "manual"];

function Setup({
  state,
  teams,
  t,
}: {
  state: ReturnType<typeof useFreeBracket>;
  teams: readonly FreeModeTeam[];
  t: Translate;
}) {
  const nameOf = (seed: number) => teams.find((team) => team.seed === seed)?.name ?? "?";
  const taken = new Set(state.manual.filter((seed): seed is number => seed !== null));

  return (
    <form
      className="free-setup"
      onSubmit={(event) => {
        event.preventDefault();
        state.start();
      }}
    >
      <h2 className="free-setup__title">{t("setup.title")}</h2>

      <fieldset className="free-setup__group">
        <legend className="free-setup__legend">{t("setup.size")}</legend>
        <div className="free-setup__options">
          {state.sizes.map((size) => (
            <label
              key={size}
              className={classNames(
                "free-setup__option",
                state.size === size && "free-setup__option--active",
              )}
            >
              <input
                type="radio"
                name="size"
                checked={state.size === size}
                onChange={() => state.changeSize(size)}
              />
              {t("setup.size_option", { n: size })}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="free-setup__group">
        <legend className="free-setup__legend">{t("setup.mode")}</legend>
        <div className="free-setup__options">
          {MODES.map((mode) => (
            <label
              key={mode}
              className={classNames(
                "free-setup__option",
                state.mode === mode && "free-setup__option--active",
              )}
            >
              <input
                type="radio"
                name="mode"
                checked={state.mode === mode}
                onChange={() => state.setMode(mode)}
              />
              {t(`setup.modes.${mode}`)}
            </label>
          ))}
        </div>
        <p className="free-setup__help">{t(`setup.mode_help.${state.mode}`)}</p>
      </fieldset>

      {state.mode === "manual" && (
        <ol className="free-setup__matches">
          {Array.from({ length: state.size / 2 }, (_, match) => (
            <li key={match} className="free-setup__match">
              <span className="free-setup__match-label">{t("setup.match", { n: match + 1 })}</span>
              {[0, 1].map((side) => {
                const slot = match * 2 + side;
                const value = state.manual[slot];
                return (
                  <select
                    key={side}
                    className="free-setup__select"
                    aria-label={t("setup.slot", { slot: side === 0 ? "A" : "B", n: match + 1 })}
                    value={value ?? ""}
                    onChange={(event) =>
                      state.placeManual(
                        slot,
                        event.target.value ? Number(event.target.value) : null,
                      )
                    }
                  >
                    <option value="">{t("setup.choose")}</option>
                    {teams.map((team) => (
                      <option
                        key={team.seed}
                        value={team.seed}
                        disabled={taken.has(team.seed) && team.seed !== value}
                      >
                        {team.seed}. {nameOf(team.seed)}
                      </option>
                    ))}
                  </select>
                );
              })}
            </li>
          ))}
        </ol>
      )}

      {state.mode === "manual" && !state.manualReady && (
        <p className="free-setup__help">{t("setup.missing")}</p>
      )}

      <button
        type="submit"
        className="btn btn--primary btn--md"
        disabled={state.mode === "manual" && !state.manualReady}
      >
        {t("setup.start")}
      </button>
    </form>
  );
}

function Share({
  state,
  eventName,
  championName,
  locale,
  t,
}: {
  state: ReturnType<typeof useFreeBracket>;
  eventName: string;
  championName: string | null;
  locale: Locale;
  t: Translate;
}) {
  const [copied, setCopied] = useState(false);
  // Solo existe en el navegador (y no en todos): se decide tras cargar para no romper la hidratación
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare("share" in navigator), []);

  const shareUrl = () => `${window.location.origin}${window.location.pathname}?${state.query}`;
  const text = t("share.x_text", { event: eventName, champion: championName ?? "?" });
  const imageUrl = `/api/pickem/free-image?${state.query}&l=${locale}`;

  const copy = async () => {
    await navigator.clipboard.writeText(shareUrl());
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  const postOnX = () => {
    const intent = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl())}`;
    window.open(intent, "_blank", "noopener,noreferrer");
  };

  return (
    <section className="free-share" aria-labelledby="free-share-title">
      <h2 id="free-share-title" className="free-share__title">
        {t("share.title")}
      </h2>
      <p className="free-share__hint">{t("share.hint")}</p>
      <div className="free-share__actions">
        {canShare && (
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => void navigator.share({ title: eventName, text, url: shareUrl() })}
          >
            {t("share.native")}
          </button>
        )}
        <button type="button" className="btn btn--outline btn--sm" onClick={postOnX}>
          {t("share.x")}
        </button>
        <a className="btn btn--outline btn--sm" href={imageUrl} download="crow6-pickem.png">
          {t("share.download")}
        </a>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => void copy()}>
          {copied ? t("share.copied") : t("share.copy")}
        </button>
        <button type="button" className="btn btn--ghost btn--sm" onClick={state.restart}>
          {t("share.restart")}
        </button>
      </div>
      <p className="free-share__status" role="status">
        {copied ? t("share.copied") : ""}
      </p>
    </section>
  );
}

export function FreeBracket({
  eventSlug,
  eventName,
  teams,
  initial,
  locale,
  messages,
}: FreeBracketProps) {
  const t = createMessageTranslator(messages, "free");
  const state = useFreeBracket({ eventSlug, seeds: teams.map((team) => team.seed), initial });
  const nameOf = (seed: number | null) =>
    seed === null ? null : (teams.find((team) => team.seed === seed)?.name ?? "?");

  if (!state.bracket) return <Setup state={state} teams={teams} t={t} />;

  const rounds = freeRounds(state.bracket);
  const champion = nameOf(freeChampion(state.bracket));

  return (
    <div className="free-bracket">
      <h2 className="free-bracket__sr">{t("bracket.bracket_label")}</h2>
      <p className="free-bracket__hint">{t("bracket.hint")}</p>
      <div
        className="free-bracket__scroller"
        tabIndex={0}
        role="region"
        aria-label={t("bracket.bracket_label")}
      >
        <ol className="free-bracket__rounds">
          {rounds.map((matches) => (
            <li key={matches[0]!.index} className="free-bracket__round">
              <h3 className="free-bracket__round-title">{t(`bracket.rounds.${matches.length}`)}</h3>
              <ol className="free-bracket__matches">
                {matches.map((match) => (
                  <li key={match.index} className="free-match">
                    {[match.a, match.b].map((seed, side) => {
                      const name = nameOf(seed);
                      const won = seed !== null && match.winner === seed;
                      const lost = match.winner !== null && !won;
                      return (
                        <button
                          key={side}
                          type="button"
                          className={classNames(
                            "free-match__team",
                            won && "free-match__team--winner",
                            lost && "free-match__team--loser",
                          )}
                          disabled={seed === null || match.a === null || match.b === null}
                          aria-pressed={won}
                          onClick={() => seed !== null && state.pick(match.index, seed)}
                        >
                          <span className="free-match__seed" aria-hidden="true">
                            {seed ?? ""}
                          </span>
                          <span className="free-match__name">{name ?? t("bracket.tbd")}</span>
                        </button>
                      );
                    })}
                  </li>
                ))}
              </ol>
            </li>
          ))}
          <li className="free-bracket__round free-bracket__round--champion">
            <h3 className="free-bracket__round-title">{t("bracket.champion")}</h3>
            <div
              className={classNames("free-champion", champion && "free-champion--crowned")}
              aria-live="polite"
            >
              {champion ?? t("bracket.champion_waiting")}
            </div>
          </li>
        </ol>
      </div>
      <Share state={state} eventName={eventName} championName={champion} locale={locale} t={t} />
    </div>
  );
}
