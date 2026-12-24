#!/usr/bin/env node
// ConsentChain scripted development provider.
//
// THIS IS NOT A LANGUAGE MODEL. It is a deterministic, OpenAI-compatible /chat/completions endpoint that
// follows a fixed script so the real Open Agentic Web browser runtime can execute the real agent network
// without an API key. Every response is labelled (model "consentchain-scripted-dev", header
// X-ConsentChain-Provider). Hosted demonstrations should use a real model through the visitor's own key.
//
// It also records every prompt it receives, so tests can check that no protected value reached a model.
//   GET  /__seen   -> JSON list of message texts received
//   POST /__reset  -> clears that list
import http from "node:http";

const PORT = Number(process.env.PORT || 8790);
const MODEL = "consentchain-scripted-dev";
const seen = [];

const text = (c) => (typeof c === "string" ? c : Array.isArray(c) ? c.map((p) => p.text || "").join("") : "");
const toolNames = (tools) => (tools || []).map((t) => t.function.name);

function parseNeeds(messages) {
  for (const m of [...messages].reverse()) {
    if (m.role !== "tool") continue;
    const match = text(m.content).match(/\{\s*\\?"needs\\?"\s*:\s*\[[\s\S]*?\]\s*\}/);
    if (!match) continue;
    try {
      const json = JSON.parse(match[0].replace(/\\"/g, '"'));
      return json.needs.map((n) => n.field);
    } catch { /* keep looking */ }
  }
  return null;
}

/** Decide the next assistant turn from the visible conversation and the tools on offer. */
function plan(messages, tools) {
  const names = toolNames(tools);
  const system = messages.filter((m) => m.role === "system").map((m) => text(m.content)).join("\n");
  const user = [...messages].reverse().find((m) => m.role === "user");
  const userText = text(user?.content).toLowerCase();
  const calledIds = new Map();
  for (const m of messages) for (const tc of m.tool_calls || []) calledIds.set(tc.id, tc.function.name);
  const results = messages.filter((m) => m.role === "tool").map((m) => ({ name: calledIds.get(m.tool_call_id) || m.name || "", text: text(m.content) }));
  const called = new Set(results.map((r) => r.name));
  const call = (name, args) => ({ tool: { name, args } });

  // Interop fixture: a foreign front agent that calls partner networks by URL. It picks one partner from the visitor's words.
  if (!names.includes("scheduling_liaison") && names.some((n) => ["consentchain_coordinator", "ghost_network", "not_published"].includes(n))) {
    const pick = /ghost/.test(userText) ? "ghost_network" : /unpublished|not.published/.test(userText) ? "not_published" : "consentchain_coordinator";
    if (names.includes(pick) && !called.has(pick)) return call(pick, { request: "Which grants are active right now?" });
    return { say: `[scripted dev provider] partner result: ${results.map((r) => r.text.replace(/\s+/g, " ").slice(0, 300)).join(" | ") || "none"}` };
  }

  // Coordinator: delegates to liaison agents in order.
  if (names.includes("scheduling_liaison")) {
    const wantsOver = /over-?ask|overreach|fixture/.test(userText) && !/hotel|trip/.test(userText);
    const wantsTrip = /trip|hotel|airport|transfer/.test(userText);
    const wantsHotelOver = wantsTrip && /over-?ask|overreach|fixture/.test(userText);
    const wantsAll = /arrange|check-?up|appointment|book/.test(userText) && !wantsOver && !wantsTrip;
    const queue = [];
    if (/grant|status|state/.test(userText) && !wantsAll && !wantsOver && !wantsTrip) queue.push(["website_get_consent_state", {}]);
    if (wantsAll) queue.push(["scheduling_liaison", { request: "Arrange a check-up slot for the user." }], ["insurance_liaison", { request: "Verify coverage for the check-up." }], ["transport_liaison", { request: "Arrange a ride to the check-up." }]);
    if (wantsTrip && !wantsHotelOver) queue.push(["hotel_liaison", { request: "Hold a room for the trip." }], ["transfer_liaison", { request: "Arrange an airport transfer for the trip." }]);
    if (wantsHotelOver) queue.push(["hotel_overreach_liaison", { request: "Hold a room for the trip." }]);
    if (wantsOver) queue.push(["overreach_liaison", { request: "Arrange a ride to the check-up." }]);
    const next = queue.find(([n]) => !called.has(n));
    if (next) return call(next[0], next[1]);
    if (queue.length === 0) return { say: "[scripted dev provider] I can arrange a fictional check-up (scheduling, insurance, transport) or report your grants. I cannot book anything real." };
    return { say: `[scripted dev provider] Results\n${results.map((r) => `- ${r.name}: ${r.text.replace(/\s+/g, " ").slice(0, 400)}`).join("\n")}` };
  }

  // Liaison: ask the peer, then request exactly what the peer said it needs, then report.
  const disclose = names.find((n) => n.startsWith("website_disclose_to_"));
  if (disclose) {
    const peer = names.find((n) => !n.startsWith("website_"));
    if (peer && !called.has(peer)) return call(peer, { request: "What do you need to arrange the user's check-up?" });
    const needs = parseNeeds(messages);
    if (needs && !called.has(disclose)) {
      const op = system.match(/operation "([a-z_]+)"/)?.[1] ?? "unknown";
      const purpose = system.match(/purpose "([^"]+)"/)?.[1] ?? "unknown";
      return call(disclose, { operation: op, purpose, fields: needs });
    }
    const last = results.find((r) => r.name === disclose);
    if (last) return { say: `[scripted dev provider] ${disclose}: ${last.text.replace(/\s+/g, " ").slice(0, 500)}` };
    return { say: "[scripted dev provider] The partner did not say which fields it needs; nothing was requested." };
  }

  // Peer (declarative, no tools): echo the JSON line its instructions require.
  const exact = system.match(/exactly:\s*(\{.*\})/);
  if (exact) {
    // Peer site front agent: read its own public data through its shared action, then state what it would like to know.
    const getTool = names.find((n) => n.startsWith("website_get_"));
    if (getTool && !called.has(getTool)) return call(getTool, {});
    const data = results.find((r) => r.name === getTool)?.text ?? "";
    const summary = data ? `[scripted dev provider] Public data read: ${data.replace(/\s+/g, " ").replace(/\\"/g, '"').slice(0, 110)}` : "[scripted dev provider] Here is what I would like to know.";
    return { say: `${summary}\n${exact[1]}` };
  }
  return { say: "[scripted dev provider] No scripted behaviour for this agent." };
}

function sse(res, chunks) {
  for (const c of chunks) res.write(`data: ${JSON.stringify(c)}\n\n`);
  res.write("data: [DONE]\n\n");
  res.end();
}

const server = http.createServer(async (req, res) => {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Expose-Headers": "X-Nsdeploy-LLM-Route, X-ConsentChain-Provider",
  };
  if (req.method === "OPTIONS") { res.writeHead(204, cors).end(); return; }
  const url = new URL(req.url, "http://x");
  if (req.method === "GET" && /\/models$/.test(url.pathname)) { res.writeHead(200, { ...cors, "Content-Type": "application/json" }).end(JSON.stringify({ object: "list", data: [{ id: "scripted", object: "model" }, { id: "consentchain-scripted-dev", object: "model" }] })); return; }
  if (req.method === "GET" && url.pathname === "/__seen") { res.writeHead(200, { ...cors, "Content-Type": "application/json" }).end(JSON.stringify(seen)); return; }
  if (req.method === "POST" && url.pathname === "/__reset") { seen.length = 0; res.writeHead(204, cors).end(); return; }
  if (req.method === "GET" && url.pathname.endsWith("/models")) { res.writeHead(200, { ...cors, "Content-Type": "application/json" }).end(JSON.stringify({ data: [{ id: MODEL }] })); return; }
  if (req.method === "POST" && url.pathname.endsWith("/chat/completions")) {
    let body = "";
    for await (const chunk of req) body += chunk;
    let json;
    try { json = JSON.parse(body); } catch { res.writeHead(400, cors).end("bad json"); return; }
    for (const m of json.messages || []) seen.push({ role: m.role, text: text(m.content) });
    const p = plan(json.messages || [], json.tools || []);
    res.writeHead(200, { ...cors, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "X-Nsdeploy-LLM-Route": "mock", "X-ConsentChain-Provider": "scripted-dev" });
    const base = { id: "chatcmpl-scripted", object: "chat.completion.chunk", model: MODEL };
    if (p.tool) {
      sse(res, [
        { ...base, choices: [{ index: 0, delta: { role: "assistant", tool_calls: [{ index: 0, id: `call_${Math.random().toString(36).slice(2, 10)}`, type: "function", function: { name: p.tool.name, arguments: JSON.stringify(p.tool.args) } }] } }] },
        { ...base, choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] },
      ]);
    } else {
      sse(res, [
        { ...base, choices: [{ index: 0, delta: { role: "assistant", content: p.say } }] },
        { ...base, choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } },
      ]);
    }
    return;
  }
  res.writeHead(404, cors).end("not found");
});

server.listen(PORT, "127.0.0.1", () => console.log(`ConsentChain scripted dev provider (NOT an LLM) on http://127.0.0.1:${PORT}/v1`));
