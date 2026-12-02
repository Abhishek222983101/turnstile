"use client";

/* Zero-knowledge fee audit. The browser asks the server to call the FeeAudit contract on QoreChain EVM, which checks a real Groth16 proof with the
   BN254 pairing precompile. The Tamper switch lowers the public fee by one uqor; the same proof then fails inside the chain. */
import { useState } from "react";
import { BadgeCheck, ShieldX, LoaderCircle } from "lucide-react";

type R = { verified: boolean; tampered: boolean; feeChecked: string; contract: string; error?: string };
export function ZkPanel({ commitment, bps, fee, payments }: { commitment: string; bps: string; fee: string; payments: number }) {
  const [tamper, setTamper] = useState(false);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<R>();
  async function run() {
    setBusy(true); setRes(undefined);
    try { setRes(await (await fetch(`/api/v1/zk/verify${tamper ? "?tamper=1" : ""}`)).json()); } finally { setBusy(false); }
  }
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="border border-hairline bg-surface p-5">
        <p className="text-[13px] uppercase tracking-[0.08em] text-muted-foreground">What the proof says</p>
        <p className="mt-2 text-[15px] leading-6">The seller paid the facilitator <b>{(Number(fee) / 1e6).toFixed(3)} QOR</b>, which is exactly <b>{Number(bps) / 100}%</b> of what it earned from {payments} committed payments. The payments and their total are not revealed.</p>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
          <dt className="text-muted-foreground">public: fee</dt><dd className="font-mono">{fee} uqor</dd>
          <dt className="text-muted-foreground">public: bps</dt><dd className="font-mono">{bps}</dd>
          <dt className="text-muted-foreground">public: commitment</dt><dd className="break-all font-mono text-[11.5px]">{commitment}</dd>
          <dt className="text-muted-foreground">private</dt><dd>16 amounts, salt, total</dd>
        </dl>
      </div>
      <div className="border border-hairline bg-surface p-5">
        <p className="text-[13px] uppercase tracking-[0.08em] text-muted-foreground">Verify it inside QoreChain</p>
        <label className="mt-3 flex items-center gap-2 text-[13.5px]"><input type="checkbox" checked={tamper} onChange={(e) => setTamper(e.target.checked)} /> Tamper: claim a fee one uqor lower</label>
        <button onClick={run} disabled={busy} className="mt-4 inline-flex h-11 items-center gap-2 rounded-[3px] bg-foreground px-5 text-[14px] font-medium text-background disabled:opacity-50">{busy && <LoaderCircle className="size-4 animate-spin" />} Ask the contract</button>
        {res && <p className={`mt-4 flex items-start gap-2 text-[14px] ${res.verified ? "text-[var(--good)]" : "text-[var(--risk)]"}`}>{res.verified ? <BadgeCheck className="mt-0.5 size-5 shrink-0" /> : <ShieldX className="mt-0.5 size-5 shrink-0" />}
          <span>{res.verified ? `Proof valid for fee ${res.feeChecked} uqor.` : `Rejected for fee ${res.feeChecked} uqor${res.error ? ` (${res.error})` : ""}.`}</span></p>}
      </div>
    </div>
  );
}
