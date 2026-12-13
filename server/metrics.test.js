import assert from "node:assert/strict";
import test from "node:test";
import { recordHttpRequest, recordToolExecution, renderMetrics } from "./metrics.js";

test("exports aggregated HTTP and tool metrics without request-specific data", () => {
  recordHttpRequest("POST", "/api/sessions/:sessionId/message", 500, 12.5);
  recordHttpRequest("POST", "/api/sessions/:sessionId/message", 200, 7.5);
  recordToolExecution("search_hr_knowledge", "error", 3);

  const metrics = renderMetrics();
  assert.match(metrics, /hr_agent_http_requests_total\{method="POST".*status="500"\} 1/);
  assert.match(
    metrics,
    /hr_agent_http_request_duration_ms_sum\{method="POST".*status="500"\} 12\.5/
  );
  assert.match(metrics, /hr_agent_http_errors_total\{method="POST".*status="500"\} 1/);
  assert.match(
    metrics,
    /hr_agent_tool_calls_total\{tool="search_hr_knowledge",outcome="error"\} 1/
  );
  assert.doesNotMatch(metrics, /employee@example\.com|session-uuid/);
});
