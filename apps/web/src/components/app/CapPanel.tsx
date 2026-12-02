"use client";

/* Agent spend caps. Reads the policy from the AgentSpendCap contract (QoreChain EVM) through the facilitator and asks the contract
   "would this payment pass?" — the same call the facilitator makes before it settles anything. */
import { useEffect, useState } from "react";
import { BadgeCheck, ShieldX, LoaderCircle } from "lucide-react";

type Policy = { owner: string; perCallUqor: string; dailyUqor: string; expiresAt: number; revoked: boolean; exists: boolean; sellers: number };
type Seller = { slug: string; payTo: string };
const qor = (u: string) => `${(Number(u) / 1e6).toFixed(3)} QOR`;

export function CapPanel({ agent, contract, sellers }: { agent: string; contract: string; sellers: Seller[] }) {
  const [policy, setPolicy] = useState<Policy>();
  const [seller, setSeller] = useState(sellers[0]?.payTo ?? "");
  const [amount, setAmount] = useState("120000");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ ok: boolean; reason: string }>();
  const [err, setErr] = useState<string>();
  useEffect(() => { fetch(`/api/v1/cap/policy/${agent}`).then((r) => r.json()).then((j) => j.policy ? setPolicy(j.policy) : setErr(j.error?.message)).catch(() => setErr("could not read the contract")); }, [agent]);
  async function ask() {
    setBusy(true); setRes(undefined); setErr(undefined);
    try { const r = await fetch(`/api/v1/cap/check?agent=${agent}&seller=${seller}&amount=${amount}`); const j = await r.json(); if (!r.ok) throw new Error(j?.error?.message ?? `HTTP ${r.status}`); setRes(j); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  const state = !policy ? "reading the contract…" : !policy.exists ? "no policy (no limit)" : policy.revoked ? "revoked" : "active";
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="border border-hairline bg-surface p-5">
        <p className="text-[13px] uppercase tracking-[0.08em] text-muted-foreground">Policy held by the chain</p>
        <p className="mt-2 font-display text-[28px] leading-none">{state}</p>
        {policy?.exists && <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13.5px]">
          <dt className="text-muted-foreground">per call</dt><dd className="font-mono">{qor(policy.perCallUqor)}</dd>
          <dt className="text-muted-foreground">per 24 h</dt><dd className="font-mono">{qor(policy.dailyUqor)}</dd>
          <dt className="text-muted-foreground">sellers</dt><dd className="font-mono">{policy.sellers === 0 ? "any" : `${policy.sellers} allowed`}</dd>
          <dt className="text-muted-foreground">expires</dt><dd className="font-mono">{policy.expiresAt ? new Date(policy.expiresAt * 1000).toISOString() : "never"}</dd>
          <dt className="text-muted-foreground">owner</dt><dd className="break-all font-mono text-[12px]">{policy.owner}</dd>
        </dl>}
        <p className="mt-4 break-all font-mono text-[11.5px] text-muted-foreground">agent {agent}<br />contract {contract}</p>
      </div>
      <div className="border border-hairline bg-surface p-5">
        <p className="text-[13px] uppercase tracking-[0.08em] text-muted-foreground">Would this payment pass?</p>
        <label className="mt-3 block text-[13px]">Seller
          <select value={seller} onChange={(e) => setSeller(e.target.value)} className="mt-1 block w-full border border-hairline bg-background px-2 py-2 font-mono text-[12.5px]">
            {sellers.map((s) => <option key={s.payTo} value={s.payTo}>{s.slug}</option>)}
            <option value={"00".repeat(32)}>a seller not on the list</option>
          </select></label>
        <label className="mt-3 block text-[13px]">Amount (uqor)
          <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} className="mt-1 block w-full border border-hairline bg-background px-2 py-2 font-mono text-[12.5px]" /></label>
        <div className="mt-2 flex gap-2 text-[12px]">{["120000", "150000", "150001", "6000000"].map((a) => <button key={a} onClick={() => setAmount(a)} className="border border-hairline px-2 py-1 font-mono hover:bg-muted">{a}</button>)}</div>
        <button onClick={ask} disabled={busy || !amount} className="mt-4 inline-flex h-11 items-center gap-2 rounded-[3px] bg-foreground px-5 text-[14px] font-medium text-background disabled:opacity-50">
          {busy && <LoaderCircle className="size-4 animate-spin" />} Ask the contract</button>
        {res && <p className={`mt-4 flex items-center gap-2 text-[14px] ${res.ok ? "text-[var(--good)]" : "text-[var(--risk)]"}`}>{res.ok ? <BadgeCheck className="size-5" /> : <ShieldX className="size-5" />}{res.ok ? `allowed (${res.reason})` : `refused: ${res.reason}`}</p>}
        {err && <p className="mt-3 text-[13px] text-[var(--risk)]">{err}</p>}
      </div>
    </div>
  );
}
