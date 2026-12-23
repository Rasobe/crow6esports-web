export interface ObsUrlOptions {
  /** Para el lienzo de 1080 × 1920. */
  isVertical: boolean;
  /** Sin la imagen de la escena, para poner otra debajo en OBS. */
  isBare: boolean;
}

/** El enlace de una fuente de OBS con el formato y el fondo elegidos. */
export function obsUrl(url: string, { isVertical, isBare }: ObsUrlOptions): string {
  const params = [isVertical && "layout=vertical", isBare && "bare"].filter(Boolean);
  return params.length > 0 ? `${url}?${params.join("&")}` : url;
}
