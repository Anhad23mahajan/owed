import test from "node:test";
import assert from "node:assert/strict";
import { MODEL, ORIGINS, DEV_ORIGINS, LOCAL_WORKER } from "../config.mjs";
import { handle } from "../worker.mjs";
import { smoke } from "../smoke.mjs";

const base = "https://owed-proxy.example.workers.dev/v1";
const endpoint = base + "/chat/completions";
const origin = ORIGINS[0];
const ip = "192.0.2.1";
const data = { model: MODEL, stream: true, messages: [{ role: "user", content: "Hello" }] };
function environment(reserve = () => ({ allowed: true })) {
  return {
    AI_ACCOUNT_ID: "a".repeat(32), AI_TOKEN: "fixture-token", IP_HASH_KEY: "b".repeat(32),
    QUOTA: { getByName(name) {
      assert.equal(name, "all-sites");
      return { reserve };
    } },
  };
}
function post(body = data, headers = {}, url = endpoint) {
  return new Request(url, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": ip, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
const sse = body => new Response(body, {
  headers: { "Content-Type": "text/event-stream; charset=utf-8", "Set-Cookie": "untrusted=1" },
});
const ok = () => sse("data: [DONE]\n\n");

test("exact site allowlist, including preflight and trusted-origin errors", async () => {
  assert.equal(ORIGINS.length, 3);
  assert.equal(new Set(ORIGINS).size, 3);
  assert.ok(ORIGINS.every(value => /^https:\/\/[a-z0-9-]+\.pages\.dev$/.test(value)));
  const preflight = (Origin, headers = "Content-Type") => new Request(endpoint, {
    method: "OPTIONS", headers: { Origin, "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": headers },
  });
  for (const origin of ORIGINS) {
    const response = await handle(preflight(origin), {});
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
    assert.equal(response.headers.get("Access-Control-Allow-Methods"), "POST");
    assert.equal(response.headers.get("Access-Control-Allow-Headers"), "Content-Type");
  }
  for (const origin of ["null", "", "https://untrusted.test", ...DEV_ORIGINS,
    ORIGINS[0] + ".test", ORIGINS[0] + ":123", ORIGINS[0] + "/"]) {
    const response = await handle(preflight(origin), { ALLOW_LOCAL: "1" });
    assert.equal(response.status, 403);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
    assert.equal((await handle(post(data, { Origin: origin }), environment(), ok)).status, 403);
  }
  assert.equal((await handle(preflight(origin, "Content-Type, Authorization"), {})).status, 403);
  assert.equal((await handle(new Request(endpoint), {})).status, 403);
  assert.equal((await handle(post(data, {}, endpoint.replace("https:", "http:")), {}, ok)).status, 403);
});

test("local origins require the explicit dev flag and local Worker URL", async () => {
  for (const Origin of DEV_ORIGINS) {
    const local = () => post(data, { Origin }, LOCAL_WORKER + "/v1/chat/completions");
    assert.equal((await handle(local(), environment(), ok)).status, 403);
    assert.equal((await handle(local(), { ...environment(), ALLOW_LOCAL: "1" }, ok)).status, 200);
    assert.equal((await handle(post(data, { Origin }), { ...environment(), ALLOW_LOCAL: "1" }, ok)).status, 403);
  }
});

test("invalid routes, bodies, headers, tools and models consume no quota", async () => {
  let used = 0;
  const env = environment(() => { used++; return { allowed: true }; });
  const invalid = [
    [new Request(endpoint, { headers: { Origin: origin } }), 405],
    [post(data, {}, endpoint + "?x=1"), 404],
    [post(data, {}, base + "/models"), 404],
    [post(data, { Authorization: "Bearer visitor" }), 400],
    [post(data, { "Content-Type": "text/plain" }), 415],
    [post(data, { "Content-Encoding": "gzip" }), 415],
    [post("{"), 400],
    [post("null"), 400],
    [post("a".repeat(65_537)), 413],
    [post(data, { "Content-Length": "999999" }), 413],
    [post({ ...data, messages: [{ role: "user", content: "₹".repeat(22_000) }] }), 413],
  ];
  for (const change of [
    { stream: false }, { model: "another" }, { messages: [] },
    { messages: [{ role: "user", content: [{ type: "image" }] }] },
    { messages: [{ role: "tool", content: "missing id" }] },
    { messages: [{ role: "assistant", content: null, tool_calls: [{}] }] },
    { tools: [{ type: "web_search" }] }, { n: 2 }, { tool_choice: "required" },
    { max_completion_tokens: 50000 }, { sly_data: {} },
  ]) invalid.push([post({ ...data, ...change }), 400]);
  for (const [request, status] of invalid) {
    const response = await handle(request, env, ok);
    assert.equal(response.status, status);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
  }
  assert.equal(used, 0);
});

test("provider URL, model and token cap are fixed, with no incoming credentials forwarded", async () => {
  const env = environment();
  const wire = 'data: {"choices":[{"delta":{"content":"₹400"}}]}\n\ndata: [DONE]\n\n';
  const request = post({ ...data, max_tokens: 90000 }, { Cookie: "private=1", "X-API-Key": "visitor" });
  const response = await handle(request, env, async (url, init) => {
    assert.equal(url, "https://api.cloudflare.com/client/v4/accounts/" + env.AI_ACCOUNT_ID + "/ai/v1/chat/completions");
    assert.equal(init.redirect, "error");
    assert.equal(init.method, "POST");
    assert.deepEqual(init.headers, { Authorization: "Bearer fixture-token", Accept: "text/event-stream",
      "Content-Type": "application/json" });
    assert.deepEqual(JSON.parse(init.body), { ...data, max_tokens: 768, reasoning_effort: "low" });
    return sse(wire);
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Set-Cookie"), null);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(await response.text(), wire);
});

test("quota sees only daily HMACs of the trusted IP and returns plain 429s before inference", async () => {
  const keys = [];
  let upstreamCalls = 0;
  const env = environment(hash => { keys.push(hash); return { denied: "site", retry: 3600 }; });
  for (const [index, address] of [ip, ip, "192.0.2.2"].entries()) {
    const req = post(data, { "CF-Connecting-IP": address, "X-Forwarded-For": "198.51.100." + index });
    const res = await handle(req, env, () => { upstreamCalls++; return ok(); });
    assert.equal(res.status, 429);
    assert.equal(res.headers.get("Retry-After"), "3600");
    assert.match(res.headers.get("Content-Type"), /^text\/plain/);
    assert.match(await res.text(), /allowance/);
  }
  assert.equal(keys.length, 3);
  assert.equal(keys[0], keys[1]);
  assert.notEqual(keys[0], keys[2]);
  assert.ok(keys.every(k => !k.includes(ip) && k.length === 44));
  assert.equal(upstreamCalls, 0);

  // IPv6 addresses in one /64 are one visitor; another /64 is a different one.
  const seen = [];
  const env6 = environment(hash => { seen.push(hash); return { denied: "site", retry: 1 }; });
  for (const address of ["2001:db8:1:2::1", "2001:DB8:1:2:ffff:ffff:ffff:ffff", "2001:db8:1:3::1"]) {
    await handle(post(data, { "CF-Connecting-IP": address }), env6, () => ok());
  }
  assert.equal(seen[0], seen[1]);
  assert.notEqual(seen[0], seen[2]);
});

test("missing secrets, missing trusted IP and broken counter fail closed", async () => {
  for (const key of ["AI_TOKEN", "AI_ACCOUNT_ID", "IP_HASH_KEY", "QUOTA"]) {
    const env = environment();
    delete env[key];
    assert.equal((await handle(post(), env, ok)).status, 503);
  }
  const req = post();
  req.headers.delete("CF-Connecting-IP");
  assert.equal((await handle(req, environment(), ok)).status, 503);
  assert.equal((await handle(post(), environment(() => ({})), ok)).status, 503);
});

test("provider failures retain CORS and drop all sensitive diagnostics", async () => {
  const secret = "DO-NOT-LEAK";
  for (const [send, status] of [
    [() => new Response(secret, { status: 429 }), 429],
    [() => new Response(secret, { status: 403 }), 502],
    [() => new Response(secret, { status: 302 }), 502],
    [() => new Response(secret, { status: 200 }), 502],
    [() => { throw new Error(secret); }, 503],
  ]) {
    const response = await handle(post(), environment(), send);
    assert.equal(response.status, status);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
    const error = await response.text();
    assert.ok(error.length < 160 && !error.includes(secret));
  }
});

function splitStream(chunks, done = true) {
  const wire = chunks.map(delta => "data: " + JSON.stringify({ choices: [{ delta }] }) + "\r\n\r\n")
    .join("") + (done ? "data: [DONE]\r\n\r\n" : "");
  const bytes = new TextEncoder().encode(wire);
  return sse(new ReadableStream({ start(controller) {
    for (let i = 0; i < bytes.length; i += 7) controller.enqueue(bytes.subarray(i, i + 7));
    controller.close();
  } }));
}

test("smoke client completes two streamed turns through the handler with a simulated provider", async () => {
  let calls = 0;
  const send = (_url, init) => {
    const { messages, tools, tool_choice } = JSON.parse(init.body);
    assert.equal(tool_choice, "auto");
    const name = tools[0].function.name;
    if (++calls === 1) {
      return splitStream([
        { tool_calls: [{ index: 0, type: "function", id: "abc", function: { name, arguments: "{" } }] },
        { tool_calls: [{ index: 0, function: { arguments: "}" } }] },
      ]);
    }
    const reply = messages.at(-1);
    assert.equal(reply.tool_call_id, "abc");
    assert.equal(reply.role, "tool");
    assert.equal(messages.at(-2).tool_calls[0].function.arguments, "{}");
    return splitStream([{ content: JSON.parse(reply.content).verification_code }]);
  };
  await smoke(base, (url, init) => {
    const req = new Request(url, init);
    req.headers.set("CF-Connecting-IP", ip);
    return handle(req, environment(), send);
  });
  assert.equal(calls, 2);
});

test("smoke client rejects truncated streams and incorrect tool responses", async () => {
  const run = (done) => smoke(base, (url, init) => {
    const req = new Request(url, init);
    req.headers.set("CF-Connecting-IP", ip);
    return handle(req, environment(), () => splitStream([{ content: "Unexpected" }], done));
  });
  await assert.rejects(run(false), /Missing/);
  await assert.rejects(run(true), /expected tool/);
});
