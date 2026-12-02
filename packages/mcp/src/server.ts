#!/usr/bin/env tsx
// turnstile-mcp: stdio MCP server. Add to Claude Code with:  claude mcp add turnstile -- pnpm --filter @turnstile/mcp start
// Env: TURNSTILE_ROLE (key role, default buyer-a) · TURNSTILE_MCP_MODE=session|exact · TURNSTILE_DAILY_MAX_UQOR · TURNSTILE_PER_CALL_MAX_UQOR
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { TOOLS, TurnstileMcp } from "./tools.ts";

const t = TurnstileMcp.fromEnv();
const server = new McpServer({ name: "turnstile", version: "0.1.0" });
for (const tool of TOOLS) {
  const shape = Object.fromEntries(Object.entries(tool.args).map(([k, v]) => [k, z.string().describe(`${v.description} (e.g. ${v.example})`)]));
  server.registerTool(tool.name, { description: tool.description, inputSchema: shape }, async (a: Record<string, string>) => {
    const r = await t.call(tool, a);
    return { content: [{ type: "text" as const, text: r.text }], isError: r.isError };
  });
}
server.registerTool("turnstile_status", { description: "Free. Which Turnstile account pays, the spending limits in force, how much was spent today and which sessions are open.", inputSchema: {} },
  async () => ({ content: [{ type: "text" as const, text: JSON.stringify(t.status(), null, 2) }] }));
const stop = async () => { const r = await t.closeAll().catch(() => []); if (r.length) console.error("turnstile-mcp: redeemed", JSON.stringify(r)); process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop); process.stdin.on("end", stop);
await server.connect(new StdioServerTransport());
console.error(`turnstile-mcp ready: account ${t.buyer.key.address}, mode ${t.mode}`);
