"use client";

/* "12 payments, 2 chain transactions": the demo buyer opens a real session, makes 12 paid calls with signed vouchers, and the seller redeems
   them in one post. Every counter below is driven by real events streamed from POST /api/v1/demo/session. */
import { useState } from "react";
import { ArrowRight, CircleAlert, ExternalLink, LoaderCircle } from "lucide-react";

const EXPLORER = "https://dashboard.qorechain.io/explorer/tx/";
type Ev = { step: string; [k: string]: unknown };
const N = 12;

export function SessionDemo() {
  const [events, setEvents] = useState<Ev[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const calls = events.filter((e) => e.step === "call");
  const funded = events.find((e) => e.step === "funded");
  const settled = events.find((e) => e.step === "settled");
  const opened = events.find((e) => e.step === "opened");
  const chainTx = (funded ? 1 : 0) + (settled?.redeemTx ? 1 : 0);

  async function run() {
    setBusy(true); setError(undefined); setEvents([]);
    try {
      const res = await fetch("/api/v1/demo/session", { method: "POST" });
      if (!res.ok || !res.body) { const j = await res.json().catch(() => ({})); throw new Error(j?.error?.message ?? `HTTP ${res.status}`); }
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = "";
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (!line) continue;
          const ev = JSON.parse(line) as Ev;
          if (ev.step === "error") throw new Error(String(ev.message));
          setEvents((e) => [...e, ev]);
        }
      }
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  const link = (h: unknown) => <a className="underline underline-offset-2" href={EXPLORER + String(h)} target="_blank" rel="noreferrer">{String(h).slice(0, 12)}… <ExternalLink className="inline size-3" /></a>;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_1fr]">
      <div className="border border-hairline bg-surface p-5">
        <p className="font-mono text-[12px] text-muted-foreground">Session of {N} calls</p>
        <p className="mt-3 text-[14px] leading-6">Instead of settling every call, the agent funds a session once and signs a <strong className="font-medium">voucher</strong> per call (0.002 QOR each). The seller checks each voucher locally and redeems the last one in a single post.</p>
        <button onClick={run} disabled={busy} className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[3px] bg-foreground text-[15px] font-medium text-background hover:opacity-90 disabled:opacity-60">
          {busy ? <><LoaderCircle className="size-4 animate-spin" /> Running a session…</> : <>Run {N} calls <ArrowRight className="size-4" /></>}
        </button>
        <p className="mt-3 text-[12.5px] leading-5 text-muted-foreground">About 30 seconds: opening the session waits for the funding transfer to land on QoreChain; the calls themselves take about a second each.</p>
        {error && <p role="alert" className="mt-3 flex items-start gap-2 border border-[var(--risk)] bg-[var(--risk-soft)] px-3 py-2 text-[13px]"><CircleAlert className="mt-0.5 size-4 shrink-0 text-[var(--risk)]" />{error}</p>}
      </div>
      <div>
        <div className="grid grid-cols-2 gap-3">
          <div className="border border-hairline bg-surface p-4"><p className="font-display text-[40px] leading-none">{calls.length}<span className="text-[20px] text-muted-foreground"> / {N}</span></p><p className="mt-2 text-[13.5px]">paid calls</p></div>
          <div className="border border-hairline bg-surface p-4"><p className="font-display text-[40px] leading-none">{chainTx}</p><p className="mt-2 text-[13.5px]">chain transactions for them</p></div>
        </div>
        <ol className="mt-4 grid gap-2 text-[13.5px]" aria-live="polite">
          {funded && <li className="border border-hairline bg-surface px-3 py-2">Funded the session account with {(Number(funded.amountUqor) / 1e6).toFixed(3)} QOR · {link(funded.tx)} <span className="text-muted-foreground">(chain tx 1)</span></li>}
          {opened && <li className="border border-hairline bg-surface px-3 py-2">Seller signed the session terms (ML-DSA-87) · credit limit {(Number(opened.creditLimitUqor) / 1e6).toFixed(3)} QOR</li>}
          {calls.length > 0 && <li className="border border-hairline bg-surface px-3 py-2"><div className="flex flex-wrap gap-1">{calls.map((c) => <span key={String(c.i)} title={`call ${c.i}: ${c.ms} ms · cumulative ${c.cumulativeUqor} uqor`} className="inline-flex h-6 min-w-12 items-center justify-center bg-[var(--good-soft)] px-1.5 font-mono text-[11px] text-[var(--good)]">{Math.round(Number(c.ms))} ms</span>)}</div>
            <span className="mt-1 block text-[12px] text-muted-foreground">each box is one paid call, answered after a local voucher check, no chain wait</span></li>}
          {settled && <li className="border border-[var(--good)] bg-[var(--good-soft)] px-3 py-2">Seller redeemed all {String(settled.calls)} vouchers ({(Number(settled.paidUqor) / 1e6).toFixed(3)} QOR) in one post · {settled.redeemTx ? <>{link(settled.redeemTx)} <span className="text-muted-foreground">(chain tx 2)</span></> : "waiting for the transaction"}</li>}
        </ol>
        {settled && <p className="mt-4 border border-hairline-strong bg-surface p-4 text-[14px] leading-6"><strong className="font-medium">{String(settled.calls)} payments, {String(settled.chainTransactions)} chain transactions.</strong> Settling each call separately would have used {String(settled.calls)} posts (and about 13 seconds each today). The seller's risk was never more than the session's credit limit, and the buyer's was exactly what it funded.</p>}
      </div>
    </div>
  );
}
