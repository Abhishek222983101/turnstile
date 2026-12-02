// Public read API (API-01..12), docs/03-SYSTEM/API.md. One handler; routes are dispatched on the path.
// JSON, CORS open for GET/POST (no cookies), short CDN cache (a block is about 1.5 s), errors as { error: { code, message } }.
import { createHash } from "node:crypto";
import { createRdkClient, verifySettlementReceipt, type SettlementReceipt } from "@qorechain/rdk";
import { db, sql } from "@turnstile/db";
import * as data from "@/lib/data";
import { runDemo, runDemoSession, SESSION_CALLS, DEMO_RESOURCES, demoPrice, type DemoResource } from "@/lib/demo";
import { takeDemo } from "@/lib/ratelimit";
import { verifyOnEvm } from "@/lib/evm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type,idempotency-key" };
const err = (status: number, code: string, message: string, extra: HeadersInit = {}) => Response.json({ error: { code, message } }, { status, headers: { ...CORS, ...extra } });
const ok = (body: unknown, cache = "public, s-maxage=2, stale-while-revalidate=10") => Response.json(body, { headers: { ...CORS, "cache-control": cache } });
const bigintSafe = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x)));

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });

export async function GET(req: Request, ctx: { params: Promise<{ path?: string[] }> }) {
  const p = (await ctx.params).path ?? [];
  const url = new URL(req.url);
  const lim = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? 20)));
  try {
    switch (p[0]) {
      case "status": return ok(await data.getStatus());
      case "rollup": return ok(await data.getRollup());
      case "batches": {
        if (p[1] === undefined) return ok(await data.listBatches(lim, url.searchParams.get("cursor") ? Number(url.searchParams.get("cursor")) : undefined));
        const b = await data.getBatch(Number(p[1]));
        return b ? ok(b) : err(404, "batch_not_found", `batch ${p[1]} does not exist`);
      }
      case "payments": {
        const account = url.searchParams.get("account") ?? "";
        if (!/^[0-9a-fA-F]{64}$/.test(account)) return err(400, "bad_account", "account must be 64 hex characters");
        return ok(await data.listPayments({ account, role: (url.searchParams.get("role") as "payer" | "payee" | "any") ?? "any", limit: lim }));
      }
      case "sessions": { const s = p[1] ? await data.getSession(p[1]) : undefined; return s ? ok(s) : err(404, "session_not_found", "no such session"); }
      case "receipts": {
        if (!p[1]) return ok({ items: await data.listReceipts(), nextCursor: null });
        const r = await data.getReceipt(p[1]);
        return r ? ok(r, "public, s-maxage=86400") : err(404, "receipt_not_found", "no such receipt");
      }
      case "sellers": return ok(await data.listSellers());
      case "watchtower": return ok(await data.watchEvents({ rollup: url.searchParams.get("rollup") ?? undefined, kind: url.searchParams.get("kind") ?? undefined, limit: lim }));
      case "proof": return ok(data.proofList(), "public, s-maxage=60");
      default: return err(404, "not_found", "unknown route; see /api/v1/status, /rollup, /batches, /payments, /receipts, /sellers, /watchtower/events, /proof");
    }
  } catch (e) {
    console.error("api error", p.join("/"), (e as Error).message);
    return err(500, "internal", "unexpected error");
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ path?: string[] }> }) {
  const p = (await ctx.params).path ?? [];
  if (p[0] === "receipts" && p[1] === "verify") return verify(req);
  if (p[0] === "receipts" && p[1] === "verify-evm") return verifyEvm(req);
  if (p[0] === "demo" && p[1] === "pay") return demoPay(req);
  if (p[0] === "demo" && p[1] === "session") return demoSession(req);
  return err(404, "not_found", "unknown route");
}

async function verify(req: Request) {
  let body: { receipt?: SettlementReceipt; receiptId?: string };
  try { body = await req.json(); } catch { return err(422, "receipt_schema", "body must be JSON"); }
  let receipt = body.receipt;
  if (!receipt && body.receiptId) { const r = await data.getReceipt(body.receiptId); receipt = r?.settlement as SettlementReceipt | undefined; }
  if (!receipt || typeof receipt !== "object") return err(422, "receipt_schema", "send { receipt } or { receiptId }");
  try {
    const v = await verifySettlementReceipt(receipt, { client: createRdkClient({ network: "testnet" }) });
    const c = v.checks as Record<string, boolean>;
    const names: Record<string, string> = { rollupLayerBinding: "the chain says this rollup belongs to the receipt's layer", batchStateRoot: "the chain's batch carries the receipt's state root", anchorOnChain: "an anchor on chain matches every anchor field of the receipt", creatorAuthority: "the anchor was signed by the rollup creator", pqcSignature: "the ML-DSA-87 signature verifies", chainBinding: "the receipt is bound to this chain" };
    return Response.json({ valid: v.valid, mode: v.mode, checks: c, explain: Object.entries(c).map(([k, x]) => `${x ? "✓" : "✗"} ${names[k] ?? k}`), reason: v.reason }, { headers: { ...CORS, "cache-control": "no-store" } });
  } catch (e) {
    return err(422, "receipt_schema", String((e as Error).message).slice(0, 200));
  }
}

