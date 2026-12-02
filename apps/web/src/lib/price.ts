// The single-payment (exact) price. It must equal SELLER_PRICE_UQOR on the sellers service; scripts/api-contract-check.mjs compares it with the live
// catalogue. 0.12 QOR covers the ~0.1 QOR it costs to post one payment on QoreChain; a session spends 0.002 QOR per call because one post serves many.
export const EXACT_PRICE_UQOR = 120_000;
export const EXACT_PRICE_QOR = "0.12";
export const SESSION_PRICE_QOR = "0.002";
