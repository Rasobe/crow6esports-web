import { useEffect, useMemo, useState } from "react";
import {
  encodeFreeBracket,
  FREE_SIZES,
  newFreeBracket,
  pickWinner,
  seededOrder,
  shuffledOrder,
  type FreeBracket,
  type FreeSize,
} from "@/domain/pickem/free-bracket";

export type FreeMode = "seeded" | "random" | "manual";

interface Options {
  eventSlug: string;
  /** Seeds del evento, de mejor a peor. */
  seeds: readonly number[];
  initial: FreeBracket | null;
}

/** Tamaños que caben con los equipos del evento. */
export const sizesFor = (teamCount: number): FreeSize[] =>
  FREE_SIZES.filter((size) => size <= teamCount);

export function freeQuery(eventSlug: string, bracket: FreeBracket): string {
  const { o, w } = encodeFreeBracket(bracket);
  return new URLSearchParams({ e: eventSlug, o, w }).toString();
}

export function useFreeBracket({ eventSlug, seeds, initial }: Options) {
  const sizes = sizesFor(seeds.length);
  const [size, setSize] = useState<FreeSize>(sizes.includes(8) ? 8 : sizes.at(-1)!);
  const [mode, setMode] = useState<FreeMode>("seeded");
  const [manual, setManual] = useState<(number | null)[]>(() => Array(size).fill(null));
  const [bracket, setBracket] = useState<FreeBracket | null>(initial);

  const changeSize = (next: FreeSize) => {
    setSize(next);
    setManual(Array(next).fill(null));
  };

  const placeManual = (slot: number, seed: number | null) =>
    setManual((current) => current.map((value, index) => (index === slot ? seed : value)));

  const manualReady =
    manual.every((seed) => seed !== null) && new Set(manual).size === manual.length;

  const start = () => {
    const field = seeds.slice(0, size);
    if (mode === "seeded") setBracket(newFreeBracket(seededOrder(field)));
    else if (mode === "random") setBracket(newFreeBracket(shuffledOrder(field, Math.random)));
    else if (manualReady) setBracket(newFreeBracket(manual as number[]));
  };

  const pick = (matchIndex: number, seed: number) =>
    setBracket((current) => (current ? pickWinner(current, matchIndex, seed) : current));

  const restart = () => {
    setBracket(null);
    setManual(Array(size).fill(null));
  };

  const query = useMemo(() => (bracket ? freeQuery(eventSlug, bracket) : ""), [eventSlug, bracket]);

  // La URL siempre refleja el cuadro: recargar no lo pierde y copiarla ya sirve para compartir
  useEffect(() => {
    const url = new URL(window.location.href);
    url.search = query;
    window.history.replaceState(window.history.state, "", url);
  }, [query]);

  return {
    sizes,
    size,
    changeSize,
    mode,
    setMode,
    manual,
    placeManual,
    manualReady,
    start,
    bracket,
    pick,
    restart,
    query,
  };
}
