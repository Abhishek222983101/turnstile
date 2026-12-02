import { ExternalLink } from "lucide-react";
import { PageHero } from "@/components/landing/PageHero";
import { Frame } from "@/components/landing/Frame";
import { watchEvents, watchSummary, getStatus } from "@/lib/data";
import { EVIDENCE, EXPLORER } from "@/data/evidence";

export const dynamic = "force-dynamic";
export const metadata = { title: "Watchtower · Turnstile" };

export default async function Page() {
  const [w, ev, st] = await Promise.all([watchSummary(), watchEvents({ limit: 25 }), getStatus()]);
  const drill = EVIDENCE.filter((e) => ["E-14", "E-15a", "E-15b", "E-16"].includes(e.id));
  return (
    <>
      <PageHero eyebrow={st.services.watchtower.synced ? `Synced · lag ${st.services.watchtower.lagBlocks ?? 0} blocks` : "Watchtower"} title="Someone is always checking.">A separate process with its own key replays every batch from the raw inbox. If a root is wrong, it builds a fraud proof and challenges. We tested it on ourselves, and we report exactly what happened.</PageHero>
      <Frame inner="py-12 md:py-16">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[["Batches replayed OK", String(w.replayOk)], ["Mismatches caught", String(w.mismatches)], ["Rollups watched", String(w.rollupsWatched)], ["Median decision", w.medianLagMs ? `${w.medianLagMs} ms` : "—"]].map(([k, v]) => (
            <div key={k} className="border border-hairline bg-surface p-5"><p className="font-display text-[36px] leading-none">{v}</p><p className="mt-2 text-[14px]">{k}</p></div>))}
        </div>
        <h2 className="mt-14 font-display text-[34px] leading-none md:text-[44px]">Three drills, one win.</h2>
        <p className="mt-3 max-w-[66ch] text-[15px] leading-7 text-muted-foreground">Each drill is a batch we forged on purpose. Other watchers on the testnet race us to challenge it, and only the first challenge in a block counts.</p>
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          {[
            { n: "Drill 1", when: "2 Dec · 18:42 IST", res: "Lost by one block", detail: "Detected in 1.8 s; another watcher's challenge landed first.", tx: "C3AA7796FC7A727614E02365C7BEC902D92E3450312E17F483827CAB20B5EEBE", won: false },
            { n: "Drill 2", when: "3 Dec · 02:08 IST", res: "Lost by one block", detail: "Detected in 1.8 s, but we waited 2 s on a database before sending. Fixed.", tx: "75F5A15E8CF981BA9932A3BCCDF8C7C677A3610439DCBCD5CE5574C271BC9136", won: false },
            { n: "Drill 3", when: "3 Dec · 02:41 IST", res: "Won · paid 499.82 QOR", detail: "Our challenge landed first, block 11167889; the next watcher one block later.", tx: "9DCFAF0BF88349ABEFA81161C750567A9111EBA73CA6401279471646C344634C", won: true },
          ].map((d) => (
            <div key={d.n} className={`border p-5 ${d.won ? "border-[var(--good)] bg-[var(--good-soft)]" : "border-hairline bg-surface"}`}>
              <p className="font-mono text-[12px] text-muted-foreground">{d.n} · {d.when}</p>
              <p className={`mt-2 font-display text-[28px] leading-none ${d.won ? "text-[var(--good)]" : ""}`}>{d.res}</p>
              <p className="mt-3 text-[13.5px] leading-6">{d.detail}</p>
              <a className="mt-2 inline-block font-mono text-[12px] underline underline-offset-2" href={EXPLORER + d.tx} target="_blank" rel="noreferrer">{d.tx.slice(0, 12)}… <ExternalLink className="inline size-3" /></a>
            </div>))}
        </div>
        <h2 className="mt-14 font-display text-[30px] leading-none">The first drill, step by step</h2>
        <p className="mt-3 max-w-[66ch] text-[15px] leading-7 text-muted-foreground">We submitted one deliberately wrong batch (one bit of the state root flipped). Our watchtower detected it in 1.8 seconds, built a 20 KB fraud proof, judged it fraud with the chain's own function and sent a challenge. <strong className="font-medium text-foreground">An independent third-party watcher's challenge landed about one block earlier</strong>, so the chain rejected the batch on their challenge and ours was refused as late. Our operator was slashed, re-bonded 1,000 QOR and carried on without losing a payment.</p>
        <ol className="mt-6 grid gap-2">
          {drill.map((e, i) => (
            <li key={e.id} className="grid grid-cols-[auto_1fr] gap-3 border border-hairline bg-surface px-3 py-2.5 text-[13.5px]"><span className="font-mono text-[12px] text-signal">{i + 1}</span>
              <span>{e.what}{e.note && <span className="text-muted-foreground"> · {e.note}</span>} {e.tx && <a className="ml-1 font-mono text-[12px] underline underline-offset-2" href={EXPLORER + e.tx} target="_blank" rel="noreferrer">{e.tx.slice(0, 12)}… <ExternalLink className="inline size-3" /></a>}</span></li>))}
        </ol>
        <h2 className="mt-14 font-display text-[30px] leading-none">Challenges recorded on our rollup</h2>
        <ul className="mt-4 grid gap-2 text-[13.5px]">{w.challenges.length ? w.challenges.map((c) => <li key={c.l1Tx} className="border border-hairline bg-surface px-3 py-2">batch #{c.batchIndex} · {c.outcome} · {c.drill ? "our drill" : "real"} · <span className="font-mono text-[12px]">{c.challenger.slice(0, 16)}…</span> <a className="underline underline-offset-2" href={EXPLORER + c.l1Tx} target="_blank" rel="noreferrer">tx</a></li>) : <li className="text-muted-foreground">none</li>}</ul>
        <h2 className="mt-14 font-display text-[30px] leading-none">Latest watchtower events</h2>
        <div className="mt-4 overflow-x-auto border border-hairline bg-surface"><table className="w-full min-w-[560px] text-left text-[13px]"><thead><tr className="border-b border-hairline font-mono text-[12px] text-muted-foreground"><th className="px-3 py-2 font-normal">When (IST)</th><th className="px-3 py-2 font-normal">Rollup</th><th className="px-3 py-2 font-normal">Batch</th><th className="px-3 py-2 font-normal">Event</th><th className="px-3 py-2 font-normal">Decision time</th></tr></thead>
          <tbody>{ev.items.map((e) => <tr key={e.id} className="border-b border-hairline last:border-0"><td className="px-3 py-2 font-mono text-[12px]">{e.at ? new Date(e.at).toLocaleString("en-GB", { timeZone: "Asia/Kolkata", hour12: false }) : ""}</td><td className="px-3 py-2">{e.rollupId}</td><td className="px-3 py-2">{e.batchIndex ?? "—"}</td><td className={`px-3 py-2 ${e.kind === "replay_mismatch" ? "font-medium text-[var(--risk)]" : ""}`}>{e.kind}</td><td className="px-3 py-2 font-mono text-[12px]">{e.lagMs !== undefined ? `${e.lagMs} ms` : ""}</td></tr>)}</tbody></table></div>
      </Frame>
    </>
  );
}
