"use client";

/* Sign In With QoreChain: any wallet or the CLI can sign. Step 1 get the SIWQ message for an address; step 2 paste the signature JSON; the server
   verifies it against the ML-DSA-87 key registered on chain and opens the dashboard. */
import { useState } from "react";
import { LoaderCircle } from "lucide-react";

export function SiwqPanel() {
  const [address, setAddress] = useState(""), [message, setMessage] = useState(""), [sig, setSig] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState<string>();
  async function getMessage() {
    setBusy(true); setError(undefined);
    try { const r = await fetch("/api/v1/siwq/nonce", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: address.trim() }) }); const j = await r.json(); if (!r.ok) throw new Error(j?.error?.message ?? `HTTP ${r.status}`); setMessage(j.message); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  async function verify() {
    setBusy(true); setError(undefined);
    try { const r = await fetch("/api/v1/siwq/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: address.trim(), message, signature: JSON.parse(sig) }) }); const j = await r.json(); if (!r.ok) throw new Error(j?.error?.message ?? `HTTP ${r.status}`); location.reload(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="border border-hairline bg-surface p-5">
        <p className="font-mono text-[12px] text-muted-foreground">1 · your QoreChain address</p>
        <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="qor1…" spellCheck={false} className="mt-2 h-11 w-full border border-hairline-strong bg-background px-3 font-mono text-[13px] outline-none focus:border-signal" />
        <button onClick={getMessage} disabled={busy || !address.trim()} className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-[3px] bg-foreground text-[14px] font-medium text-background hover:opacity-90 disabled:opacity-60">{busy && !message ? <LoaderCircle className="size-4 animate-spin" /> : null}Get the sign-in message</button>
        {message && <pre className="mt-4 max-h-64 overflow-auto whitespace-pre-wrap border border-hairline bg-background p-3 font-mono text-[11.5px] leading-5" data-testid="siwq-message">{message}</pre>}
        {error && <p role="alert" className="mt-3 text-[13px] text-[var(--risk)]">{error}</p>}
      </div>
      <div className="border border-hairline bg-surface p-5">
        <p className="font-mono text-[12px] text-muted-foreground">2 · sign it, paste the signature</p>
        <p className="mt-2 text-[13.5px] leading-6 text-muted-foreground">A wallet that supports <code className="font-mono text-[12px]">signSiwq</code> (QoreX) produces the signature JSON. Without a wallet, sign with the CLI: <code className="block mt-1 break-all font-mono text-[11.5px] text-foreground">pnpm --filter @turnstile/buyer turnstile login --role seller-rating</code> signs and opens the dashboard in one step.</p>
        <textarea value={sig} onChange={(e) => setSig(e.target.value)} placeholder='{"signatureType":"ml-dsa-87-hybrid", …}' spellCheck={false} className="mt-3 h-28 w-full border border-hairline-strong bg-background p-3 font-mono text-[12px] outline-none focus:border-signal" />
        <button onClick={verify} disabled={busy || !message || !sig.trim()} className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-[3px] border border-hairline-strong bg-surface text-[14px] font-medium hover:bg-muted disabled:opacity-60">{busy && message ? <LoaderCircle className="size-4 animate-spin" /> : null}Verify and sign in</button>
        <p className="mt-3 text-[12px] leading-5 text-muted-foreground">The server checks the message layout, the single-use nonce, the domain, the expiry, that the secp256k1 key controls the address, and the ML-DSA-87 signature against the key registered on QoreChain for that address.</p>
      </div>
    </div>
  );
}
