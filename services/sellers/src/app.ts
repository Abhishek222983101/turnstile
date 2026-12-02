// services/sellers — three paid APIs on one Hono app, each behind @turnstile/seller (API-17..19).
import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { isCanonicalQorAddress, type RestClient } from "@qorechain/rdk";
import { honoPaid, type Seller } from "@turnstile/seller";
import { ev, type Logger } from "@turnstile/core";
import { mountMcp, type McpTool } from "./mcp-http.ts";
import { NotFound, ORACLE_QUERIES, oracle, pqReadiness, rateRollup, restReader } from "./data.ts";

export interface SellerSetup { slug: "rating" | "pqready" | "oracle"; seller: Seller; priceUqor: string; address: string; payTo: string }
export interface AppOpts { baseUrl?: string; setups: Record<SellerSetup["slug"], SellerSetup>; rest: RestClient; restUrl: string; log: Logger; version: string; startedAt: string;
  minBondUqor: bigint; watched: (rollupId: string) => Promise<boolean | null>;
  /** rating's supplier: when set, the rating handler BUYS its chain facts from the oracle seller, inside the rollup */
  buyFromOracle?: (query: string) => Promise<{ data: unknown; tx: string; paymentId: string; amount: string } | undefined> }

const err = (c: Context, status: 400 | 404, code: string, message: string) => c.json({ error: code, message }, status);

