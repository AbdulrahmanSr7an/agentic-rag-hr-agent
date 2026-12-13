import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { db } from "./db.js";
import { recordToolExecution } from "./metrics.js";
import { isQuestionLimitReached } from "./session-policy.js";
import { searchKnowledgeBase } from "./vectorstore.js";

function measureToolExecution(name, handler) {
  return async (...args) => {
    const startedAt = performance.now();
    let outcome = "success";
    try {
      return await handler(...args);
    } catch (error) {
      outcome = "error";
      throw error;
    } finally {
      recordToolExecution(name, outcome, performance.now() - startedAt);
    }
  };
}

export const getEmployeeProfile = tool(
  measureToolExecution("get_employee_profile", async ({ employeeId }) => {
    const emp = db.prepare("SELECT * FROM employees WHERE id = ?").get(employeeId);
    if (!emp) return JSON.stringify({ error: "Employee not found" });
    return JSON.stringify(emp);
  }),
  {
    name: "get_employee_profile",
    description: "Get employee information (name, role, department, etc.)",
    schema: z.object({ employeeId: z.string() }),
  }
);

export const searchHRKnowledge = tool(
  measureToolExecution("search_hr_knowledge", async ({ query }) => {
    if (!process.env.PINECONE_API_KEY || !process.env.PINECONE_INDEX) {
      return JSON.stringify({
        status: "unavailable",
        message: "The HR knowledge base is not configured. Do not guess company-specific facts.",
      });
    }

    const documents = await searchKnowledgeBase(query);
    if (documents.length === 0) {
      return JSON.stringify({
        status: "no_results",
        message: "No relevant HR documents were found. Do not guess company-specific facts.",
      });
    }

    return JSON.stringify({ status: "ok", documents });
  }),
  {
    name: "search_hr_knowledge",
    description:
      "Search approved company HR documents for policies, benefits, procedures, or other company-specific facts.",
    schema: z.object({ query: z.string().min(1) }),
  }
);

export const askQuestion = tool(
  measureToolExecution(
    "ask_question",
    async ({ question, questionType, options, category }, config) => {
      const sessionId = config?.configurable?.thread_id;
      if (!sessionId) return JSON.stringify({ error: "No active session" });

      const questionId = randomUUID();
      const createQuestion = db.transaction(() => {
        const questionCount = db
          .prepare(
            `SELECT COUNT(*) AS count
             FROM session_messages
             WHERE session_id = ? AND role = 'agent' AND question_text IS NOT NULL`
          )
          .get(sessionId).count;
        if (isQuestionLimitReached(questionCount)) {
          return {
            error: "The session has reached its interview question limit.",
            limitReached: true,
          };
        }

        db.prepare(
          `INSERT INTO session_messages
           (id, session_id, role, question_text, question_type, options, category)
           VALUES (?, ?, 'agent', ?, ?, ?, ?)`
        ).run(
          questionId,
          sessionId,
          question,
          questionType || "text",
          options ? JSON.stringify(options) : null,
          category || "general"
        );

        return {
          questionId,
          asked: true,
          question,
          questionType: questionType || "text",
          options: options || [],
        };
      });

      return JSON.stringify(createQuestion());
    }
  ),
  {
    name: "ask_question",
    description: "Ask the employee a question. Use this to gather information step by step.",
    schema: z.object({
      question: z.string(),
      questionType: z.enum(["text", "rating", "multiple_choice", "yes_no"]).default("text"),
      options: z.array(z.string()).optional(),
      category: z.string().optional(),
    }),
  }
);

export const saveAnswer = tool(
  measureToolExecution("save_answer", async ({ questionId, answer, sentiment }, config) => {
    const sessionId = config?.configurable?.thread_id;
    const result = db
      .prepare(
        `UPDATE session_messages
         SET answer_text = ?, sentiment = ?
         WHERE id = ? AND session_id = ? AND role = 'agent' AND question_text IS NOT NULL`
      )
      .run(answer, sentiment || "neutral", questionId, sessionId);
    if (result.changes === 0) {
      return JSON.stringify({ error: "Question not found for this session" });
    }
    return "Answer saved successfully";
  }),
  {
    name: "save_answer",
    description: "Save the employee answer to the current question",
    schema: z.object({
      questionId: z.string(),
      answer: z.string(),
      sentiment: z.enum(["positive", "neutral", "negative"]).optional(),
    }),
  }
);

export const endSession = tool(
  measureToolExecution("end_session", async ({ summary }, config) => {
    const sessionId = config?.configurable?.thread_id;
    db.prepare(
      `UPDATE agent_sessions 
       SET status = 'completed', completed_at = datetime('now'), summary = ?
       WHERE id = ?`
    ).run(summary, sessionId);
    return JSON.stringify({ status: "completed", summary });
  }),
  {
    name: "end_session",
    description: "End the HR session with a final summary of the conversation",
    schema: z.object({ summary: z.string() }),
  }
);

export const hrTools = [getEmployeeProfile, searchHRKnowledge, askQuestion, saveAnswer, endSession];
