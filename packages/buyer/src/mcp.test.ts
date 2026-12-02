import { describe, it, expect } from "vitest";
import { mcpTransport } from "./mcp.ts";
import { HEADER_REQUIRED, HEADER_SIGNATURE, HEADER_RESPONSE, encodePaymentSignatureHeader } from "@turnstile/x402-qorechain";

const required = { x402Version: 2, resource: { url: "u" }, accepts: [{ scheme: "exact", network: "cosmos:qorechain-diana", amount: "1", asset: "uqor", payTo: "x", maxTimeoutSeconds: 60, extra: {} }] };
const server = (async (_u: string, i: RequestInit) => {
  const b = JSON.parse(String(i.body)) as { params: { _meta?: { "x402/payment"?: unknown } } };
  if (!b.params._meta?.["x402/payment"]) return Response.json({ jsonrpc: "2.0", id: 1, result: { isError: true, content: [{ type: "text", text: "{}" }], structuredContent: required } });
  return Response.json({ jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: "{}" }], structuredContent: { envelope: "E", answerHash: "h", payment: { paymentId: "p" } }, _meta: { "x402/payment-response": { success: true, transaction: "TX", network: "cosmos:qorechain-diana" } } } });
}) as unknown as typeof fetch;
const rpc = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "t", arguments: {} } });

describe("mcpTransport", () => {
  it("turns an unpaid tool result into HTTP 402 with the PAYMENT-REQUIRED header", async () => {
    const r = await mcpTransport(server)("http://x/mcp", { method: "POST", body: rpc });
    expect(r.status).toBe(402); expect(r.headers.get(HEADER_REQUIRED)).toBeTruthy();
  });
  it("carries the payment in _meta and returns the sealed answer as 200 with PAYMENT-RESPONSE", async () => {
    const pp = { x402Version: 2, resource: { url: "u" }, accepted: required.accepts[0], payload: { a: 1 } } as never;
    const r = await mcpTransport(server)("http://x/mcp", { method: "POST", body: rpc, headers: { [HEADER_SIGNATURE]: encodePaymentSignatureHeader(pp) } });
    expect(r.status).toBe(200); expect(((await r.json()) as { envelope: string }).envelope).toBe("E"); expect(r.headers.get(HEADER_RESPONSE)).toBeTruthy();
  });
});
