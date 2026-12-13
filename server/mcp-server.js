import { config } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

config({ path: resolve(dirname(fileURLToPath(import.meta.url)), ".env") });
const [{ db, initDB }, { hrTools }] = await Promise.all([import("./db.js"), import("./tools.js")]);
initDB({ logger: (...args) => console.error(...args) });

const server = new McpServer({ name: "hr-agent-tools", version: "1.0.0" });
const toolsByName = new Map(hrTools.map((hrTool) => [hrTool.name, hrTool]));

function toMcpResult(result) {
  return {
    content: [
      {
        type: "text",
        text: typeof result === "string" ? result : JSON.stringify(result),
      },
    ],
  };
}

async function callHRTool(name, input, sessionId) {
  const hrTool = toolsByName.get(name);
  if (!hrTool) throw new Error(`Unknown HR tool: ${name}`);

  const config = sessionId ? { configurable: { thread_id: sessionId } } : undefined;
  return toMcpResult(await hrTool.invoke(input, config));
}

async function callSessionTool(name, { sessionId, ...input }) {
  const session = db.prepare("SELECT status FROM agent_sessions WHERE id = ?").get(sessionId);
  if (!session) throw new Error("Session not found");
  if (session.status === "completed") throw new Error("Session is already completed");
  return callHRTool(name, input, sessionId);
}

server.registerTool(
  "get_employee_profile",
  {
    description: "Get an employee profile by employee ID.",
    inputSchema: { employeeId: z.string().min(1) },
    annotations: { readOnlyHint: true },
  },
  ({ employeeId }) => callHRTool("get_employee_profile", { employeeId })
);

server.registerTool(
  "search_hr_knowledge",
  {
    description: "Search approved company HR documents for policies and procedures.",
    inputSchema: { query: z.string().min(1) },
    annotations: { readOnlyHint: true },
  },
  ({ query }) => callHRTool("search_hr_knowledge", { query })
);

server.registerTool(
  "ask_question",
  {
    description: "Record an interview question in an active HR session.",
    inputSchema: {
      sessionId: z.string().uuid(),
      question: z.string().min(1),
      questionType: z.enum(["text", "rating", "multiple_choice", "yes_no"]).optional(),
      options: z.array(z.string()).optional(),
      category: z.string().optional(),
    },
  },
  (input) => callSessionTool("ask_question", input)
);

server.registerTool(
  "save_answer",
  {
    description: "Save an employee answer to a question in an active HR session.",
    inputSchema: {
      sessionId: z.string().uuid(),
      questionId: z.string().uuid(),
      answer: z.string(),
      sentiment: z.enum(["positive", "neutral", "negative"]).optional(),
    },
  },
  (input) => callSessionTool("save_answer", input)
);

server.registerTool(
  "end_session",
  {
    description: "Complete an active HR session with a summary.",
    inputSchema: {
      sessionId: z.string().uuid(),
      summary: z.string(),
    },
  },
  (input) => callSessionTool("end_session", input)
);

const transport = new StdioServerTransport();
server.connect(transport).catch((error) => {
  console.error("Failed to start HR MCP server:", error);
  process.exitCode = 1;
});
