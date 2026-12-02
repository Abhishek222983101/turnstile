import { PageHero } from "@/components/landing/PageHero";
import { Frame } from "@/components/landing/Frame";
import { REPO } from "@/data/evidence";

export const metadata = { title: "Integrate · Turnstile" };

const SELLER = `import { Hono } from "hono";
import { Seller, honoPaid } from "@turnstile/seller";

const seller = new Seller({ slug: "my-api", chainId: "qorechain-diana", rollupId: "turnstile-1", rest, identity, payTo,
  facilitatorUrl: "https://facilitator-production-7f4aa7c5.up.railway.app", facilitatorToken, quotes });

app.get("/v1/answer/:q", honoPaid(seller, { key: "answer", priceUqor: "120000", description: "My answer" },
  async (c) => ({ body: await compute(c.req.param("q")) })));   // unpaid callers get HTTP 402 with a signed quote`;
const BUYER = `import { Buyer } from "@turnstile/buyer";

const buyer = new Buyer({ role: "buyer-a", policy: { perCallMaxUqor: 100_000n, dailyMaxUqor: 5_000_000n, allowSellers: ["qor1…"] } });
const r = await buyer.fetch("https://api.example.com/v1/answer/42");   // 402 → pay → sealed answer opened locally
console.log(r.data, r.paid?.l1Tx);`;

const MCP = `# a HOSTED MCP server that charges per tool call (x402 over MCP)
curl -s -X POST https://sellers-production-9b830a21.up.railway.app/mcp -H 'content-type: application/json' \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'

# pay and call from your agent (opens the answer sealed to your key)
import { Buyer, payMcp } from "@turnstile/buyer";
const r = await payMcp(new Buyer({ role: "buyer-a" }), "https://sellers-production-9b830a21.up.railway.app/mcp", "pq_readiness", { address: "qor1…" });`;
const CAP = `// an owner with a registered ML-DSA-87 key sets the agent's limit on chain (EVM tx); the facilitator then refuses payments that break it
AgentSpendCap(0x16c2cb5600d37195C88fde5327771652b1d02dFd).setPolicy(agentAccountId, perCallUqor, dailyUqor, expiresAt, sellerPayToIds);
// anyone can read or test it: GET /api/v1/cap/policy/:agent   GET /api/v1/cap/check?agent=&seller=&amount=`;

export default function Page() {
  return (
    <>
      <PageHero eyebrow="Integrate" title="One middleware line with a price.">Sellers add a route with a price; buyers use a client with a spending policy. Both are in the repo and run today against the live facilitator.</PageHero>
      <Frame inner="py-12 md:py-16">
        <div className="grid gap-8 lg:grid-cols-2">
          <div><h2 className="font-display text-[30px] leading-none">Sell an API</h2><pre className="mt-4 overflow-x-auto border border-hairline bg-surface p-4 font-mono text-[12px] leading-5">{SELLER}</pre></div>
          <div><h2 className="font-display text-[30px] leading-none">Pay for one</h2><pre className="mt-4 overflow-x-auto border border-hairline bg-surface p-4 font-mono text-[12px] leading-5">{BUYER}</pre>
            <p className="mt-4 text-[13.5px] leading-6 text-muted-foreground">The wire format is x402 v2 (<code className="font-mono">PAYMENT-REQUIRED</code>, <code className="font-mono">PAYMENT-SIGNATURE</code>, <code className="font-mono">PAYMENT-RESPONSE</code>) on network <code className="font-mono">cosmos:qorechain-diana</code>, so any x402 client can pay by adding our scheme.</p></div>
        </div>
        <div className="mt-10 grid gap-8 lg:grid-cols-2">
          <div><h2 className="font-display text-[30px] leading-none">Charge MCP callers</h2><pre className="mt-4 overflow-x-auto border border-hairline bg-surface p-4 font-mono text-[12px] leading-6">{MCP}</pre></div>
          <div><h2 className="font-display text-[30px] leading-none">Limit an agent on chain</h2><pre className="mt-4 overflow-x-auto border border-hairline bg-surface p-4 font-mono text-[12px] leading-6">{CAP}</pre>
            <p className="mt-4 text-[13.5px] leading-6 text-muted-foreground"><a className="underline" href="/app/caps">Spend caps</a> · <a className="underline" href="/app/zk">zero-knowledge fee audit</a> · <a className="underline" href="/app/exit">exit files</a> · <a className="underline" href="/app/sellers">fee split</a></p></div>
        </div>
        <p className="mt-10 text-[14px] text-muted-foreground">Source: <a className="underline" href={`${REPO}/tree/main/packages/seller`}>packages/seller</a> · <a className="underline" href={`${REPO}/tree/main/packages/buyer`}>packages/buyer</a> · <a className="underline" href={`${REPO}/blob/main/docs/03-SYSTEM/TRD.md`}>the x402 binding spec (TRD)</a></p>
      </Frame>
    </>
  );
}
