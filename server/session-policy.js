export const MAX_INTERVIEW_QUESTIONS = 7;

export function isQuestionLimitReached(questionCount) {
  if (!Number.isInteger(questionCount) || questionCount < 0) {
    throw new RangeError("questionCount must be a non-negative integer.");
  }

  return questionCount >= MAX_INTERVIEW_QUESTIONS;
}
