const RETRY_AFTER_SECONDS = 300;

/**
 * Si los datos no se han podido leer (la base de datos no responde), la página no se puede dar
 * por inexistente: con un 404 Google la quita del índice, con un 503 vuelve más tarde. El cuerpo
 * es el de la respuesta que se enseña a la persona.
 */
export function asUnavailable(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Retry-After", String(RETRY_AFTER_SECONDS));
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, { status: 503, headers });
}
