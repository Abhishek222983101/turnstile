// Hono adapter: `app.get("/v1/rating/:id", seller.hono(route, handler))`.
import type { Context, Handler } from "hono";
import { HEADER_REQUIRED, HEADER_RESPONSE, HEADER_SIGNATURE, decodePaymentSignatureHeader, encodePaymentRequiredHeader, encodePaymentResponseHeader } from "@turnstile/x402-qorechain";
import type { Seller, RouteSpec, Paid, Request1 } from "./seller.ts";

export async function toRequest1(c: Context): Promise<Request1> {
  const u = new URL(c.req.url);
  const body = ["GET", "HEAD"].includes(c.req.method) ? new Uint8Array() : new Uint8Array(await c.req.raw.clone().arrayBuffer());
  return { method: c.req.method, url: c.req.url, path: u.pathname, query: u.search.replace(/^\?/, ""), body, header: (n) => c.req.header(n) };
}

export type Handler1 = (c: Context, paid: Paid) => Promise<{ body: unknown; mimeType?: string }>;

/** `pre` validates the request BEFORE any quote or payment (a bad parameter must never cost money). */
export function honoPaid(seller: Seller, route: RouteSpec, handler: Handler1, pre?: (c: Context) => Promise<Response | undefined>): Handler {
  const expose = { "access-control-expose-headers": `${HEADER_REQUIRED}, ${HEADER_RESPONSE}` };
  return async (c) => {
    const bad = await pre?.(c);
    if (bad) return bad;
    const r = await toRequest1(c);
    const challenge = async (error?: string, status: 402 | 409 = 402, extra?: Record<string, unknown>) => {
      const ch = await seller.challenge(r, route, error);
      return c.json({ error: error ?? "payment_required", message: error ? undefined : "payment required", ...extra, accepts: ch.required.accepts }, status, { [HEADER_REQUIRED]: encodePaymentRequiredHeader(ch.required), ...expose });
    };
    const header = c.req.header(HEADER_SIGNATURE);
    if (!header) return challenge();
    let payload;
    try { payload = decodePaymentSignatureHeader(header); } catch { return c.json({ error: "invalid_payload", message: "PAYMENT-SIGNATURE is not base64 JSON" }, 422); }
    const out = await seller.paid(r, route, payload, (p) => handler(c, p));
    if (out.kind === "refused") return challenge(out.reason, out.status === 409 ? 409 : 402, { message: out.message, ...(out.expectedNonce ? { expectedNonce: out.expectedNonce } : {}) });
    if (out.kind === "failed") return c.json({ error: out.status === 503 ? "unavailable" : "answer_failed", message: out.message }, out.status as 502 | 503, out.settle ? { [HEADER_RESPONSE]: encodePaymentResponseHeader(out.settle), ...expose } : {});
    const { settle, sealed, responseSig, paid } = out;
    const resp = { ...settle, extra: { ...(settle.extra ?? {}), paymentId: paid.paymentId, quoteId: paid.quoteId, answerHash: sealed.answerHash } };
    return c.json({ ...sealed, payment: { paymentId: paid.paymentId, quoteId: paid.quoteId, transaction: settle.transaction, responseSig } }, 200,
      { [HEADER_RESPONSE]: encodePaymentResponseHeader(resp), ...expose });
  };
}
