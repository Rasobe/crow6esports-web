import { describe, expect, it, vi } from "vitest";
import { watchErrors, type ErrorReporter } from "./error-watcher";

const errorEvent = (error: unknown) => Object.assign(new Event("error"), { error, message: "" });
const rejection = (reason: unknown) => Object.assign(new Event("unhandledrejection"), { reason });

describe("watchErrors", () => {
  it("loads Sentry only on the first error and hands it every error seen meanwhile", async () => {
    const target = new EventTarget();
    const reporter: ErrorReporter = { captureException: vi.fn() };
    let resolve!: (value: ErrorReporter) => void;
    const start = vi.fn(() => new Promise<ErrorReporter>((done) => (resolve = done)));
    watchErrors(target, start);
    expect(start).not.toHaveBeenCalled();

    const first = new Error("first");
    target.dispatchEvent(errorEvent(first));
    target.dispatchEvent(rejection("second"));
    expect(start).toHaveBeenCalledTimes(1);

    resolve(reporter);
    await vi.waitFor(() => expect(reporter.captureException).toHaveBeenCalledTimes(2));
    expect(reporter.captureException).toHaveBeenNthCalledWith(1, first);
    expect(reporter.captureException).toHaveBeenNthCalledWith(2, "second");

    // Desde aquí captura Sentry por su cuenta: el vigilante ya no duplica nada
    target.dispatchEvent(errorEvent(new Error("later")));
    expect(reporter.captureException).toHaveBeenCalledTimes(2);
  });

  it("gives up quietly if Sentry cannot load", async () => {
    const target = new EventTarget();
    const start = vi.fn(() => Promise.reject(new Error("offline")));
    watchErrors(target, start);
    target.dispatchEvent(errorEvent(new Error("boom")));
    await Promise.resolve();
    target.dispatchEvent(errorEvent(new Error("again")));
    expect(start).toHaveBeenCalledTimes(1);
  });
});
