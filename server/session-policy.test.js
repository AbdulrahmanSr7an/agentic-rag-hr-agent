import assert from "node:assert/strict";
import test from "node:test";
import { isQuestionLimitReached, MAX_INTERVIEW_QUESTIONS } from "./session-policy.js";

test("enforces the configured interview question limit", () => {
  assert.equal(MAX_INTERVIEW_QUESTIONS, 7);
  assert.equal(isQuestionLimitReached(MAX_INTERVIEW_QUESTIONS - 1), false);
  assert.equal(isQuestionLimitReached(MAX_INTERVIEW_QUESTIONS), true);
  assert.equal(isQuestionLimitReached(MAX_INTERVIEW_QUESTIONS + 1), true);
});

test("rejects invalid interview question counts", () => {
  assert.throws(() => isQuestionLimitReached(-1), RangeError);
  assert.throws(() => isQuestionLimitReached(1.5), RangeError);
});
