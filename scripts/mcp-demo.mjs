// Drives the Turnstile MCP server over stdio exactly like Claude Code would: list tools, call a paid tool, read the result.
//   node scripts/mcp-demo.mjs [role=buyer-b] [mode=session]
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const [role = "buyer-b", mode = "session"] = process.argv.slice(2);
const transport = new StdioClientTransport({ command: "npx", args: ["tsx", "packages/mcp/src/server.ts"], env: { ...process.env, TURNSTILE_ROLE: role, TURNSTILE_MCP_MODE: mode }, stderr: "inherit" });
const c = new Client({ name: "demo-client", version: "1.0.0" }); await c.connect(transport);
const tools = await c.listTools(); console.log("tools:", tools.tools.map((t) => t.name).join(", "));
const t0 = Date.now();
const r1 = await c.callTool({ name: "rollup_risk_rating", arguments: { rollupId: "turnstile-1" } }); console.log(`\n1st call (${Date.now() - t0} ms, includes opening the session):\n` + r1.content[0].text.slice(0, 500) + "\n…\n" + r1.content[0].text.split("\n— ").pop());
const t1 = Date.now(); const r2 = await c.callTool({ name: "pq_readiness", arguments: { address: "qor14hk7glhlegyyhl3lszwyp82jyuvl8a7aszy49p" } }); console.log(`\n2nd call (${Date.now() - t1} ms): isError=${!!r2.isError}`);
const t2 = Date.now(); const r3 = await c.callTool({ name: "rollup_risk_rating", arguments: { rollupId: "turnstile-1" } }); console.log(`3rd call (${Date.now() - t2} ms): isError=${!!r3.isError}`);
console.log("\nstatus:", (await c.callTool({ name: "turnstile_status", arguments: {} })).content[0].text);
await c.close();
