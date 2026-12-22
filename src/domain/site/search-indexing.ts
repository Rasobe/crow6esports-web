/** Una página pública con la fecha de su último cambio, si hay una fiable. */
export interface IndexablePage {
  url: string;
  lastmod?: Date;
}

/** Avisa a los buscadores de páginas nuevas o cambiadas. */
export interface SearchIndexer {
  submit(urls: readonly string[]): Promise<void>;
}

export interface IndexingLog {
  /** Apunta las claves y devuelve solo las que no estaban. */
  claimNew(keys: readonly string[]): Promise<string[]>;
  /** Las borra para reintentarlas: el aviso no llegó a salir. */
  release(keys: readonly string[]): Promise<void>;
}

/** Con la fecha en la clave, una noticia actualizada se vuelve a avisar. */
export const indexingKey = ({ url, lastmod }: IndexablePage): string =>
  `indexnow:${url}${lastmod ? `@${lastmod.toISOString().slice(0, 10)}` : ""}`;
