/**
 * Hashes of the scripts Astro writes inline before a React island: its `astro-island` element
 * and one per `client:*` directive. They only appear on pages with islands, but with
 * `<ClientRouter />` the policy of the first page applies to the whole visit, so every page
 * allows them. They change with Astro: `island-script-hashes.test.ts` fails when they do.
 */
export const ISLAND_SCRIPT_HASHES: Readonly<Record<string, string>> = {
  "astro-island": "'sha256-xKBggZ2csD5Lp4tQr9izOLUTCZc1Nf4gged/rUHQ2+Y='",
  load: "'sha256-1BvDVWLr3QCC20uHhUDi27eDFVJpk1uMQJGIWKUks2I='",
  idle: "'sha256-xIb/Pa7FUshAu4ihwjchYcQpyCI8eS8kt40GpOAYCz8='",
  visible: "'sha256-0O7iB6zr9x0r6X6eWYITC9V5q+yWCGAoFvcysBGbY9Q='",
  media: "'sha256-kmZE/W8I1iuTnl1b3yqzv9/DQZenPngd3NjSKMQl7y0='",
  only: "'sha256-Y8t0ntteBwH+PqGKUyjWW3CAk+BNJKSoQc0xZ68FjhM='",
};
