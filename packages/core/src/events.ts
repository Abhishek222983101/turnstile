import type { Logger } from "./log.ts";
/** Log one pipeline event as a JSON line: `{svc, event, tx?, ms?, ...}`. */
export const ev = (log: Logger, event: string, fields: Record<string, unknown> = {}) => log.info({ event, ...fields });
