
const fs = require("fs");
const path = require("path");
const { performance } = require("perf_hooks");

const API_BASE =
  process.env.EVAL_API_BASE || "http://localhost:5000/api";

const EVAL_COUNT = Math.min(
  Number(process.env.EVAL_COUNT || 25),
  40
);

const intentsPath = path.join(
  __dirname,
  "../../dataset/intents.json"
);

const outputPath = path.join(
  __dirname,
  "../evaluation-results.json"
);

function parseResponse(raw, contentType) {
  if (contentType.includes("text/event-stream")) {
    const events = [];
    const blocks = raw.split(/\r?\n\r?\n/);

    for (const block of blocks) {
      const dataLines = block
        .split(/\r?\n/)
        .filter(line => line.startsWith("data:"));

      for (const line of dataLines) {
        try {
          events.push(JSON.parse(line.slice(5).trim()));
        } catch {
          // Ignore malformed SSE lines.
        }
      }
    }

    let reply = "";
    let toolCalls = [];
    let error = null;

    for (const event of events) {
      if (event.type === "token") {
        reply += event.content || "";
      }

      if (event.type === "toolCalls") {
        toolCalls = event.toolCalls || [];
      }

      if (event.type === "done") {
        reply = event.reply || reply;
        toolCalls = event.toolCalls || toolCalls;
      }

      if (event.type === "error") {
        error = event.message || "Streaming error";
      }
    }

    return { reply, toolCalls, error };
  }

  try {
    const data = JSON.parse(raw);

    return {
      reply: data.reply || "",
      toolCalls: data.toolCalls || [],
      error: data.success === false
        ? data.message || data.error || "Request failed"
        : null
    };
  } catch {
    return {
      reply: "",
      toolCalls: [],
      error: "Invalid server response"
    };
  }
}

async function createEvaluationToken(profile) {
  const response = await fetch(`${API_BASE}/eval/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ profile })
  });

  const data = await response.json();

  if (!response.ok || !data.token) {
    throw new Error(
      data.message || "Evaluation token creation failed"
    );
  }

  return data.token;
}

async function runIntent(intent) {
  const start = performance.now();

  try {
    const token = await createEvaluationToken(intent.profile);

    const response = await fetch(`${API_BASE}/genie/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`,
        "Accept": "application/json, text/event-stream"
      },
      body: JSON.stringify({
        message: intent.text,
        history: []
      })
    });

    const raw = await response.text();

    const parsed = parseResponse(
      raw,
      response.headers.get("content-type") || ""
    );

    const latencyMs = Math.round(performance.now() - start);

    const completed =
      response.ok &&
      !parsed.error &&
      Boolean(parsed.reply.trim());

    return {
      id: intent.id,
      request: intent.text,
      expected: intent.expect,
      reply: parsed.reply,
      httpStatus: response.status,
      completed,
      latencyMs,
      toolCallCount: parsed.toolCalls.length,
      toolCalls: parsed.toolCalls,
      error: parsed.error,
      constraintReview: "MANUAL_REVIEW_REQUIRED"
    };

  } catch (error) {
    return {
      id: intent.id,
      request: intent.text,
      expected: intent.expect,
      reply: "",
      completed: false,
      latencyMs: Math.round(performance.now() - start),
      toolCallCount: 0,
      error: error.message,
      constraintReview: "NOT_REVIEWED"
    };
  }
}

async function main() {
  if (!fs.existsSync(intentsPath)) {
    throw new Error(`Dataset not found: ${intentsPath}`);
  }

  const intents = JSON.parse(
    fs.readFileSync(intentsPath, "utf8")
  );

  if (!Array.isArray(intents) || intents.length < EVAL_COUNT) {
    throw new Error("Invalid or insufficient intents dataset");
  }

  const selectedIntents = intents.slice(0, EVAL_COUNT);
  const results = [];

  console.log(
    `Starting evaluation: ${selectedIntents.length} intents`
  );

  for (const intent of selectedIntents) {
    console.log(`Running intent ${intent.id}...`);

    const result = await runIntent(intent);
    results.push(result);

    console.log(
      `Intent ${intent.id}: ${
        result.completed ? "Response completed" : "Failed"
      }`
    );
  }

  const completedResponses = results.filter(
    result => result.completed
  ).length;

  const failedResponses = results.length - completedResponses;

  const averageLatencyMs = Math.round(
    results.reduce((sum, result) => sum + result.latencyMs, 0) /
    results.length
  );

  const totalToolCalls = results.reduce(
    (sum, result) => sum + result.toolCallCount,
    0
  );

  const report = {
    project: "Twiggy Genie",
    evaluationDate: new Date().toISOString(),
    totalIntents: results.length,
    completedResponses,
    failedResponses,
    averageLatencyMs,
    averageToolCalls: Number(
      (totalToolCalls / results.length).toFixed(2)
    ),
    constraintViolations: "Requires manual review",
    results
  };

  fs.writeFileSync(
    outputPath,
    JSON.stringify(report, null, 2)
  );

  console.log("\nEvaluation finished!");
  console.log(`Completed responses: ${completedResponses}`);
  console.log(`Failed responses: ${failedResponses}`);
  console.log(`Average latency: ${averageLatencyMs} ms`);
  console.log(`Average tool calls: ${report.averageToolCalls}`);
  console.log(`Report saved: ${outputPath}`);
}

main().catch(error => {
  console.error("Evaluation failed:", error.message);
  process.exitCode = 1;
});
