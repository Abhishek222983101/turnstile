"use client";

/* The judge path: pay for one real call and watch the system light up. Every step is a real event from the capped demo buyer
   (POST /api/v1/demo/pay streams them); every link goes to a real transaction. Answers are opened on our server with the demo
   buyer's key and labelled as such. */
import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, CircleAlert, ExternalLink, LoaderCircle } from "lucide-react";
import { Architecture, type NodeId } from "./Architecture";
import { cn } from "@/lib/utils";
import { EXACT_PRICE_QOR } from "@/lib/price";

const EXPLORER = "https://dashboard.qorechain.io/explorer/tx/";
type Ev = { step: string; ms?: number; [k: string]: unknown };
const APIS = [
  { id: "rating", name: "Rollup risk rating", input: "turnstile-1", label: "Rollup id", hint: "any QoreChain rollup id" },
  { id: "pqready", name: "Wallet PQ readiness", input: "qor14hk7glhlegyyhl3lszwyp82jyuvl8a7aszy49p", label: "qor1 address", hint: "any qor1 address" },
  { id: "oracle", name: "Chain oracle", input: "params", label: "Query", hint: "params · height · rollups · batches/turnstile-1" },
] as const;
const ACTIVE: Record<string, NodeId[]> = { "402": ["buyer", "seller"], signed: ["buyer", "seller", "facilitator"], settled: ["facilitator", "inbox"], answer: ["inbox", "seller", "buyer"], done: ["buyer", "seller", "facilitator", "inbox"] };
const TITLE: Record<string, string> = { "402": "Seller answered 402 with a signed quote", signed: "Buyer verified the quote and signed the payment (ML-DSA-44)", settled: "Facilitator checked and posted it to the rollup inbox", answer: "Seller sealed the answer to the buyer's key (ML-KEM-1024)", done: "Buyer opened the answer" };

