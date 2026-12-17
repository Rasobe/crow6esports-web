/** Solo se ejecutan los scripts sin tipo o de JavaScript; los JSON (datos, JSON-LD) no. */
const EXECUTABLE_TYPES = new Set(["", "module", "text/javascript", "application/javascript"]);

const INLINE_SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const TYPE_ATTRIBUTE = /\btype\s*=\s*["']?([^"'\s>]+)/i;
const SRC_ATTRIBUTE = /\bsrc\s*=/i;

function isExecutableInline(attributes: string): boolean {
  if (SRC_ATTRIBUTE.test(attributes)) return false;
  const type = TYPE_ATTRIBUTE.exec(attributes)?.[1]?.toLowerCase() ?? "";
  return EXECUTABLE_TYPES.has(type);
}

async function sha256Source(content: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(content));
  return `'sha256-${Buffer.from(digest).toString("base64")}'`;
}

/** Fuentes CSP (`'sha256-…'`) de cada script en línea de la página, sin repetir. */
export async function inlineScriptHashes(html: string): Promise<readonly string[]> {
  const contents = new Set<string>();
  for (const [, attributes = "", content = ""] of html.matchAll(INLINE_SCRIPT)) {
    if (isExecutableInline(attributes)) contents.add(content);
  }
  return Promise.all([...contents].map(sha256Source));
}
