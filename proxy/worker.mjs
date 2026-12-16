import { MODEL, ORIGINS, DEV_ORIGINS, LOCAL_WORKER } from "./config.mjs";

const MAX_BYTES = 64 * 1024;
const TOKEN_CAP = 768;
const encoder = new TextEncoder();
const NO_AI = "Free AI is unavailable. Try again later or use your own key in AI model settings.";
const DAILY_LIMIT = "Today's free AI allowance is used up. Try tomorrow or add your own key in AI model settings.";

function plain(headers, status, message, retry) {
  return new Response(message, {
    status,
    headers: {
      ...headers,
      "Content-Type": "text/plain; charset=utf-8",
      ...(retry ? { "Retry-After": String(retry) } : {}),
    },
  });
}

function mediaType(headers) {
  return headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
}

// Enforce the actual wire size even when a sender omits Content-Length.
async function readBounded(request) {
  if (Number(request.headers.get("Content-Length")) > MAX_BYTES) return undefined;
  if (!request.body) return null;
  const reader = request.body.getReader();
  const bytes = new Uint8Array(MAX_BYTES);
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (size + value.length > MAX_BYTES) {
      await reader.cancel().catch(() => {});
      return undefined;
    }
    bytes.set(value, size);
    size += value.length;
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)));
}

const object = x => x !== null && typeof x === "object" && !Array.isArray(x);
const string = x => typeof x === "string";
const validName = x => string(x) && /^[a-zA-Z0-9_-]{1,64}$/.test(x);
const only = (obj, keys) => object(obj) && Object.keys(obj).every(k => keys.includes(k));

function validCall(call) {
  return only(call, ["type", "id", "function"]) && call.type === "function"
    && string(call.id) && call.id.length > 0 && only(call.function, ["name", "arguments"])
    && validName(call.function.name) && string(call.function.arguments);
}

function validMessage(m) {
  if (!object(m)) return false;
  if (m.role === "tool") {
    return only(m, ["role", "content", "tool_call_id", "name"]) && string(m.content)
      && string(m.tool_call_id) && m.tool_call_id.length > 0
      && (m.name === undefined || validName(m.name));
  }
  if (m.role === "assistant" && m.tool_calls !== undefined) {
    return only(m, ["role", "content", "tool_calls"])
      && (m.content === null || string(m.content)) && Array.isArray(m.tool_calls)
      && m.tool_calls.length > 0 && m.tool_calls.length <= 32 && m.tool_calls.every(validCall);
  }
  return ["system", "user", "assistant"].includes(m.role) && string(m.content)
    && only(m, ["role", "content"]);
}

function validTool(tool) {
  const fn = tool?.function;
  return only(tool, ["type", "function"]) && tool.type === "function"
    && only(fn, ["name", "description", "parameters"]) && validName(fn.name)
    && (fn.description === undefined || string(fn.description)) && object(fn.parameters);
}

// Only the fields used by the challenge runner may reach the provider.
// The browser cannot add further completions, built-in tools or routing options.
function providerBody(body) {
  if (!only(body, ["model", "stream", "messages", "tools", "tool_choice", "max_tokens"])
      || body.model !== MODEL || body.stream !== true || !Array.isArray(body.messages)
      || !body.messages.length || body.messages.length > 128 || !body.messages.every(validMessage)
      || (body.tool_choice !== undefined && body.tool_choice !== "auto")) return null;
  const { messages, tools } = body;
  if (tools !== undefined && (!Array.isArray(tools) || tools.length > 32 || !tools.every(validTool))) {
    return null;
  }
  return JSON.stringify({
    model: MODEL, messages, stream: true, max_tokens: TOKEN_CAP, reasoning_effort: "low",
    ...(tools?.length ? { tools, tool_choice: "auto" } : {}),
  });
}

// One IPv6 user usually holds a whole /64, so count the /64, not each address.
function visitorNetwork(ip) {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [head, tail] = ip.toLowerCase().split("%")[0].split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left
    : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return groups.slice(0, 4).map(g => parseInt(g || "0", 16).toString(16)).join(":") + "::/64";
}