export function createSellersApp(o: AppOpts) {
  const app = new Hono();
  app.use("*", cors({ origin: "*", exposeHeaders: ["PAYMENT-REQUIRED", "PAYMENT-RESPONSE"], allowHeaders: ["PAYMENT-SIGNATURE", "Content-Type", "mcp-protocol-version", "mcp-session-id", "accept"] }));
  app.use("*", async (c, next) => { const t0 = Date.now(); await next(); ev(o.log, "http", { method: c.req.method, path: new URL(c.req.url).pathname, status: c.res.status, ms: Date.now() - t0 }); });

  app.get("/health", (c) => c.json({ service: "sellers", ok: true, version: o.version, startedAt: o.startedAt, sellers: Object.values(o.setups).map((s) => s.slug) }));
  app.get("/v1/catalogue", (c) => c.json({ network: "cosmos:qorechain-diana", scheme: "exact", asset: "uqor", sellers: [
    { slug: "rating", route: "GET /v1/rating/:rollupId", priceUqor: o.setups.rating.priceUqor, seller: o.setups.rating.address, payTo: o.setups.rating.payTo, example: "/v1/rating/turnstile-1" },
    { slug: "pqready", route: "GET /v1/pqready/:address", priceUqor: o.setups.pqready.priceUqor, seller: o.setups.pqready.address, payTo: o.setups.pqready.payTo, example: "/v1/pqready/" + o.setups.pqready.address },
    { slug: "oracle", route: "GET /v1/oracle/:query", priceUqor: o.setups.oracle.priceUqor, seller: o.setups.oracle.address, payTo: o.setups.oracle.payTo, queries: ORACLE_QUERIES, example: "/v1/oracle/params" },
  ] }));

  // P4.1 sessions: open, inspect, close (the seller redeems the last voucher on close)
  const mgr = (slug: string) => (o.setups as Record<string, SellerSetup>)[slug]?.seller.cfg.sessions;
  app.post("/v1/session/:slug", async (c) => { const m = mgr(c.req.param("slug")); if (!m) return c.json({ error: { code: "not_found", message: "unknown seller" } }, 404);
    const b = await c.req.json().catch(() => null); if (!b) return c.json({ error: { code: "bad_request", message: "JSON body required" } }, 400);
    const r = await m.open(b); return r.error ? c.json({ error: r.error }, r.status as 400 | 402 | 403) : c.json(r.terms!, 200); });
  app.post("/v1/session/:slug/:id/close", async (c) => { const m = mgr(c.req.param("slug")); if (!m) return c.json({ error: { code: "not_found", message: "unknown seller" } }, 404);
    const r = await m.close(c.req.param("id")); return r.error ? c.json({ error: r.error }, r.status as 404 | 502) : c.json({ session: r.session, redeemedTx: r.redeemedTx }, 200); });
  app.get("/v1/session/:slug/:id", async (c) => { const m = mgr(c.req.param("slug")); const s = m && await m.get(c.req.param("id")); return s ? c.json(s) : c.json({ error: { code: "session_not_found", message: "no such session" } }, 404); });

  const spec = (s: SellerSetup, key: string, description: string) => ({ key, priceUqor: s.priceUqor, description });

  // API-17 rollup risk rating (buys chain facts from the oracle seller when wired: agent supply chain)
  const R = o.setups.rating;
  app.get("/v1/rating/:rollupId", honoPaid(R.seller, spec(R, "rating", "Risk rating (0-100) of a QoreChain rollup from live batches, anchors, bond and window"),
    async (c, paid) => {
      const id = c.req.param("rollupId")!;
      const bought = await o.buyFromOracle?.(`rollup/${id}`).catch((e) => { ev(o.log, "supply.failed", { error: (e as Error).message }); return undefined; });
      const rating = await rateRollup(restReader(o.rest), id, { minBondUqor: o.minBondUqor, watched: o.watched });
      return { body: bought ? { ...rating, supplyChain: { supplier: "oracle", payment: bought.paymentId, tx: bought.tx, amountUqor: bought.amount, inputs: ["rollup"] } } : rating };
    },
    async (c) => { const id = c.req.param("rollupId")!; if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(id)) return err(c, 400, "bad_rollup_id", "rollup id: lower-case letters, digits, dashes");
      try { await o.rest.getRollup(id); } catch (e) { if (/404|not found/i.test((e as Error).message)) return err(c, 404, "rollup_not_found", `rollup ${id} does not exist`); throw e; } return undefined; }));

  // API-18 PQ readiness of a qor1 account
  const P = o.setups.pqready;
  app.get("/v1/pqready/:address", honoPaid(P.seller, spec(P, "pqready", "Post-quantum readiness report for a qor1 account"),
    async (c) => ({ body: await pqReadiness(o.rest, o.restUrl, c.req.param("address")!) }),
    async (c) => isCanonicalQorAddress(c.req.param("address")!) ? undefined : err(c, 400, "bad_address", "expected a canonical qor1 address")));

  // API-19 chain oracle
  const O = o.setups.oracle;
  app.get("/v1/oracle/:query{.+}", honoPaid(O.seller, spec(O, "oracle", "Raw QoreChain facts as JSON (params, rollups, batches, inbox, anchors, balances)"),
    async (c) => ({ body: await oracle(o.rest, c.req.param("query")!) }),
    async (c) => { const q = c.req.param("query")!; const [k] = q.split("/"); if (!["params", "height", "rollups", "rollup", "batches", "inbox", "anchors", "balance", "pqc"].includes(k!)) return err(c, 404, "unknown_query", `try: ${ORACLE_QUERIES.join(", ")}`); return undefined; }));

  // hosted MCP server that charges per tool call (x402 over MCP)
  const tools: McpTool[] = [
    { name: "rollup_risk_rating", seller: "rating", description: "Risk rating (0-100) of a QoreChain rollup from its live batches, anchors, bond and window.", props: { rollup_id: { type: "string", description: "rollup id, e.g. turnstile-1" } }, required: ["rollup_id"],
      check: (a) => /^[a-z0-9][a-z0-9-]{0,62}$/.test(a.rollup_id!) ? undefined : "rollup id: lower-case letters, digits, dashes",
      run: async (a) => { const bought = await o.buyFromOracle?.(`rollup/${a.rollup_id}`).catch(() => undefined); const rating = await rateRollup(restReader(o.rest), a.rollup_id!, { minBondUqor: o.minBondUqor, watched: o.watched }); return bought ? { ...rating, supplyChain: { supplier: "oracle", payment: bought.paymentId, tx: bought.tx } } : rating; } },
    { name: "pq_readiness", seller: "pqready", description: "Post-quantum readiness report for a qor1 account.", props: { address: { type: "string", description: "a qor1 address" } }, required: ["address"],
      check: (a) => isCanonicalQorAddress(a.address!) ? undefined : "expected a canonical qor1 address", run: (a) => pqReadiness(o.rest, o.restUrl, a.address!) },
    { name: "chain_oracle", seller: "oracle", description: "Raw QoreChain facts as JSON (params, height, rollups, rollup/<id>, balance/<qor1>, pqc/<qor1>).", props: { query: { type: "string", description: "params | height | rollups | rollup/<id> | batches/<id> | inbox/<id> | anchors/<id> | balance/<qor1> | pqc/<qor1>" } }, required: ["query"],
      check: (a) => ["params", "height", "rollups", "rollup", "batches", "inbox", "anchors", "balance", "pqc"].includes(a.query!.split("/")[0]!) ? undefined : "unknown query", run: (a) => oracle(o.rest, a.query!) },
  ];
  mountMcp(app, { setups: o.setups, tools, base: o.baseUrl ?? "", log: o.log, version: o.version });

  app.onError((e, c) => {
    if (e instanceof NotFound) return c.json({ error: "not_found", message: e.message }, 404);
    ev(o.log, "error", { path: new URL(c.req.url).pathname, error: e.message });
    if (/REST .* failed: (5\d\d|429)/.test(e.message)) return c.json({ error: "chain_unavailable", message: "QoreChain's REST endpoint did not answer; nothing was charged, try again" }, 503, { "Retry-After": "3" });
    return c.json({ error: "internal", message: "unexpected error" }, 500);
  });
  return app;
}
