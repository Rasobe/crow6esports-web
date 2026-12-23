interface Size {
  width: number;
  height: number;
}

interface Rounds {
  /** Las del cuadro con más rondas; 0 si solo hay clasificación. */
  count: number;
  /** El ancho mínimo de una ronda. */
  width: number;
}

export interface OverlayFit {
  x: number;
  y: number;
  scale: number;
  /** El ancho que toma cada ronda; 0 si no hay. */
  roundWidth: number;
}

/** Más ancha, el marcador queda demasiado lejos del nombre. */
const MAX_ROUND_GROWTH = 1.5;

/**
 * Escala el contenido para que quepa entero y lo centra. Si lo que limita es el alto, las rondas se
 * ensanchan con lo que sobra a los lados. Null si aún no hay nada que medir.
 */
export function fitOverlay(frame: Size, content: Size, rounds: Rounds): OverlayFit | null {
  if (!frame.width || !frame.height || !content.width || !content.height) return null;
  const scale = Math.min(frame.width / content.width, frame.height / content.height);
  const spare = frame.width / scale - content.width;
  const growth =
    rounds.count > 0
      ? Math.min(Math.floor(spare / rounds.count), rounds.width * (MAX_ROUND_GROWTH - 1))
      : 0;
  const width = content.width + growth * rounds.count;
  return {
    x: (frame.width - width * scale) / 2,
    y: (frame.height - content.height * scale) / 2,
    scale,
    roundWidth: rounds.count > 0 ? rounds.width + growth : 0,
  };
}
