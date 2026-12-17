import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { ISLAND_SCRIPT_HASHES } from "./island-script-hashes";

// El runtime de Astro no es una dependencia directa: se resuelve desde el propio paquete astro
const astroRequire = createRequire(createRequire(import.meta.url).resolve("astro/package.json"));
const runtimeDir = join(
  dirname(astroRequire.resolve("@astrojs/runtime/_internal/server/scripts.js")),
  "..",
);

const PREBUILT: Record<string, string> = {
  "astro-island": "server/astro-island.prebuilt.js",
  load: "client/load.prebuilt.js",
  idle: "client/idle.prebuilt.js",
  visible: "client/visible.prebuilt.js",
  media: "client/media.prebuilt.js",
  only: "client/only.prebuilt.js",
};

describe("ISLAND_SCRIPT_HASHES", () => {
  it.each(Object.entries(PREBUILT))(
    "matches the %s script of the installed Astro (update the hash after upgrading Astro)",
    async (name, file) => {
      const { default: script } = (await import(pathToFileURL(join(runtimeDir, file)).href)) as {
        default: string;
      };
      const hash = `'sha256-${createHash("sha256").update(script).digest("base64")}'`;
      expect(ISLAND_SCRIPT_HASHES[name]).toBe(hash);
    },
  );
});
