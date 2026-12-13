import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

test("local MCP server exposes the HR tool set over stdio", async () => {
  const directory = await mkdtemp(join(tmpdir(), "hr-agent-mcp-"));
  const serverDirectory = dirname(fileURLToPath(import.meta.url));
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [resolve(serverDirectory, "mcp-server.js")],
    cwd: serverDirectory,
    env: {
      ...process.env,
      HR_DATABASE_PATH: join(directory, "hr.db"),
      PINECONE_API_KEY: "",
      PINECONE_INDEX: "",
    },
    stderr: "pipe",
  });
  const client = new Client({ name: "hr-agent-test-client", version: "1.0.0" });

  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((tool) => tool.name).sort(), [
      "ask_question",
      "end_session",
      "get_employee_profile",
      "save_answer",
      "search_hr_knowledge",
    ]);
    const profile = await client.callTool({
      name: "get_employee_profile",
      arguments: { employeeId: "1" },
    });
    assert.match(profile.content[0].text, /Ahmed Hassan/);
  } finally {
    await client.close();
    await rm(directory, { recursive: true, force: true });
  }
});
