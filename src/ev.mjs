/**
 * Expected-Value & Fractional-Kelly calculator for Polymarket temperature & binary prediction markets.
 * Zero external dependencies (pure ESM, Node 20+).
 */

export const DEFAULT_API_BASE = "https://sage-x402-tools.sage-ibis.workers.dev";

/**
 * Compute expected value and fractional Kelly stake for a binary YES contract.
 * @param {number} modelProb  True probability estimate in (0, 1)
 * @param {number} marketAsk  Market YES ask price in (0, 1)
 * @param {{ kellyFraction?: number, maxStakeFraction?: number, minEdgeBps?: number }} [opts]
 */
export function evaluateBinaryEdge(modelProb, marketAsk, opts = {}) {
  const kellyFraction = Number(opts.kellyFraction ?? 0.25);
  const maxStakeFraction = Number(opts.maxStakeFraction ?? 0.05);
  const minEdgeBps = Number(opts.minEdgeBps ?? 350); // 3.5% edge default

  if (!Number.isFinite(modelProb) || !Number.isFinite(marketAsk) || marketAsk <= 0.01 || marketAsk >= 0.99) {
    return { actionable: false, side: "HOLD", edge_bps: 0, ev_per_dollar: 0, recommended_bankroll_pct: 0 };
  }

  const p = Math.min(0.995, Math.max(0.005, modelProb));
  const askYes = marketAsk;
  const askNo = 1 - marketAsk;

  const yesEdge = p - askYes;
  const noEdge = (1 - p) - askNo;

  const buyYes = yesEdge >= noEdge;
  const winProb = buyYes ? p : 1 - p;
  const price = buyYes ? askYes : askNo;
  const edge = winProb - price;
  const edgeBps = Math.round(edge * 10000);
  const evPerDollar = Number(((winProb - price) / price).toFixed(4));

  // Binary Kelly for buying a contract at `price` paying $1 on win: f* = (p - price) / (1 - price)
  const fullKelly = price < 1 ? Math.max(0, (winProb - price) / (1 - price)) : 0;
  const sized = Math.min(maxStakeFraction, fullKelly * kellyFraction);
  const actionable = edgeBps >= minEdgeBps && sized > 0;

  return {
    actionable,
    side: actionable ? (buyYes ? "BUY_YES" : "BUY_NO") : "HOLD",
    model_prob: Number(p.toFixed(4)),
    market_yes_price: Number(askYes.toFixed(4)),
    edge_bps: edgeBps,
    ev_per_dollar: evPerDollar,
    full_kelly_pct: Number((fullKelly * 100).toFixed(2)),
    recommended_bankroll_pct: Number((sized * 100).toFixed(2)),
  };
}

/**
 * Decode an x402 v2 PAYMENT-REQUIRED header into readable quote terms.
 */
export function decodeX402Header(res, body = null) {
  const raw = res.headers.get("payment-required") || res.headers.get("PAYMENT-REQUIRED");
  let v2 = null;
  if (raw) {
    try {
      v2 = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
    } catch {
      v2 = null;
    }
  }
  const accept = v2?.accepts?.[0] || body?.accepts?.[0] || {};
  const atomic = accept.amount ?? accept.maxAmountRequired ?? null;
  const priceUsdc = atomic !== null ? (Number(atomic) / 1_000_000).toFixed(6).replace(/0+$/, "").replace(/\.$/, "") : null;
  return {
    status: 402,
    network: accept.network || "eip155:8453",
    payTo: accept.payTo || null,
    amountAtomic: atomic ? String(atomic) : null,
    priceUsdc,
    serviceName: v2?.resource?.serviceName || null,
  };
}

/**
 * Fetch a Sage x402 endpoint (supports free --sample GET mode and live x402 POST mode).
 */
export async function callX402(path, body = {}, opts = {}) {
  const baseUrl = String(opts.baseUrl || process.env.SAGE_X402_BASE_URL || DEFAULT_API_BASE).replace(/\/+$/, "");
  const fetchImpl = opts.fetch || globalThis.fetch;
  const timeoutMs = Number(opts.timeoutMs || 25000);

  if (opts.sample) {
    const res = await fetchImpl(`${baseUrl}${path}/sample`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    return { ok: res.ok, status: res.status, sample: true, data: await res.json().catch(() => null) };
  }

  const headers = { "Content-Type": "application/json", Accept: "application/json" };
  if (opts.paymentHeader) {
    headers["PAYMENT-SIGNATURE"] = opts.paymentHeader;
    headers["X-PAYMENT"] = opts.paymentHeader;
  }

  const res = await fetchImpl(`${baseUrl}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const json = await res.json().catch(() => null);
  if (res.status === 402) {
    return { ok: false, status: 402, paymentRequired: true, quote: decodeX402Header(res, json) };
  }
  return { ok: res.ok, status: res.status, paymentRequired: false, data: json };
}
