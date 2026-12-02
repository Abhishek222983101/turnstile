// Hosted MCP server that CHARGES per tool call (x402 over MCP). Anyone's agent can point an MCP client at POST /mcp; a tool call without
// payment returns the signed quote as the tool result (isError + structuredContent = PaymentRequired), the client retries the same call with
// `_meta["x402/payment"]` (or a PAYMENT-SIGNATURE header), the seller settles it through the facilitator inside the rollup and returns the
// answer SEALED to the buyer's registered ML-KEM key. Stateless JSON-RPC over HTTP: no session, no SSE.
import type { Hono } from "hono";
import { isCanonicalQorAddress } from "@qorechain/rdk";
import type { PaymentPayload } from "@x402/core/types";
import { canonicalJson, utf8, ev, type Logger } from "@turnstile/core";
import { decodePaymentSignatureHeader, encodePaymentRequiredHeader, HEADER_SIGNATURE } from "@turnstile/x402-qorechain";
import type { Request1 } from "@turnstile/seller";
import type { SellerSetup } from "./app.ts";

export interface McpTool { name: string; seller: SellerSetup["slug"]; description: string; props: Record<string, { type: "string"; description: string }>; required: string[]; check: (a: Record<string, string>) => string | undefined; run: (a: Record<string, string>) => Promise<unknown> }

const rpcOk = (id: unknown, result: unknown) => ({ jsonrpc: "2.0" as const, id, result });
const rpcErr = (id: unknown, code: number, message: string) => ({ jsonrpc: "2.0" as const, id, error: { code, message } });

export function mountMcp(app: Hono, o: { setups: Record<SellerSetup["slug"], SellerSetup>; tools: McpTool[]; base: string; log: Logger; version: string }) {
  const tools = new Map(o.tools.map((t) => [t.name, t]));
  const listing = () => o.tools.map((t) => ({ name: t.name, description: `${t.description} Costs ${o.setups[t.seller].priceUqor} uqor per call (x402, paid inside the Turnstile rollup); the answer is sealed to your ML-KEM key.`,
    inputSchema: { type: "object", properties: t.props, required: t.required }, _meta: { "x402/price": { amount: o.setups[t.seller].priceUqor, asset: "uqor", network: "cosmos:qorechain-diana", scheme: "exact", payTo: o.setups[t.seller].payTo } } }));

  async function callTool(id: unknown, params: { name?: string; arguments?: Record<string, unknown>; _meta?: Record<string, unknown> }, headerSig: string | undefined) {
    const t = tools.get(String(params.name ?? ""));
    if (!t) return rpcErr(id, -32602, `unknown tool ${String(params.name)}`);
    const args: Record<string, string> = {};
    for (const k of Object.keys(t.props)) if (params.arguments?.[k] !== undefined) args[k] = String(params.arguments[k]);
    const missing = t.required.filter((k) => !args[k]);
    const bad = missing.length ? `missing argument: ${missing.join(", ")}` : t.check(args);
    if (bad) return rpcOk(id, { isError: true, content: [{ type: "text", text: `${bad}. Nothing was charged.` }] }); // a bad request never costs money
    const setup = o.setups[t.seller];
    const r: Request1 = { method: "POST", url: `${o.base}/mcp`, path: `/mcp/tools/${t.name}`, query: "", body: utf8(canonicalJson({ name: t.name, arguments: args })), header: () => undefined };
    const route = { key: t.seller, priceUqor: setup.priceUqor, description: `MCP tool ${t.name}` };
    const raw = params._meta?.["x402/payment"] as PaymentPayload | undefined;
    let payload = raw;
    if (!payload && headerSig) { try { payload = decodePaymentSignatureHeader(headerSig); } catch { return rpcErr(id, -32602, "PAYMENT-SIGNATURE is not base64 JSON"); } }
    const required = async (error?: string, message?: string) => {
      const ch = await setup.seller.challenge(r, route, error);
      return rpcOk(id, { isError: true, content: [{ type: "text", text: JSON.stringify({ error: error ?? "payment_required", message: message ?? "payment required", ...ch.required }) }],
        structuredContent: { error: error ?? "payment_required", message, ...ch.required }, _meta: { "x402/payment-required-header": encodePaymentRequiredHeader(ch.required) } });
    };
    if (!payload) return required();
    const out = await setup.seller.paid(r, route, payload, async () => ({ body: await t.run(args) }));
    if (out.kind === "refused") return required(out.reason, out.message);
    if (out.kind === "failed") return rpcOk(id, { isError: true, content: [{ type: "text", text: out.message }] });
    const resp = { ...out.settle, extra: { ...(out.settle.extra ?? {}), paymentId: out.paid.paymentId, quoteId: out.paid.quoteId, answerHash: out.sealed.answerHash } };
    const sealed = { ...out.sealed, payment: { paymentId: out.paid.paymentId, quoteId: out.paid.quoteId, transaction: out.settle.transaction, responseSig: out.responseSig } };
    ev(o.log, "mcp.paid", { tool: t.name, tx: out.settle.transaction, paymentId: out.paid.paymentId });
    return rpcOk(id, { content: [{ type: "text", text: JSON.stringify(sealed) }], structuredContent: sealed, _meta: { "x402/payment-response": resp } });
  }

  async function handle(m: { jsonrpc?: string; id?: unknown; method?: string; params?: Record<string, unknown> }, headerSig: string | undefined) {
    const id = m.id ?? null;
    switch (m.method) {
      case "initialize": return rpcOk(id, { protocolVersion: String((m.params as { protocolVersion?: string } | undefined)?.protocolVersion ?? "2025-03-26"), capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "turnstile-hosted", version: o.version }, instructions: "Paid tools. Call a tool; the first result is a signed x402 quote. Retry the same call with _meta[\"x402/payment\"] (use @turnstile/buyer: payMcp). Answers are sealed to your registered ML-KEM key." });
      case "ping": return rpcOk(id, {});
      case "tools/list": return rpcOk(id, { tools: listing() });
      case "tools/call": return callTool(id, (m.params ?? {}) as never, headerSig);
      default: return m.id === undefined ? undefined : rpcErr(id, -32601, `method not found: ${String(m.method)}`);
    }
  }

  app.post("/mcp", async (c) => {
    const body = await c.req.json().catch(() => undefined) as unknown;
    if (!body) return c.json(rpcErr(null, -32700, "parse error"), 400);
    const sig = c.req.header(HEADER_SIGNATURE);
    if (Array.isArray(body)) { const rs = (await Promise.all(body.map((m) => handle(m, sig)))).filter(Boolean); return rs.length ? c.json(rs) : c.body(null, 202); }
    const res = await handle(body as never, sig);
    return res ? c.json(res) : c.body(null, 202);
  });
  app.get("/mcp", (c) => c.json({ name: "turnstile-hosted", transport: "streamable-http (stateless JSON)", post: `${o.base}/mcp`, tools: o.tools.map((t) => t.name), payment: "x402 exact, network cosmos:qorechain-diana, asset uqor", docs: "https://github.com/Abhishek222983101/turnstile/blob/main/docs/03-SYSTEM/API.md" }, 200));
  void isCanonicalQorAddress;
}
