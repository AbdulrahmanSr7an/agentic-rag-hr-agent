import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { randomUUID } from "node:crypto";

test("ask_question refuses to store more than seven questions per session", async () => {
  const directory = await mkdtemp(join(tmpdir(), "hr-agent-limit-"));
  const originalDatabasePath = process.env.HR_DATABASE_PATH;
  process.env.HR_DATABASE_PATH = join(directory, "hr.db");

  let db;
  try {
    const { initDB } = await import("./db.js");
    ({ db } = await import("./db.js"));
    const { askQuestion } = await import("./tools.js");
    initDB({ logger: () => {} });

    const sessionId = randomUUID();
    db.prepare("INSERT INTO agent_sessions (id, session_type) VALUES (?, ?)").run(
      sessionId,
      "checkin"
    );

    for (let questionNumber = 1; questionNumber <= 7; questionNumber += 1) {
      const result = JSON.parse(
        await askQuestion.invoke(
          { question: `Question ${questionNumber}` },
          { configurable: { thread_id: sessionId } }
        )
      );
      assert.equal(result.asked, true);
    }

    const blockedResult = JSON.parse(
      await askQuestion.invoke(
        { question: "Question 8" },
        { configurable: { thread_id: sessionId } }
      )
    );
    const storedCount = db
      .prepare("SELECT COUNT(*) AS count FROM session_messages WHERE session_id = ?")
      .get(sessionId).count;

    assert.equal(blockedResult.limitReached, true);
    assert.equal(storedCount, 7);
  } finally {
    db?.close();
    if (originalDatabasePath === undefined) delete process.env.HR_DATABASE_PATH;
    else process.env.HR_DATABASE_PATH = originalDatabasePath;
    await rm(directory, { recursive: true, force: true });
  }
});
