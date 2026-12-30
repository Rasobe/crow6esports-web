import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGroupSaver, type SaveResult, type SaveState } from "./group-saver";

function setup() {
  const pending: ((result: SaveResult) => void)[] = [];
  const send = vi.fn<(order: readonly string[]) => Promise<SaveResult>>(
    () => new Promise((resolve) => pending.push(resolve)),
  );
  const states: SaveState[] = [];
  const saver = createGroupSaver({ send, onState: (state) => states.push(state), delayMs: 700 });
  const answer = async (result: SaveResult = { ok: true }) => {
    pending.shift()!(result);
    await vi.advanceTimersByTimeAsync(0);
  };
  return { saver, send, states, answer };
}

describe("createGroupSaver", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("waits for the last move before saving", async () => {
    const { saver, send, states, answer } = setup();
    saver.change(["b", "a"]);
    vi.advanceTimersByTime(500);
    saver.change(["a", "b"]);
    vi.advanceTimersByTime(500);
    expect(send).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    await answer();
    expect(send.mock.calls).toEqual([[["a", "b"]]]);
    expect(states.at(-1)).toEqual({ kind: "saved" });
  });

  it("never sends two at once: the newer one goes after", async () => {
    const { saver, send, states, answer } = setup();
    saver.change(["old"]);
    vi.advanceTimersByTime(700);
    saver.change(["new"]);
    vi.advanceTimersByTime(700);
    expect(send).toHaveBeenCalledTimes(1);

    await answer();
    expect(send).toHaveBeenLastCalledWith(["new"]);
    expect(states).not.toContainEqual({ kind: "saved" });
    await answer();
    expect(states.at(-1)).toEqual({ kind: "saved" });
  });

  it("sends what was waiting when the page goes away", () => {
    const { saver, send } = setup();
    saver.flush();
    expect(send).not.toHaveBeenCalled();
    saver.change(["a"]);
    saver.flush();
    saver.change(["b"]);
    saver.flush();
    vi.runAllTimers();
    expect(send.mock.calls).toEqual([[["a"]], [["b"]]]);
  });

  it("tells why it could not save", async () => {
    const { saver, states, answer } = setup();
    saver.saveNow(["a"]);
    await answer({ ok: false, code: "locked" });
    expect(states.at(-1)).toEqual({ kind: "error", code: "locked" });
  });
});