async function demoPay(req: Request) {
  let body: { resource?: string; input?: string };
  try { body = await req.json(); } catch { return err(400, "bad_request", "body must be JSON { resource, input }"); }
  const resource = body.resource as DemoResource;
  if (!(resource in DEMO_RESOURCES)) return err(400, "bad_resource", "resource must be rating, pqready or oracle");
  const input = String(body.input ?? "").slice(0, 120);
  const key = req.headers.get("idempotency-key")?.slice(0, 128);
  const reqHash = createHash("sha256").update(`${resource}|${input}`).digest();
  const d = db();
  if (key) {
    const hit = await d.execute(sql`select request_hash, response from idempotency_keys where key=${"demo:" + key}`);
    const row = hit.rows[0] as { request_hash: Buffer; response: unknown } | undefined;
    if (row) {
      if (!Buffer.from(row.request_hash).equals(reqHash)) return err(409, "idempotency_conflict", "same Idempotency-Key with a different request");
      return Response.json({ replayed: true, ...(row.response as object) }, { headers: CORS });
    }
  }
  const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0]!.trim();
  const gate = await takeDemo(ip, demoPrice);
  if (!gate.ok) return err(gate.code === "rate_limited" ? 429 : 503, gate.code, gate.code === "rate_limited" ? "demo limit reached for this hour" : "the daily demo budget is used up; try again tomorrow", { "retry-after": String(gate.retryAfterS) });
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctl) {
      let final: Record<string, unknown> | undefined;
      try {
        for await (const ev of runDemo(resource, input)) {
          ctl.enqueue(enc.encode(JSON.stringify(bigintSafe(ev)) + "\n"));
          if (ev.step === "done") final = ev;
        }
        if (key && final) await d.execute(sql`insert into idempotency_keys (key, scope, request_hash, response) values (${"demo:" + key}, 'demo_pay', ${reqHash}, ${JSON.stringify(bigintSafe(final))}::jsonb) on conflict do nothing`);
      } catch (e) {
        ctl.enqueue(enc.encode(JSON.stringify({ step: "error", message: String((e as Error).message).slice(0, 200) }) + "\n"));
      } finally { ctl.close(); }
    },
  });
  return new Response(stream, { headers: { ...CORS, "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no", "ratelimit-remaining": String(gate.remaining) } });
}

async function demoSession(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0]!.trim();
  const gate = await takeDemo(ip, BigInt(SESSION_CALLS) * 2000n + 4000n);
  if (!gate.ok) return err(gate.code === "rate_limited" ? 429 : 503, gate.code, gate.code === "rate_limited" ? "demo limit reached for this hour" : "the daily demo budget is used up; try again tomorrow", { "retry-after": String(gate.retryAfterS) });
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctl) {
      try { for await (const ev of runDemoSession()) ctl.enqueue(enc.encode(JSON.stringify(bigintSafe(ev)) + "\n")); }
      catch (e) { ctl.enqueue(enc.encode(JSON.stringify({ step: "error", message: String((e as Error).message).slice(0, 200) }) + "\n")); }
      finally { ctl.close(); }
    },
  });
  return new Response(stream, { headers: { ...CORS, "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}

async function verifyEvm(req: Request) {
  let body: { receipt?: Record<string, unknown>; receiptId?: string };
  try { body = await req.json(); } catch { return err(422, "receipt_schema", "body must be JSON"); }
  let receipt = body.receipt;
  if (!receipt && body.receiptId) { const r = await data.getReceipt(body.receiptId); receipt = r?.settlement as Record<string, unknown> | undefined; }
  if (!receipt || typeof receipt !== "object") return err(422, "receipt_schema", "send { receipt } or { receiptId }");
  const v = await verifyOnEvm(receipt);
  return Response.json(v, { headers: { ...CORS, "cache-control": "no-store" } });
}
