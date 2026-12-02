"use client";

/* Deposit into the rollup from the QoreX wallet (P7.2). The page builds the message MsgDepositToRollup; QoreX shows it to you decoded, adds the
   ML-DSA-87 signature, signs and broadcasts (wallet-adapter: qorexSignAndBroadcast). Nothing is signed or sent until you approve in QoreX.
   The deposit credits the public demo buyer's rollup account, so the next visitor's playground payment is paid from it. */
import { useEffect, useState } from "react";
import { ExternalLink, LoaderCircle } from "lucide-react";
import { DEMO_BUYER_ACCOUNT } from "@/data/evidence";

const EXPLORER = "https://dashboard.qorechain.io/explorer/tx/";
export function DepositPanel() {
  const [detected, setDetected] = useState<boolean | undefined>();
  const [address, setAddress] = useState(""), [qor, setQor] = useState("1");
  const [busy, setBusy] = useState(false), [error, setError] = useState<string>(), [tx, setTx] = useState<{ txHash: string; code: number; height?: number }>();
  useEffect(() => { import("@qorechain/wallet-adapter").then((m) => setDetected(m.hasQorexSignAndBroadcast())).catch(() => setDetected(false)); }, []);

  async function deposit() {
    setBusy(true); setError(undefined); setTx(undefined);
    try {
      const [wa, rdk] = await Promise.all([import("@qorechain/wallet-adapter"), import("@qorechain/rdk")]);
      if (!/^qor1[0-9a-z]{38}$/.test(address.trim())) throw new Error("enter the qor1 address of the account selected in QoreX");
      const uqor = Math.round(Number(qor) * 1e6); if (!(uqor >= 1_000_000)) throw new Error("the minimum deposit is 1 QOR");
      const msg = rdk.depositToRollupMsg({ depositor: address.trim(), rollupId: "turnstile-1", account: Uint8Array.from(Buffer.from(DEMO_BUYER_ACCOUNT, "hex")), amount: uqor });
      const value = rdk.createRdkRegistry().encode(msg);
      const r = await wa.qorexSignAndBroadcast({ chainId: "qorechain-diana", messages: [{ typeUrl: msg.typeUrl, value }], memo: "turnstile: deposit to the demo buyer" });
      setTx(r); if (r.code !== 0) throw new Error(`the chain refused it (code ${r.code})`);
    } catch (e) { const wa = await import("@qorechain/wallet-adapter"); if (!wa.isQorexRejection(e)) setError((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="border border-hairline bg-surface p-5">
        <p className="flex items-center gap-2 text-[13.5px]"><span className={`size-2 rounded-full ${detected ? "bg-[var(--good)]" : "bg-hairline-strong"}`} />{detected === undefined ? "Looking for QoreX…" : detected ? "QoreX detected" : "QoreX not detected: install or update the QoreX extension (0.3.5 or newer), switch it to the testnet, then reload"}</p>
        <label htmlFor="dep-a" className="mt-4 block font-mono text-[12px] text-muted-foreground">Your address in QoreX (qor1…)</label>
        <input id="dep-a" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="qor1…" spellCheck={false} className="mt-1 h-11 w-full border border-hairline-strong bg-background px-3 font-mono text-[13px] outline-none focus:border-signal" />
        <label htmlFor="dep-q" className="mt-3 block font-mono text-[12px] text-muted-foreground">Amount (QOR, at least 1)</label>
        <input id="dep-q" value={qor} onChange={(e) => setQor(e.target.value)} inputMode="decimal" className="mt-1 h-11 w-full border border-hairline-strong bg-background px-3 font-mono text-[13px] outline-none focus:border-signal" />
        <button onClick={deposit} disabled={busy || !detected} className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[3px] bg-foreground text-[15px] font-medium text-background hover:opacity-90 disabled:opacity-60">{busy ? <><LoaderCircle className="size-4 animate-spin" /> Waiting for QoreX…</> : "Deposit with QoreX"}</button>
        {error && <p role="alert" className="mt-3 text-[13px] text-[var(--risk)]">{error}</p>}
        {tx && tx.code === 0 && <p className="mt-3 border border-[var(--good)] bg-[var(--good-soft)] px-3 py-2 text-[13.5px]">Deposited in block {tx.height}. <a className="underline underline-offset-2" href={EXPLORER + tx.txHash} target="_blank" rel="noreferrer">{tx.txHash.slice(0, 14)}… <ExternalLink className="inline size-3" /></a></p>}
      </div>
      <div className="text-[14px] leading-7 text-muted-foreground">
        <p>This sends one <code className="font-mono text-[12px] text-foreground">MsgDepositToRollup</code> into <code className="font-mono text-[12px] text-foreground">turnstile-1</code>, crediting the public demo buyer's rollup account <code className="break-all font-mono text-[11.5px] text-foreground">{DEMO_BUYER_ACCOUNT.slice(0, 16)}…</code>.</p>
        <p className="mt-3">The page only builds the message. <strong className="font-medium text-foreground">QoreX shows it to you decoded and with the fee, adds the ML-DSA-87 signature and sends it</strong>; nothing happens until you approve there. A website cannot build a hybrid-signed QoreChain transaction itself.</p>
        <p className="mt-3">The deposit is then spent by playground visitors' demo payments, and you can see it arrive on the <a className="underline" href="/app/ledger">ledger</a>.</p>
      </div>
    </div>
  );
}
