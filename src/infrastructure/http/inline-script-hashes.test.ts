import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { inlineScriptHashes } from "./inline-script-hashes";

const hashOf = (content: string) =>
  `'sha256-${createHash("sha256").update(content).digest("base64")}'`;

describe("inlineScriptHashes", () => {
  it("hashes classic and module inline scripts exactly as written", async () => {
    const html = `<head><script>\n  start();\n</script></head><script type="module">go()</script>`;
    expect(await inlineScriptHashes(html)).toEqual([hashOf("\n  start();\n"), hashOf("go()")]);
  });

  it("skips external scripts and data blocks the browser does not run", async () => {
    const html = [
      `<script src="/_astro/a.js"></script>`,
      `<script type="module" src="/_astro/b.js"></script>`,
      `<script type="application/ld+json">{"a":1}</script>`,
      `<script type="application/json" id="data">[]</script>`,
    ].join("");
    expect(await inlineScriptHashes(html)).toEqual([]);
  });

  it("lists a repeated script once", async () => {
    expect(await inlineScriptHashes("<script>x()</script><script>x()</script>")).toEqual([
      hashOf("x()"),
    ]);
  });
});
