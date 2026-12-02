// P3.3 — the ONE approved fraud drill. Armed only when DRILL=flip-root AND a one-time token exists (var/drill.token or DRILL_TOKEN),
// ≥3 honest batches exist, our watchtower reports healthy, and no drill has ever run (persisted in Neon T-16 + var/drill.done).
import { existsSync, writeFileSync } from "node:fs";
import type { QledgerBatchPlan } from "@qorechain/rdk";
import * as ops from "@turnstile/core/ops";
import type { DrillHook } from "./batcher.ts";
import type { Store } from "./store.ts";

export const DRILL_CURSOR = "operator:drill-batch";

export function makeDrill(a: { log: ops.Logger; store: Store; watchtowerUrl?: string; env?: NodeJS.ProcessEnv; tokenFile?: string; doneFile?: string }): DrillHook | undefined {
  const env = a.env ?? process.env;
  if (env.DRILL !== "flip-root") return undefined;
  // DRILL_RUN names a further, separately approved drill: it has its own durable guard, the original guard stays untouched
  const cursorName = env.DRILL_RUN ? `${DRILL_CURSOR}:${env.DRILL_RUN}` : DRILL_CURSOR;
  const tokenFile = a.tokenFile ?? "var/drill.token", doneFile = a.doneFile ?? (env.DRILL_RUN ? `var/drill.done.${env.DRILL_RUN}` : "var/drill.done");
  let ran = false;
  a.log.info({ event: "drill_configured", guard: cursorName, run: env.DRILL_RUN ?? null });
  return {
    async armed({ honestBatches }) {
      if (ran || existsSync(doneFile)) { a.log.info({ event: "drill_waiting", why: ran ? "already ran in this process" : `done file ${doneFile} exists`, guard: cursorName }); return false; }
      if (!env.DRILL_TOKEN && !existsSync(tokenFile)) { a.log.warn({ event: "drill_not_armed", why: "no one-time token" }); return false; }
      if ((await a.store.getCursor(cursorName)) !== undefined) { ran = true; a.log.info({ event: "drill_waiting", why: "a drill already ran under this guard", guard: cursorName }); return false; } // a drill already happened under this guard: never a second
      if (honestBatches < 3) { a.log.info({ event: "drill_waiting", why: `${honestBatches}/3 honest batches` }); return false; }
      if (a.watchtowerUrl) {
        try {
          const h = (await (await fetch(`${a.watchtowerUrl}/health`, { signal: AbortSignal.timeout(5000) })).json()) as { synced?: boolean; headLag?: number };
          if (!h.synced || (h.headLag ?? 99) > 3) { a.log.warn({ event: "drill_waiting", why: "watchtower not synced", health: h }); return false; }
        } catch (e) { a.log.warn({ event: "drill_waiting", why: "watchtower unreachable", err: ops.errText(e) }); return false; }
      }
      return true;
    },
    flip(plan: QledgerBatchPlan) {
      const wrong = plan.input.stateRoot.slice();
      wrong[31]! ^= 1;
      return { ...plan.input, stateRoot: wrong };
    },
    async done(r) {
      if (!r.ok) { a.log.error({ event: "drill_submit_failed", ...r, note: "not counted: the drill batch never landed, so it may run once more" }); return; }
      ran = true;
      // durable guard FIRST (Neon): survives restarts and hosts with no writable disk. The file is a local convenience only.
      await a.store.setCursor(cursorName, r.batchIndex + 1); // +1 so batch 0 is distinguishable from "absent"
      try { writeFileSync(doneFile, JSON.stringify({ at: new Date().toISOString(), ...r }) + "\n"); } catch (e) { a.log.warn({ event: "drill_done_file_skipped", err: ops.errText(e) }); }
      a.log.warn({ event: "drill_done", ...r });
    },
  };
}
