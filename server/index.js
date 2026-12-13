import "dotenv/config";
import express from "express";
import cors from "cors";
import { v4 as uuidv4 } from "uuid";
import { performance } from "node:perf_hooks";
import { initDB, db } from "./db.js";
import { createHRAgent, runAgentSession } from "./agent.js";
import { recordHttpRequest, renderMetrics } from "./metrics.js";

const app = express();
app.use((req, res, next) => {
  const startedAt = performance.now();
  res.on("finish", () => {
    const route = req.route?.path
      ? String(req.route.path)
      : req.path === "/metrics"
        ? "/metrics"
        : "unmatched";
    recordHttpRequest(req.method, route, res.statusCode, performance.now() - startedAt);
  });
  next();
});
app.use(cors());
app.use(express.json());

initDB();

const agents = new Map();
const SESSION_TYPES = new Set(["checkin", "onboarding", "review", "survey", "exit"]);

app.get("/api/employees", (_req, res) => {
  try {
    const employees = db.prepare("SELECT * FROM employees ORDER BY name").all();
    res.json(employees);
  } catch (err) {
    console.error("Error fetching employees:", err);
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/sessions/start", async (req, res) => {
  try {
    const { employeeId, sessionType } = req.body || {};

    if (typeof employeeId !== "string" || !employeeId.trim()) {
      return res.status(400).json({ error: "employeeId is required" });
    }

    const normalizedSessionType = sessionType || "checkin";
    if (!SESSION_TYPES.has(normalizedSessionType)) {
      return res.status(400).json({ error: "Invalid session type" });
    }

    const emp = db.prepare("SELECT * FROM employees WHERE id = ?").get(employeeId);
    if (!emp) return res.status(404).json({ error: "Employee not found" });

    const { agent } = await createHRAgent(normalizedSessionType, emp);
    const sessionId = uuidv4();
    db.prepare("INSERT INTO agent_sessions (id, employee_id, session_type) VALUES (?, ?, ?)").run(
      sessionId,
      employeeId,
      normalizedSessionType
    );
    agents.set(sessionId, agent);

    res.json({ sessionId, sessionType: normalizedSessionType, employee: emp });
  } catch (err) {
    console.error("Error starting session:", err);
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/sessions/:sessionId/message", async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { message, questionId } = req.body || {};

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ error: "Message is required" });
    }
    if (questionId !== undefined && questionId !== null && typeof questionId !== "string") {
      return res.status(400).json({ error: "questionId must be a string" });
    }

    const session = db.prepare("SELECT * FROM agent_sessions WHERE id = ?").get(sessionId);
    if (!session) return res.status(404).json({ error: "Session not found" });
    if (session.status === "completed") {
      return res.status(409).json({ error: "Session is already completed" });
    }

    if (questionId) {
      const question = db
        .prepare(
          "SELECT id FROM session_messages WHERE id = ? AND session_id = ? AND role = 'agent' AND question_text IS NOT NULL"
        )
        .get(questionId, sessionId);
      if (!question) {
        return res.status(400).json({ error: "Question not found for this session" });
      }

      db.prepare(
        "UPDATE session_messages SET answer_text = ?, sentiment = 'neutral' WHERE id = ? AND session_id = ?"
      ).run(message.trim(), questionId, sessionId);
    }

    let agent = agents.get(sessionId);
    if (!agent) {
      const employee = db.prepare("SELECT * FROM employees WHERE id = ?").get(session.employee_id);
      const created = await createHRAgent(session.session_type, employee);
      agent = created.agent;
      agents.set(sessionId, agent);
    }

    const result = await runAgentSession(agent, message.trim(), sessionId);

    const toolMessages = result.newMessages.filter((m) => m.name === "ask_question");
    const lastQuestion = toolMessages[toolMessages.length - 1];

    let questionPayload = null;
    if (lastQuestion) {
      try {
        questionPayload = JSON.parse(lastQuestion.content);
      } catch (_err) {
        console.warn("Failed to parse question:", _err.message);
      }
    }

    res.json({
      response: result.response,
      question: questionPayload,
    });
  } catch (err) {
    console.error("Error sending message:", err);
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/sessions/:sessionId", (req, res) => {
  try {
    const { sessionId } = req.params;
    const session = db.prepare("SELECT * FROM agent_sessions WHERE id = ?").get(sessionId);
    if (!session) return res.status(404).json({ error: "Session not found" });
    const messages = db
      .prepare("SELECT * FROM session_messages WHERE session_id = ? ORDER BY created_at")
      .all(sessionId);
    res.json({ session, messages });
  } catch (err) {
    console.error("Error fetching session:", err);
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/sessions", (_req, res) => {
  try {
    const sessions = db
      .prepare(
        `SELECT s.*, e.name as employee_name, e.department
         FROM agent_sessions s
         LEFT JOIN employees e ON s.employee_id = e.id
         ORDER BY s.started_at DESC
         LIMIT 50`
      )
      .all();
    res.json(sessions);
  } catch (err) {
    console.error("Error fetching sessions:", err);
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", message: "HR Agent server is running" });
});

app.get("/metrics", (_req, res) => {
  res.type("text/plain; version=0.0.4; charset=utf-8").send(renderMetrics());
});

app.use((err, _req, res, _next) => {
  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({ error: "Invalid JSON body" });
  }

  console.error("Unhandled API error:", err);
  return res.status(500).json({ error: "Internal server error" });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`🚀 HR Agent server running on port ${PORT}`);
});
