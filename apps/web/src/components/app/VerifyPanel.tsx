"use client";

/* Receipt verifier. Sends a real settlement receipt to POST /api/v1/receipts/verify, which re-reads the chain (rdk verifySettlementReceipt,
   mode "chain"). The Tamper switch changes ONE character of the state root before sending, so you can watch real checks fail. */
import { useEffect, useState } from "react";
import { BadgeCheck, ShieldX, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

type Receipt = Record<string, unknown>;
type Evm = { verified: boolean; contract: string; creatorKey: { registered: boolean; proven: boolean; pubkeyBytes: string }; error?: string };
type Result = { valid: boolean; mode: string; checks: Record<string, boolean>; explain: string[]; reason?: string };

export function VerifyPanel({ receipts }: { receipts: { receiptId: string; batchIndex: number }[] }) {
  const [id, setId] = useState(receipts[0]?.receiptId ?? "");
  const [receipt, setReceipt] = useState<Receipt>();
  const [tamper, setTamper] = useState(false);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result>();
  const [err, setErr] = useState<string>();
  const [evm, setEvm] = useState<Evm>();
  const [busyEvm, setBusyEvm] = useState(false);
  useEffect(() => {
    if (!id) return;
    setReceipt(undefined); setRes(undefined); setEvm(undefined);
    fetch(`/api/v1/receipts/${id}`).then((r) => r.json()).then((j) => setReceipt(j.settlement)).catch(() => setErr("could not load the receipt"));
  }, [id]);

  async function verifyEvm() {
    if (!receipt) return;
    setBusyEvm(true); setErr(undefined); setEvm(undefined);
    const body = structuredClone(receipt) as Receipt;
    if (tamper) { const r = String(body.stateRoot); body.stateRoot = r.slice(0, -1) + (r.endsWith("0") ? "1" : "0"); }
    try {
      const r = await fetch("/api/v1/receipts/verify-evm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ receipt: body }) });
      const j = await r.json(); if (!r.ok) throw new Error(j?.error?.message ?? `HTTP ${r.status}`); setEvm(j);
    } catch (e) { setErr((e as Error).message); } finally { setBusyEvm(false); }
  }
  async function verify() {
    if (!receipt) return;
    setBusy(true); setErr(undefined); setRes(undefined);
    const body = structuredClone(receipt) as Receipt;
    if (tamper) { const r = String(body.stateRoot); body.stateRoot = r.slice(0, -1) + (r.endsWith("0") ? "1" : "0"); }
    try {
      const r = await fetch("/api/v1/receipts/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ receipt: body }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error?.message ?? `HTTP ${r.status}`);
      setRes(j);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  if (!receipts.length) return <p className="text-[14px] text-muted-foreground">No settlement receipt yet: one is built for each batch once its challenge window has closed.</p>;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,360px)_1fr]">
      <div className="border border-hairline bg-surface p-5">
        <label htmlFor="rc" className="font-mono text-[12px] text-muted-foreground">Settlement receipt</label>
        <select id="rc" value={id} onChange={(e) => setId(e.target.value)} className="mt-2 h-11 w-full border border-hairline-strong bg-background px-3 text-[14px]">
          {receipts.map((r) => <option key={r.receiptId} value={r.receiptId}>Batch {r.batchIndex} · {r.receiptId.slice(0, 8)}</option>)}
        </select>
        <label className="mt-4 flex cursor-pointer items-start gap-3 text-[14px]">
          <input type="checkbox" checked={tamper} onChange={(e) => setTamper(e.target.checked)} className="mt-1 size-4 accent-[var(--risk)]" />
          <span><span className="font-medium">Tamper</span><span className="block text-[12.5px] leading-5 text-muted-foreground">Change one character of the state root before verifying.</span></span>
        </label>
        <button onClick={verify} disabled={busy || !receipt} className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[3px] bg-foreground text-[15px] font-medium text-background hover:opacity-90 disabled:opacity-60">
          {busy ? <><LoaderCircle className="size-4 animate-spin" /> Checking the chain…</> : "Verify on chain"}
        </button>
        <button onClick={verifyEvm} disabled={busyEvm || !receipt} className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[3px] border border-hairline-strong bg-surface text-[15px] font-medium hover:bg-muted disabled:opacity-60">
          {busyEvm ? <><LoaderCircle className="size-4 animate-spin" /> Asking the contract…</> : "Verify in Solidity (EVM)"}
        </button>
        {err && <p role="alert" className="mt-3 text-[13px] text-[var(--risk)]">{err}</p>}
        <p className="mt-3 text-[12px] leading-5 text-muted-foreground">Checked by the RDK's <code className="font-mono">verifySettlementReceipt</code> in chain mode: every field is re-read from QoreChain, so a made-up receipt cannot pass. Also verifiable from the command line and in Solidity (see the proof page).</p>
      </div>
      <div>
        {!res && !evm && <div className="grid h-full min-h-40 place-items-center border border-dashed border-hairline-strong p-6 text-center text-[14px] text-muted-foreground">{receipt ? "Press Verify. Then switch Tamper on and press it again." : "Loading the receipt…"}</div>}
        {evm && (
          <div className={cn("mb-4 border p-5", evm.verified ? "border-[var(--good)] bg-[var(--good-soft)]" : "border-[var(--risk)] bg-[var(--risk-soft)]")} aria-live="polite" data-testid="evm-result">
            <p className="flex items-center gap-2 font-display text-[24px] leading-none">{evm.verified ? <><BadgeCheck className="size-5 text-[var(--good)]" /> VALID in Solidity</> : <><ShieldX className="size-5 text-[var(--risk)]" /> NOT VALID in Solidity</>}</p>
            <p className="mt-3 text-[13px] leading-6">The contract <a className="font-mono text-[12px] underline underline-offset-2" href={`https://dashboard.qorechain.io/explorer/address/${evm.contract}`} target="_blank" rel="noreferrer">{evm.contract.slice(0, 10)}…</a> rebuilt the anchor message from the receipt and checked the creator's ML-DSA-87 signature with the chain's <code className="font-mono">pqcVerify</code> precompile. The creator's key on chain: registered {String(evm.creatorKey.registered)}, possession proven {String(evm.creatorKey.proven)}, {evm.creatorKey.pubkeyBytes} bytes.{evm.error ? ` (${evm.error})` : ""}</p>
          </div>
        )}
        {res && (
          <div className={cn("border p-5", res.valid ? "border-[var(--good)] bg-[var(--good-soft)]" : "border-[var(--risk)] bg-[var(--risk-soft)]")} aria-live="polite">
            <p className="flex items-center gap-2 font-display text-[28px] leading-none">{res.valid ? <><BadgeCheck className="size-6 text-[var(--good)]" /> VALID</> : <><ShieldX className="size-6 text-[var(--risk)]" /> NOT VALID</>}<span className="ml-2 font-mono text-[12px] text-muted-foreground">mode {res.mode}</span></p>
            <ul className="mt-4 grid gap-1.5 text-[13.5px]">{res.explain.map((x) => <li key={x} className={cn("flex gap-2", x.startsWith("✗") && "font-medium text-[var(--risk)]")}>{x}</li>)}</ul>
            {res.reason && <p className="mt-3 font-mono text-[12px] text-muted-foreground">{res.reason}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
