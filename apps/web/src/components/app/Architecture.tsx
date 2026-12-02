"use client";

/* The system diagram. Nodes light up when a step touches them (playground) or show live service health (overview).
   Every node links to the proof it stands for. Purely presentational: the state comes from real events passed in. */
import { Fragment } from "react";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type NodeId = "buyer" | "seller" | "facilitator" | "inbox" | "operator" | "batch" | "watchtower" | "receipt";
const NODES: Record<NodeId, { title: string; sub: string; href: string }> = {
  buyer: { title: "Buyer agent", sub: "signs ML-DSA-44, opens ML-KEM", href: "/app/playground" },
  seller: { title: "Seller API", sub: "402 + signed quote, seals the answer", href: "/app/sellers" },
  facilitator: { title: "Facilitator", sub: "verifies, posts, pays the gas", href: "/app/proof" },
  inbox: { title: "Rollup inbox", sub: "turnstile-1 on QoreChain", href: "/app/ledger" },
  operator: { title: "Operator", sub: "batches ≤64, anchors, withdrawals", href: "/app/ledger" },
  batch: { title: "Anchored batch", sub: "state root · ML-DSA-87", href: "/app/ledger" },
  watchtower: { title: "Watchtower", sub: "own key, replays every batch", href: "/app/watchtower" },
  receipt: { title: "Receipt", sub: "6 checks · verify, tamper, Solidity", href: "/app/ledger#verify" },
};
const ORDER: NodeId[][] = [["buyer", "seller", "facilitator", "inbox"], ["receipt", "watchtower", "batch", "operator"]];

function Node({ id, on, health }: { id: NodeId; on: boolean; health?: boolean }) {
  const n = NODES[id];
  return (
    <Link href={n.href} className={cn("group relative flex min-w-0 flex-col justify-between border bg-surface px-3 py-2.5 transition-all duration-300", on ? "border-signal shadow-[0_0_0_3px_var(--brand-soft)]" : "border-hairline hover:border-hairline-strong")}>
      <span className="flex items-center gap-2">
        <span className={cn("size-2 shrink-0 rounded-full transition-colors", on ? "animate-pulse bg-signal" : health === undefined ? "bg-hairline-strong" : health ? "bg-[var(--good)]" : "bg-[var(--risk)]")} aria-hidden />
        <span className="truncate text-[14px] font-medium">{n.title}</span>
      </span>
      <span className="mt-1 block text-[11.5px] leading-4 text-muted-foreground">{n.sub}</span>
    </Link>
  );
}
const Arrow = ({ dir, on }: { dir: "r" | "d" | "l"; on: boolean }) => {
  const c = cn("size-4 shrink-0 transition-colors duration-300", on ? "text-signal" : "text-hairline-strong");
  return <span className="flex items-center justify-center" aria-hidden>{dir === "r" ? <ArrowRight className={c} /> : dir === "l" ? <ArrowLeft className={c} /> : <ArrowDown className={c} />}</span>;
};

export function Architecture({ active = [], health = {}, caption, className }: { active?: NodeId[]; health?: Partial<Record<NodeId, boolean | undefined>>; caption?: React.ReactNode; className?: string }) {
  const on = (i: NodeId) => active.includes(i);
  const edge = (a: NodeId, b: NodeId) => on(a) && on(b);
  return (
    <div className={className} data-testid="architecture">
      <div className="grid grid-cols-1 gap-2 md:grid-cols-[1fr_20px_1fr_20px_1fr_20px_1fr] md:gap-y-1">
        {ORDER[0].map((id, i) => (
          <Fragment key={id}>
            <Node id={id} on={on(id)} health={health[id]} />
            {i < 3 && <Arrow dir="r" on={edge(id, ORDER[0][i + 1])} />}
          </Fragment>
        ))}
        {/* arrow from the inbox down to the operator row, only under the last column */}
        <span className="hidden md:col-span-6 md:block" aria-hidden />
        <div className="hidden md:flex md:justify-center"><Arrow dir="d" on={edge("inbox", "operator")} /></div>
        {[...ORDER[1]].map((id, i) => (
          <Fragment key={id}>
            <Node id={id} on={on(id)} health={health[id]} />
            {i < 3 && <Arrow dir="l" on={edge(ORDER[1][i + 1], id)} />}
          </Fragment>
        ))}
      </div>
      {caption && <p className="mt-3 border border-hairline bg-surface px-3 py-2 font-mono text-[12px] leading-5 text-muted-foreground">{caption}</p>}
    </div>
  );
}
