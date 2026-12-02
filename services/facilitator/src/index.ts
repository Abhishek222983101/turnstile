// services/facilitator — see docs/03-SYSTEM/SYSTEM-ARCHITECTURE.md §8. Health endpoint only until its build phase.
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { loadEnv } from "@turnstile/core";

const env = loadEnv();
const app = new Hono();
const startedAt = new Date().toISOString();
app.get("/health", (c) => c.json({ service: "facilitator", ok: true, rollupId: env.ROLLUP_ID, network: env.QORE_CHAIN_ID, startedAt }));
serve({ fetch: app.fetch, port: env.PORT }, (i) => console.log(`facilitator listening on :${i.port}`));
