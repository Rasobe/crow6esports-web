import { describe, expect, it } from "vitest";
import { asUnavailable } from "./unavailable";

describe("asUnavailable", () => {
  it("turns a not found page into a temporary error that crawlers retry", async () => {
    const notFound = new Response("<h1>No encontrada</h1>", {
      status: 404,
      headers: { "Content-Type": "text/html" },
    });

    const response = asUnavailable(notFound);

    expect(response.status).toBe(503);
    expect(response.headers.get("Retry-After")).toBe("300");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Content-Type")).toBe("text/html");
    expect(await response.text()).toBe("<h1>No encontrada</h1>");
  });
});
