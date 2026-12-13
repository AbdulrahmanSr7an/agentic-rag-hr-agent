import { SqliteSaver } from "@langchain/langgraph-checkpoint-sqlite";
import { fileURLToPath } from "node:url";

export const agentCheckpointer = SqliteSaver.fromConnString(
  process.env.HR_CHECKPOINT_DB_PATH ||
    fileURLToPath(new URL("./hr_agent_checkpoints.db", import.meta.url))
);
