// P3.1 — the head feed: CometBFT WebSocket `tm.event='NewBlock'` subscription (wss://rpc-testnet.qore.host/websocket), with a 1 s
// polling fallback of /status whenever the socket is down or silent for 5 s. Emits one event per new block with the block's own
// timestamp, so detection latency is measured from the block that carried the batch, not from when we happened to look.
import WebSocket from "ws";

export interface Block { height: number; timeMs: number; seenMs: number; via: "ws" | "poll" }

export class HeadFeed {
  height = 0;
  timeMs = 0;
  via: "ws" | "poll" | "down" = "down";
  readonly times = new Map<number, number>();
  private ws?: WebSocket;
  private lastWsAt = 0;
  private stopped = false;
  private poll?: NodeJS.Timeout;
  private watchdog?: NodeJS.Timeout;
  private backoff = 1000;
  private readonly rpc: string;
  private readonly onBlock: (b: Block) => void;
  private readonly onEvent?: (e: Record<string, unknown>) => void;
  constructor(rpc: string, onBlock: (b: Block) => void, onEvent?: (e: Record<string, unknown>) => void) { this.rpc = rpc; this.onBlock = onBlock; this.onEvent = onEvent; }

  start() {
    this.connect();
    this.watchdog = setInterval(() => { // silent socket => poll
      if (Date.now() - this.lastWsAt > 5000 && !this.poll) this.startPolling();
      if (Date.now() - this.lastWsAt <= 5000 && this.poll) this.stopPolling();
    }, 1000);
  }
  stop() { this.stopped = true; this.ws?.close(); clearInterval(this.watchdog); this.stopPolling(); }

  private emit(height: number, timeMs: number, via: "ws" | "poll") {
    if (height <= this.height) return;
    this.height = height; this.timeMs = timeMs; this.via = via;
    this.times.set(height, timeMs);
    if (this.times.size > 600) this.times.delete(this.times.keys().next().value as number);
    this.onBlock({ height, timeMs, seenMs: Date.now(), via });
  }

  private connect() {
    if (this.stopped) return;
    const url = this.rpc.replace(/^http/, "ws").replace(/\/$/, "") + "/websocket";
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.on("open", () => {
      this.backoff = 1000;
      ws.send(JSON.stringify({ jsonrpc: "2.0", method: "subscribe", id: 1, params: { query: "tm.event='NewBlock'" } }));
      this.onEvent?.({ event: "ws_open", url });
    });
    ws.on("message", (raw) => {
      try {
        const m = JSON.parse(String(raw)) as { result?: { data?: { value?: { block?: { header?: { height?: string; time?: string } } } } } };
        const h = m.result?.data?.value?.block?.header;
        if (!h?.height) return;
        this.lastWsAt = Date.now();
        this.emit(Number(h.height), Date.parse(h.time ?? "") || Date.now(), "ws");
      } catch { /* ignore non-block frames */ }
    });
    const retry = (why: string) => {
      this.onEvent?.({ event: "ws_down", why, retryMs: this.backoff });
      this.via = "down";
      if (!this.poll) this.startPolling();
      setTimeout(() => this.connect(), this.backoff);
      this.backoff = Math.min(this.backoff * 2, 15000);
    };
    let dead = false;
    ws.on("close", () => { if (!dead) { dead = true; retry("close"); } });
    ws.on("error", (e) => { if (!dead) { dead = true; try { ws.terminate(); } catch { /* */ } retry(String(e.message).slice(0, 80)); } });
  }

  private startPolling() {
    this.onEvent?.({ event: "poll_fallback_on" });
    const tick = async () => {
      try {
        const j = (await (await fetch(`${this.rpc}/status`, { signal: AbortSignal.timeout(3000) })).json()) as { result: { sync_info: { latest_block_height: string; latest_block_time: string } } };
        const s = j.result.sync_info;
        this.emit(Number(s.latest_block_height), Date.parse(s.latest_block_time) || Date.now(), "poll");
      } catch { /* next tick */ }
    };
    void tick();
    this.poll = setInterval(tick, 1000);
  }
  private stopPolling() { if (this.poll) { clearInterval(this.poll); this.poll = undefined; this.onEvent?.({ event: "poll_fallback_off" }); } }
}
