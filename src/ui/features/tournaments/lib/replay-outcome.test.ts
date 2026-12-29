import { expect, it } from "vitest";
import { replayOutcome } from "./replay-outcome";

const none = { saved: 0, known: 0, review: 0, rejected: 0, unreadable: 0 };

it("tells what matters most of everything that happened", () => {
  expect(replayOutcome({ ...none, saved: 2, known: 1 })).toBe("done=replays_saved");
  expect(replayOutcome({ ...none, known: 1 })).toBe("done=replays_known");
  expect(replayOutcome({ ...none, saved: 1, review: 1 })).toBe("done=replays_review");
  expect(replayOutcome({ ...none, saved: 1, unreadable: 1 })).toBe("done=replays_partial");
  expect(replayOutcome({ ...none, rejected: 1, unreadable: 1 })).toBe("error=replays_other");
  expect(replayOutcome({ ...none, unreadable: 1 })).toBe("error=replays_unreadable");
});
