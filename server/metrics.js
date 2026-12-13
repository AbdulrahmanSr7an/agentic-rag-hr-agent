const httpMetrics = new Map();
const toolMetrics = new Map();

function escapeLabel(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n");
}

function metricLabels(labels) {
  return Object.entries(labels)
    .map(([name, value]) => `${name}="${escapeLabel(value)}"`)
    .join(",");
}

export function recordHttpRequest(method, route, status, durationMs) {
  const key = `${method}|${route}|${status}`;
  const metric = httpMetrics.get(key) || { method, route, status, count: 0, durationMs: 0 };
  metric.count += 1;
  metric.durationMs += durationMs;
  httpMetrics.set(key, metric);
}

export function recordToolExecution(name, outcome, durationMs) {
  const key = `${name}|${outcome}`;
  const metric = toolMetrics.get(key) || { name, outcome, count: 0, durationMs: 0 };
  metric.count += 1;
  metric.durationMs += durationMs;
  toolMetrics.set(key, metric);
}

export function renderMetrics() {
  const lines = [
    "# HELP hr_agent_http_requests_total Total HTTP requests handled.",
    "# TYPE hr_agent_http_requests_total counter",
  ];

  for (const metric of httpMetrics.values()) {
    const labels = metricLabels({
      method: metric.method,
      route: metric.route,
      status: metric.status,
    });
    lines.push(`hr_agent_http_requests_total{${labels}} ${metric.count}`);
  }

  lines.push(
    "# HELP hr_agent_http_request_duration_ms_sum Total HTTP request duration in milliseconds.",
    "# TYPE hr_agent_http_request_duration_ms_sum counter",
    "# HELP hr_agent_http_request_duration_ms_count Number of timed HTTP requests.",
    "# TYPE hr_agent_http_request_duration_ms_count counter"
  );
  for (const metric of httpMetrics.values()) {
    const labels = metricLabels({
      method: metric.method,
      route: metric.route,
      status: metric.status,
    });
    lines.push(`hr_agent_http_request_duration_ms_sum{${labels}} ${metric.durationMs}`);
    lines.push(`hr_agent_http_request_duration_ms_count{${labels}} ${metric.count}`);
  }

  lines.push(
    "# HELP hr_agent_tool_calls_total Total HR tool executions by outcome.",
    "# TYPE hr_agent_tool_calls_total counter",
    "# HELP hr_agent_tool_duration_ms_sum Total HR tool execution duration in milliseconds.",
    "# TYPE hr_agent_tool_duration_ms_sum counter",
    "# HELP hr_agent_tool_duration_ms_count Number of HR tool executions.",
    "# TYPE hr_agent_tool_duration_ms_count counter"
  );
  for (const metric of toolMetrics.values()) {
    const labels = metricLabels({ tool: metric.name, outcome: metric.outcome });
    lines.push(`hr_agent_tool_calls_total{${labels}} ${metric.count}`);
    lines.push(`hr_agent_tool_duration_ms_sum{${labels}} ${metric.durationMs}`);
    lines.push(`hr_agent_tool_duration_ms_count{${labels}} ${metric.count}`);
  }

  const httpErrors = [...httpMetrics.values()].filter((metric) => metric.status >= 500);
  lines.push(
    "# HELP hr_agent_http_errors_total Total HTTP server errors.",
    "# TYPE hr_agent_http_errors_total counter"
  );
  for (const metric of httpErrors) {
    const labels = metricLabels({
      method: metric.method,
      route: metric.route,
      status: metric.status,
    });
    lines.push(`hr_agent_http_errors_total{${labels}} ${metric.count}`);
  }

  return `${lines.join("\n")}\n`;
}
