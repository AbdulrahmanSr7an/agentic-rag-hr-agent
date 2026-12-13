import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { randomUUID } from "node:crypto";

test("agent checkpoints survive creating a new agent instance", async () => {
  const directory = await mkdtemp(join(tmpdir(), "hr-agent-checkpoint-"));
  const originalDatabasePath = process.env.HR_DATABASE_PATH;
  const originalCheckpointPath = process.env.HR_CHECKPOINT_DB_PATH;
  const originalGoogleApiKey = process.env.GOOGLE_API_KEY;
  process.env.HR_DATABASE_PATH = join(directory, "hr.db");
  process.env.HR_CHECKPOINT_DB_PATH = join(directory, "checkpoints.db");
  process.env.GOOGLE_API_KEY = "test-key";

  let db;
  let checkpointer;
  try {
    const { createHRAgent } = await import("./agent.js");
    ({ db } = await import("./db.js"));
    ({ agentCheckpointer: checkpointer } = await import("./checkpointer.js"));

    const config = { configurable: { thread_id: randomUUID() } };
    const { agent } = await createHRAgent();
    await agent.updateState(config, {
      messages: [{ role: "user", content: "persisted-session-marker" }],
    });

    const { agent: restartedAgent } = await createHRAgent();
    const state = await restartedAgent.getState(config);
    assert.ok(
      state.values.messages.some((message) => message.content === "persisted-session-marker")
    );
  } finally {
    db?.close();
    checkpointer?.db.close();
    if (originalDatabasePath === undefined) delete process.env.HR_DATABASE_PATH;
    else process.env.HR_DATABASE_PATH = originalDatabasePath;
    if (originalCheckpointPath === undefined) delete process.env.HR_CHECKPOINT_DB_PATH;
    else process.env.HR_CHECKPOINT_DB_PATH = originalCheckpointPath;
    if (originalGoogleApiKey === undefined) delete process.env.GOOGLE_API_KEY;
    else process.env.GOOGLE_API_KEY = originalGoogleApiKey;
    await rm(directory, { recursive: true, force: true });
  }
});
