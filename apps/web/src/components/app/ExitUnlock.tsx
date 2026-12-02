"use client";

/* Unlock a sealed exit file in the browser. Everything runs on this page: the file and the seal seed never leave it. The seal seed opens files
   sealed to you (ML-KEM-1024) and cannot sign or spend. "Verify against the chain" sends only the opened file, which is public chain data. */
import { useState } from "react";
import { open, envelopeFromText, sealKeysFromSeed } from "@qorechain/qoreseal";
import { LockKeyholeOpen, BadgeCheck, ShieldX, LoaderCircle } from "lucide-react";

const aad = (r: string, b: number, i: string, rec: string) => new TextEncoder().encode(`turnstile/exit/v1|${r}|${b}|${i}|${rec}`);
const hexToBytes = (h: string) => Uint8Array.from(h.match(/../g)!.map((x) => parseInt(x, 16)));
type Opened = { chainId: string; rollupId: string; batchIndex: number; withdrawal: { index: string; recipient: string; amount: string }; [k: string]: unknown };

export function ExitUnlock() {
  const [file, setFile] = useState(""); const [seed, setSeed] = useState("");
  const [opened, setOpened] = useState<Opened>(); const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false); const [ver, setVer] = useState<{ valid: boolean; checks: Record<string, boolean> }>();
  function unlock() {
    setErr(undefined); setOpened(undefined); setVer(undefined);
    try {
      const s = JSON.parse(file) as { kind: string; chainId: string; rollupId: string; batchIndex: number; withdrawalIndex: string; recipient: string; envelope: string };
      if (s.kind !== "turnstile/exit-sealed") throw new Error("this is not a sealed exit file");
      if (!/^[0-9a-fA-F]{64}$/.test(seed.trim())) throw new Error("the seal seed is 64 hex characters (run: turnstile seal-seed)");
      const plain = open({ chainId: s.chainId, purpose: "turnstile/exit/v1", envelope: envelopeFromText(s.envelope), keys: sealKeysFromSeed(hexToBytes(seed.trim())), aad: aad(s.rollupId, s.batchIndex, s.withdrawalIndex, s.recipient) });
      setOpened(JSON.parse(new TextDecoder().decode(plain)));
    } catch (e) { setErr(String((e as Error).message).includes("JSON") ? "that is not a JSON file" : /seed|sealed|not a/.test((e as Error).message) ? (e as Error).message : "cannot open: this file is not sealed to the key of that seed, or it was altered"); }
  }
  async function verify() {
    if (!opened) return; setBusy(true);
    try { setVer(await (await fetch("/api/v1/exits/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(opened) })).json()); } finally { setBusy(false); }
  }
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="border border-hairline bg-surface p-5">
        <label className="block text-[13px]">Sealed exit file (JSON)
          <textarea value={file} onChange={(e) => setFile(e.target.value)} rows={7} placeholder='{"kind":"turnstile/exit-sealed", …}' className="mt-1 block w-full border border-hairline bg-background p-2 font-mono text-[11.5px]" /></label>
        <label className="mt-3 block text-[13px]">Seal seed (64 hex, from <span className="font-mono">turnstile seal-seed</span>)
          <input value={seed} onChange={(e) => setSeed(e.target.value)} type="password" autoComplete="off" className="mt-1 block w-full border border-hairline bg-background px-2 py-2 font-mono text-[12px]" /></label>
        <button onClick={unlock} className="mt-4 inline-flex h-11 items-center gap-2 rounded-[3px] bg-foreground px-5 text-[14px] font-medium text-background"><LockKeyholeOpen className="size-4" /> Unlock here</button>
        <p className="mt-3 text-[12.5px] text-muted-foreground">This runs in your browser. Nothing you paste is sent anywhere. The seal seed cannot sign or spend; it only opens files sealed to you.</p>
        {err && <p className="mt-3 text-[13px] text-[var(--risk)]">{err}</p>}
      </div>
      <div className="border border-hairline bg-surface p-5">
        <p className="text-[13px] uppercase tracking-[0.08em] text-muted-foreground">Opened file</p>
        {!opened ? <p className="mt-3 text-[13.5px] text-muted-foreground">Nothing opened yet.</p> : <>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
            <dt className="text-muted-foreground">amount</dt><dd className="font-mono">{(Number(opened.withdrawal.amount) / 1e6).toFixed(6)} QOR</dd>
            <dt className="text-muted-foreground">recipient</dt><dd className="break-all font-mono text-[12px]">{opened.withdrawal.recipient}</dd>
            <dt className="text-muted-foreground">batch</dt><dd className="font-mono">{opened.rollupId} #{opened.batchIndex}</dd>
          </dl>
          <button onClick={verify} disabled={busy} className="mt-4 inline-flex h-10 items-center gap-2 rounded-[3px] border border-hairline-strong px-4 text-[13.5px]">{busy && <LoaderCircle className="size-4 animate-spin" />} Verify against the chain</button>
          {ver && <p className={`mt-3 flex items-center gap-2 text-[14px] ${ver.valid ? "text-[var(--good)]" : "text-[var(--risk)]"}`}>{ver.valid ? <BadgeCheck className="size-5" /> : <ShieldX className="size-5" />}{ver.valid ? `Valid: ${Object.values(ver.checks).filter(Boolean).length} of ${Object.keys(ver.checks).length} checks pass` : "Not valid"}</p>}
          <details className="mt-3 text-[12px]"><summary className="cursor-pointer">Plain exit file</summary><pre className="mt-2 max-h-64 overflow-auto font-mono text-[11px]">{JSON.stringify(opened, null, 2)}</pre></details>
          <p className="mt-3 text-[12.5px] text-muted-foreground">To claim after the challenge window: <span className="font-mono">node scripts/claim.mjs exit.json</span>.</p>
        </>}
      </div>
    </div>
  );
}