async function dailyVisitor(ip, secret) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const day = Math.floor(Date.now() / 86_400_000);
  const hash = await crypto.subtle.sign("HMAC", key, encoder.encode(`${day}/${ip}`));
  return btoa(String.fromCharCode(...new Uint8Array(hash)));
}

function deadline(ms) {
  if (AbortSignal.timeout) return AbortSignal.timeout(ms);
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}

export async function handle(request, env, send) {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  const headers = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin",
  };
  const local = env.ALLOW_LOCAL === "1" && url.origin === LOCAL_WORKER;
  if ((!local && url.protocol !== "https:") || !(local ? DEV_ORIGINS : ORIGINS).includes(origin)) {
    return plain(headers, 403, "Origin not allowed.");
  }
  headers["Access-Control-Allow-Origin"] = origin;
  if (url.pathname !== "/v1/chat/completions" || url.search) {
    return plain(headers, 404, "Unknown endpoint.");
  }
  if (request.method === "OPTIONS") {
    const method = request.headers.get("Access-Control-Request-Method");
    const requested = request.headers.get("Access-Control-Request-Headers") || "";
    if ((method && method !== "POST") ||
        requested.split(",").some(k => k.trim() && k.trim().toLowerCase() !== "content-type")) {
      return plain(headers, 403, "Unsupported preflight.");
    }
    return new Response(null, { status: 204, headers: {
      ...headers, "Access-Control-Allow-Methods": "POST",
      "Access-Control-Allow-Headers": "Content-Type",
    } });
  }
  if (request.method !== "POST") {
    return plain({ ...headers, Allow: "POST, OPTIONS" }, 405, "Use POST.");
  }
  if (request.headers.has("Authorization")) {
    return plain(headers, 400, "This endpoint does not accept visitor keys.");
  }
  if (mediaType(request.headers) !== "application/json" || request.headers.has("Content-Encoding")) {
    return plain(headers, 415, "Use uncompressed JSON.");
  }
  let data;
  try {
    data = await readBounded(request);
  } catch {
    return plain(headers, 400, "Invalid JSON.");
  }
  if (data === undefined) return plain(headers, 413, "Chat too long. Start a new conversation.");
  try {
    const body = providerBody(data);
    if (!body) return plain(headers, 400, "Unsupported chat request or model.");
    const ip = local ? "loopback" : request.headers.get("CF-Connecting-IP");
    if (!ip || !/^[a-f\d]{32}$/i.test(env.AI_ACCOUNT_ID)
        || !env.AI_TOKEN?.trim() || !(env.IP_HASH_KEY?.length >= 32)) {
      return plain(headers, 503, NO_AI);
    }
    const visitor = await dailyVisitor(visitorNetwork(ip), env.IP_HASH_KEY);
    const quota = await env.QUOTA.getByName("all-sites").reserve(visitor);
    if (!quota?.allowed) {
      if (!quota?.denied) return plain(headers, 503, NO_AI);
      const message = quota.denied === "minute" ? "Too many AI calls. Try again in a minute." : DAILY_LIMIT;
      return plain(headers, 429, message, quota.retry);
    }
    const target = `https://api.cloudflare.com/client/v4/accounts/${env.AI_ACCOUNT_ID}/ai/v1/chat/completions`;
    const upstream = await send(target, {
      method: "POST", redirect: "error", signal: deadline(30_000),
      headers: {
        "Authorization": `Bearer ${env.AI_TOKEN}`,
        "Content-Type": "application/json", "Accept": "text/event-stream",
      },
      body,
    });
    if (upstream.status !== 200 || !upstream.body || mediaType(upstream.headers) !== "text/event-stream") {
      await upstream.body?.cancel().catch(() => {});
      return upstream.status === 429
        ? plain(headers, 429, "Free AI has reached its provider limit. Try later or use your own key.")
        : plain(headers, 502, NO_AI);
    }
    // Preserve SSE bytes, including tool-call deltas split between chunks.
    return new Response(upstream.body, {
      headers: { ...headers, "Content-Type": "text/event-stream; charset=utf-8" },
    });
  } catch {
    // Never echo provider diagnostics, requests, tokens or stack traces.
    return plain(headers, 503, NO_AI);
  }
}

export default { fetch: (request, env) => handle(request, env, fetch) };
