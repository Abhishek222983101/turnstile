// Pay a HOSTED MCP server that charges per tool call (services/sellers /mcp). The exchange is the normal x402 one, carried over MCP JSON-RPC:
// the first tools/call returns the signed quote as the tool result, the retry carries the payment in `_meta["x402/payment"]`, and the answer
// comes back sealed to this buyer's ML-KEM key. `payMcp` adapts that to Buyer.fetch so the same checks (quote signature on chain, spend policy,
// ML-DSA-44 payment, sealed answer) run unchanged.
import { decodePaymentSignatureHeader, encodePaymentRequiredHeader, encodePaymentResponseHeader, HEADER_REQUIRED, HEADER_RESPONSE, HEADER_SIGNATURE } from "@turnstile/x402-qorechain";
import type { Buyer, PaidResult } from "./buyer.ts";

type Rpc = { result?: { isError?: boolean; content?: { text: string }[]; structuredContent?: Record<string, unknown>; _meta?: Record<string, unknown> }; error?: { code: number; message: string } };

export function mcpTransport(base: typeof fetch = fetch): typeof fetch {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as { params?: { _meta?: Record<string, unknown> } } & Record<string, unknown>;
    const headers = new Headers(init?.headers); const sig = headers.get(HEADER_SIGNATURE);
    if (sig) { body.params = { ...(body.params ?? {}), _meta: { ...(body.params?._meta ?? {}), "x402/payment": decodePaymentSignatureHeader(sig) } }; headers.delete(HEADER_SIGNATURE); }
    headers.set("content-type", "application/json"); headers.set("accept", "application/json");
    const r = await base(url as string, { method: "POST", headers, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})) as Rpc;
    const res = j.result;
    if (j.error) return Response.json({ error: j.error.message }, { status: 400 });
    if (res?.isError && res.structuredContent?.accepts) return new Response(JSON.stringify(res.structuredContent), { status: 402, headers: { [HEADER_REQUIRED]: encodePaymentRequiredHeader(res.structuredContent as never), "content-type": "application/json" } });
    if (res?.isError) return Response.json({ error: res.content?.[0]?.text ?? "tool error" }, { status: 400 });
    const settle = res?._meta?.["x402/payment-response"];
    return new Response(JSON.stringify(res?.structuredContent ?? {}), { status: 200, headers: { "content-type": "application/json", ...(settle ? { [HEADER_RESPONSE]: encodePaymentResponseHeader(settle as never) } : {}) } });
  }) as typeof fetch;
}

/** One paid tool call against a hosted MCP server. */
export function payMcp(buyer: Buyer, endpoint: string, tool: string, args: Record<string, string>, f?: typeof fetch): Promise<PaidResult> {
  const rpc = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: tool, arguments: args } };
  return buyer.fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(rpc) }, mcpTransport(f));
}