export function Playground() {
  const [api, setApi] = useState<(typeof APIS)[number]>(APIS[0]);
  const [input, setInput] = useState<string>(APIS[0].input);
  const [events, setEvents] = useState<Ev[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const key = useRef<string>("");
  const last = events.at(-1);
  const done = events.find((e) => e.step === "done");

  async function pay() {
    setBusy(true); setError(undefined); setEvents([]);
    key.current = crypto.randomUUID();
    try {
      const res = await fetch("/api/v1/demo/pay", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": key.current }, body: JSON.stringify({ resource: api.id, input }) });
      if (!res.ok || !res.body) { const j = await res.json().catch(() => ({})); throw new Error(j?.error?.message ?? `HTTP ${res.status}`); }
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = "";
      for (;;) {
        const { value, done: d } = await reader.read(); if (d) break;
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
  const settled = events.find((e) => e.step === "settled");
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,380px)_1fr]">
      <div className="border border-hairline bg-surface p-5">
        <p className="font-mono text-[12px] text-muted-foreground">1 · choose a paid API</p>
        <div className="mt-3 grid gap-2" role="radiogroup" aria-label="Paid API">
          {APIS.map((a) => (
            <button key={a.id} role="radio" aria-checked={api.id === a.id} disabled={busy} onClick={() => { setApi(a); setInput(a.input); }}
              className={cn("flex items-center justify-between border px-3 py-2.5 text-left text-[14px] transition-colors", api.id === a.id ? "border-signal bg-[var(--brand-soft)]" : "border-hairline hover:border-hairline-strong")}>
              <span>{a.name}</span><span className="font-mono text-[12px] text-muted-foreground">{EXACT_PRICE_QOR} QOR</span>
            </button>
          ))}
        </div>
        <label className="mt-4 block text-[13px] text-muted-foreground" htmlFor="pg-input">{api.label}</label>
        <input id="pg-input" value={input} onChange={(e) => setInput(e.target.value)} disabled={busy} spellCheck={false} placeholder={api.hint}
          className="mt-1 h-11 w-full border border-hairline-strong bg-background px-3 font-mono text-[13px] outline-none focus:border-signal" />
        <button onClick={pay} disabled={busy || !input.trim()} className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[3px] bg-foreground text-[15px] font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-60">
          {busy ? <><LoaderCircle className="size-4 animate-spin" /> Paying…</> : <>Pay {EXACT_PRICE_QOR} QOR <ArrowRight className="size-4" /></>}
        </button>
        <p className="mt-3 text-[12.5px] leading-5 text-muted-foreground">No wallet needed. A capped demo buyer pays for you (10 calls an hour per visitor). It is a real payment on QoreChain testnet. It takes about 10 seconds because it waits to be included on chain; the session below makes calls in about a second.</p>
        {error && <p role="alert" className="mt-3 flex items-start gap-2 border border-[var(--risk)] bg-[var(--risk-soft)] px-3 py-2 text-[13px]"><CircleAlert className="mt-0.5 size-4 shrink-0 text-[var(--risk)]" />{error}</p>}
      </div>

      <div>
        <Architecture active={(last ? ACTIVE[last.step] : []) ?? []} caption={last ? <><span className="text-signal">{events.length}/5</span> {TITLE[last.step] ?? last.step}{typeof last.ms === "number" && last.step !== "done" ? ` · ${Math.round(last.ms)} ms` : ""}</> : "Press Pay: each step below is a real event, and its box lights up."} />
        <ol className="mt-5 grid gap-2" aria-live="polite">
          {events.filter((e) => e.step !== "done").map((e, i) => (
            <li key={i} className="grid grid-cols-[auto_1fr_auto] items-start gap-3 border border-hairline bg-surface px-3 py-2.5 text-[13.5px]">
              <span className="font-mono text-[12px] text-signal">{i + 1}</span>
              <span>
                {TITLE[e.step]}
                {e.step === "402" && <span className="block font-mono text-[12px] text-muted-foreground">quote {String(e.quoteId).slice(0, 13)}… · {String(e.amountUqor)} uqor to {String(e.seller).slice(0, 14)}…</span>}
                {e.step === "signed" && <span className="block font-mono text-[12px] text-muted-foreground">nonce {String(e.nonce)} · ML-DSA-44 · 3,783 bytes</span>}
                {e.step === "settled" && <span className="block font-mono text-[12px] text-muted-foreground">inbox seq {String(e.inboxSeq ?? "?")} · <a className="underline underline-offset-2" href={EXPLORER + String(e.l1Tx)} target="_blank" rel="noreferrer">{String(e.l1Tx).slice(0, 16)}… <ExternalLink className="inline size-3" /></a></span>}
                {e.step === "answer" && <span className="block font-mono text-[12px] text-muted-foreground">envelope {String(e.sealedBytes)} chars · only the buyer's ML-KEM key opens it</span>}
              </span>
              <span className="font-mono text-[12px] text-muted-foreground">{typeof e.ms === "number" ? `${Math.round(e.ms)} ms` : ""}</span>
            </li>
          ))}
        </ol>
        {done && (
          <div className="mt-5 border border-hairline-strong bg-surface p-4">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]"><span className="font-medium text-[var(--good)]">Paid and opened · {Math.round(Number(done.totalMs))} ms</span>
              <a className="underline underline-offset-2" href={EXPLORER + String(done.l1Tx)} target="_blank" rel="noreferrer">view the transaction <ExternalLink className="inline size-3" /></a></p>
            <p className="mt-1 text-[12px] text-muted-foreground">The answer below was opened on our server with the demo buyer's ML-KEM key. A real buyer opens it locally (see the buyer CLI in the README).</p>
            <pre className="mt-3 max-h-72 overflow-auto border border-hairline bg-background p-3 font-mono text-[12px] leading-5">{JSON.stringify(done.answer, null, 2)}</pre>
            <Link href={`/app/ledger${settled?.inboxSeq ? `?seq=${settled.inboxSeq}` : ""}`} className="mt-3 inline-flex items-center gap-1.5 text-[14px] underline decoration-hairline-strong underline-offset-4 hover:decoration-foreground">Follow this payment <ArrowRight className="size-3.5" /></Link>
          </div>
        )}
      </div>
    </div>
  );
}
