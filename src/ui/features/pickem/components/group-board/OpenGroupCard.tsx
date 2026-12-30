import { useEffect, useRef, useState, type DragEvent } from "react";
import type { PlayTeam } from "@/application/pickem/play";
import type { PlayGroup } from "@/application/pickem/play-groups";
import type { GroupZone } from "@/domain/pickem/pickem-stage";
import type { Translate } from "@/ui/i18n";
import { classNames } from "@/ui/shared/lib/class-names";
import { TeamLogo } from "../live-bracket/TeamLogo";
import { createGroupSaver, type SaveResult, type SaveState } from "./group-saver";
import { moveTeam, zoneRows } from "./group-board-view";

interface OpenGroupCardProps {
  group: PlayGroup;
  teams: Readonly<Record<string, PlayTeam>>;
  zones: readonly GroupZone[];
  t: Translate;
}

const SAVE_DELAY_MS = 700;

async function sendOrder(groupId: string, order: readonly string[]): Promise<SaveResult> {
  try {
    const response = await fetch("/api/pickem/group-predictions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ groupId, order }),
      // Llega aunque la persona cambie de página mientras se envía
      keepalive: true,
    });
    if (response.ok) return { ok: true };
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    return { ok: false, code: body.error ?? "failed" };
  } catch {
    return { ok: false, code: "failed" };
  }
}

function Chevron({ up }: { up: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        d={up ? "M3 10l5-5 5 5" : "M3 6l5 5 5-5"}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
    </svg>
  );
}

/** Un grupo que aún se puede ordenar: flechas o arrastrar, y se guarda solo al soltar. */
export function OpenGroupCard({ group, teams, zones, t }: OpenGroupCardProps) {
  const [order, setOrder] = useState<string[]>(group.pick ?? group.teamIds);
  const [status, setStatus] = useState<SaveState>(
    group.pick ? { kind: "saved" } : { kind: "unsaved", scheduled: false },
  );
  const [everSaved, setEverSaved] = useState(group.pick !== null);
  const [announcement, setAnnouncement] = useState("");
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [focus, setFocus] = useState<{ teamId: string; up: boolean } | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const dragFrom = useRef<number | null>(null);
  const rows = zoneRows(order.length, zones);

  // Tras mover con el teclado el foco sigue al equipo; si llega al borde, pasa a la otra flecha
  useEffect(() => {
    if (!focus) return;
    const button = buttons.current.get(`${focus.teamId}:${focus.up ? "up" : "down"}`);
    const fallback = buttons.current.get(`${focus.teamId}:${focus.up ? "down" : "up"}`);
    (button && !button.disabled ? button : fallback)?.focus();
    setFocus(null);
  }, [focus]);

  const [saver] = useState(() =>
    createGroupSaver({
      send: (next) => sendOrder(group.id, next),
      delayMs: SAVE_DELAY_MS,
      onState: (state) => {
        setStatus(state);
        if (state.kind === "saved") setEverSaved(true);
      },
    }),
  );

  // Quien mueve un equipo y se va enseguida no pierde el cambio
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") saver.flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", saver.flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", saver.flush);
      saver.flush();
    };
  }, [saver]);

  const reorder = (from: number, to: number) => {
    const next = moveTeam(order, from, to);
    if (next.every((teamId, index) => teamId === order[index])) return;
    setOrder(next);
    const moved = teams[order[from]]?.name ?? "";
    setAnnouncement(t("moved", { team: moved, n: to + 1 }));
    saver.change(next);
  };

  const onDrop = (event: DragEvent, to: number) => {
    event.preventDefault();
    if (dragFrom.current !== null) reorder(dragFrom.current, to);
    dragFrom.current = null;
    setDragOver(null);
  };

  const statusText =
    status.kind === "error"
      ? t(`errors.${status.code}`)
      : status.kind === "saving"
        ? t("status.saving")
        : t(`status.${status.kind}`);

  return (
    <article className="group-pick" aria-labelledby={`group-${group.id}`}>
      <header className="group-pick__head">
        <h3 id={`group-${group.id}`} className="group-pick__title">
          {group.name}
        </h3>
        <p
          className={classNames("group-pick__status", `group-pick__status--${status.kind}`)}
          role={status.kind === "error" ? "alert" : undefined}
        >
          {statusText}
        </p>
      </header>

      <ol className="group-pick__list">
        {order.map((teamId, index) => {
          const team = teams[teamId];
          const { zone, startsZone } = rows[index];
          const name = team?.name ?? "?";
          return (
            <li
              key={teamId}
              className="group-pick__item"
              data-zone={zone ?? undefined}
              draggable
              onDragStart={(event) => {
                dragFrom.current = index;
                event.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(event) => {
                event.preventDefault();
                setDragOver(index);
              }}
              onDragLeave={() => setDragOver((current) => (current === index ? null : current))}
              onDrop={(event) => onDrop(event, index)}
              onDragEnd={() => {
                dragFrom.current = null;
                setDragOver(null);
              }}
            >
              {startsZone && zone && (
                <span className="group-pick__zone" aria-hidden="true">
                  {t(`zones.${zone}`)}
                </span>
              )}
              <div
                className={classNames(
                  "group-pick__row",
                  dragOver === index && "group-pick__row--target",
                )}
              >
                <span className="group-pick__position">{index + 1}</span>
                <TeamLogo team={team} />
                <span className="group-pick__name">
                  {name}
                  {zone && <span className="sr-only">, {t(`zones.${zone}`)}</span>}
                </span>
                <span className="group-pick__moves">
                  <button
                    type="button"
                    className="group-pick__move"
                    aria-label={t("up", { team: name })}
                    disabled={index === 0}
                    ref={(node) => {
                      if (node) buttons.current.set(`${teamId}:up`, node);
                    }}
                    onClick={() => {
                      reorder(index, index - 1);
                      setFocus({ teamId, up: true });
                    }}
                  >
                    <Chevron up />
                  </button>
                  <button
                    type="button"
                    className="group-pick__move"
                    aria-label={t("down", { team: name })}
                    disabled={index === order.length - 1}
                    ref={(node) => {
                      if (node) buttons.current.set(`${teamId}:down`, node);
                    }}
                    onClick={() => {
                      reorder(index, index + 1);
                      setFocus({ teamId, up: false });
                    }}
                  >
                    <Chevron up={false} />
                  </button>
                </span>
              </div>
            </li>
          );
        })}
      </ol>

      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      {status.kind === "unsaved" && !everSaved && !status.scheduled && (
        <button
          type="button"
          className="btn btn--primary btn--sm group-pick__confirm"
          onClick={() => saver.saveNow(order)}
        >
          {t("save_order")}
        </button>
      )}
      {status.kind === "error" && status.code !== "locked" && (
        <button
          type="button"
          className="btn btn--ghost btn--sm group-pick__confirm"
          onClick={() => saver.saveNow(order)}
        >
          {t("retry")}
        </button>
      )}
    </article>
  );
}
