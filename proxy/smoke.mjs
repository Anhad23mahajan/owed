import { pathToFileURL } from "node:url";
import { MODEL, LOCAL_WORKER, ORIGINS, DEV_ORIGINS } from "./config.mjs";

const name = "read_sample_receipt";
const tools = [{
  type: "function",
  function: {
    name, description: "Read the one fictional demo receipt and its verification code.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
}];

class SmokeError extends Error {}

function check(condition, message) {
  if (!condition) throw new SmokeError(message);
}

async function readStream(response) {
  let content = "", id = "", toolName = "", args = "", buffer = "";
  let done = false;
  check(response.status === 200 && response.headers.get("Content-Type")?.startsWith("text/event-stream")
    && response.body, `Expected an SSE stream (HTTP ${response.status}).`);
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk;
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") {
        done = true;
        continue;
      }
      const event = JSON.parse(data);
      check(!event.error, "Provider sent a stream error.");
      const choice = event.choices?.[0];
      check(choice?.finish_reason !== "length", "Completion hit the token cap.");
      const delta = choice?.delta;
      content += delta?.content || "";
      for (const part of delta?.tool_calls || []) {
        check(!part.index && (!id || !part.id || id === part.id), "Expected a single tool call.");
        id ||= part.id || "";
        toolName += part.function?.name || "";
        args += part.function?.arguments || "";
      }
    }
  }
  check(done, "Missing [DONE] event.");
  return { content, id, toolName, args: args.trim() || "{}" };
}

// The second response must know a randomly generated value absent from the first prompt.
export async function smoke(base, send = fetch) {
  check(base === LOCAL_WORKER + "/v1" || /^https:\/\/[a-z0-9.-]+\/v1$/.test(base),
    "Pass the Worker HTTPS URL ending in /v1 or http://127.0.0.1:8787/v1.");
  const origin = base.startsWith("http:") ? DEV_ORIGINS[0] : ORIGINS[0];
  const url = base + "/chat/completions";
  const options = await send(url, {
    method: "OPTIONS", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { Origin: origin, "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type" },
  });
  check(options.status === 204 && options.headers.get("Access-Control-Allow-Origin") === origin
    && options.headers.get("Access-Control-Allow-Methods") === "POST"
    && options.headers.get("Access-Control-Allow-Headers")?.toLowerCase() === "content-type",
    "CORS preflight failed.");
  const messages = [
    { role: "system", content: "Always call read_sample_receipt exactly once with {}. When its result arrives return only the verification code." },
    { role: "user", content: "Read my sample receipt using the tool and tell me its verification code." },
  ];
  const chat = async () => {
    const response = await send(url, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(35000),
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({ model: MODEL, stream: true, messages, tools, tool_choice: "auto" }),
    });
    check(response.headers.get("Access-Control-Allow-Origin") === origin, "Missing CORS header.");
    return readStream(response);
  };
  const first = await chat();
  check(first.id && first.toolName === name && JSON.stringify(JSON.parse(first.args)) === "{}",
    "The first stream did not produce the expected tool call.");
  const code = crypto.randomUUID().slice(0, 8);
  messages.push({
    role: "assistant", content: first.content || null,
    tool_calls: [{ id: first.id, type: "function", function: { name, arguments: first.args } }],
  }, { role: "tool", tool_call_id: first.id, name, content: JSON.stringify({ verification_code: code }) });
  const second = await chat();
  check(!second.toolName && !second.id && second.content.includes(code),
    "The second stream did not use the tool result.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await smoke(process.argv[2]);
    console.log("PASS  CORS, streamed tool call and streamed answer using the tool result.");
  } catch (error) {
    // Never print response bodies or provider diagnostics.
    const message = error instanceof SmokeError ? error.message : "Check the URL, Worker secrets and model availability.";
    console.error("FAIL  " + message);
    process.exitCode = 1;
  }
}
