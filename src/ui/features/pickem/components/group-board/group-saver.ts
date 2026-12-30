export type SaveResult = { ok: true } | { ok: false; code: string };
export type SaveState =
  | { kind: "saved" }
  | { kind: "unsaved"; scheduled: boolean }
  | { kind: "saving" }
  | { kind: "error"; code: string };

interface GroupSaverOptions {
  send: (order: readonly string[]) => Promise<SaveResult>;
  onState: (state: SaveState) => void;
  delayMs: number;
}

export interface GroupSaver {
  /** Apunta el orden nuevo y lo guarda cuando la persona para de moverlo. */
  change: (order: readonly string[]) => void;
  /** Guarda ya, sin esperar. */
  saveNow: (order: readonly string[]) => void;
  /** Al salir de la página: manda lo que estuviera esperando. */
  flush: () => void;
}

/**
 * Guarda el orden de una tabla de uno en uno: con mala conexión, un envío viejo que llegara después
 * del nuevo lo pisaría. Lo que cambia mientras hay uno en marcha sale al terminar este.
 */
export function createGroupSaver({ send, onState, delayMs }: GroupSaverOptions): GroupSaver {
  let waiting: readonly string[] | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let sending = false;

  const run = async () => {
    clearTimeout(timer);
    timer = undefined;
    if (sending || !waiting) return;
    const order = waiting;
    waiting = null;
    sending = true;
    onState({ kind: "saving" });
    const result = await send(order);
    sending = false;
    // Hay un orden más nuevo: su estado es el que cuenta
    if (waiting) {
      if (!timer) void run();
      return;
    }
    onState(result.ok ? { kind: "saved" } : { kind: "error", code: result.code });
  };

  return {
    change: (order) => {
      waiting = order;
      onState({ kind: "unsaved", scheduled: true });
      clearTimeout(timer);
      timer = setTimeout(() => void run(), delayMs);
    },
    saveNow: (order) => {
      waiting = order;
      void run();
    },
    flush: () => {
      if (!waiting) return;
      if (!sending) {
        void run();
        return;
      }
      // La página se va y no habrá un después: sale ya, aunque el anterior siga en marcha
      clearTimeout(timer);
      timer = undefined;
      const order = waiting;
      waiting = null;
      void send(order);
    },
  };
}
