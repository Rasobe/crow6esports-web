interface Listed {
  status: string;
  /** Fecha ISO de inicio. */
  startsAt: string;
}

/** Lo que sigue en marcha, primero lo más próximo; lo terminado aparte, primero lo último. */
export function splitFinished<T extends Listed>(items: readonly T[]) {
  const byStart = [...items].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  return {
    active: byStart.filter(({ status }) => status !== "finished"),
    finished: byStart.filter(({ status }) => status === "finished").reverse(),
  };
}
