#!/usr/bin/env node
/**
 * polymarket-weather-x402-bot — Zero-API-key Polymarket Weather, Prediction Edge & Crypto Anchor Loop.
 *
 * Uses HTTP x402 Base USDC micropayments (zero API keys, zero monthly fees):
 *   - $0.002/call  POST /v1/weather/polymarket-consensus  (ECMWF + GFS + ICON + GEM + NOAA NWS)
 *   - $0.005/call  POST /v1/markets/prediction-edge       (Polymarket Gamma/CLOB + Kalshi spreads)
 *   - $0.001/call  POST /v1/crypto/fast-price             (Coinbase + Kraken + OKX + Hyperliquid)
 *
 * Free dry-run (HTTP 200 static previews, $0):
 *   node bin/bot.mjs --sample --once
 *
 * Live autonomous loop (requires `npm i x402-fetch viem` + Base USDC wallet in BOT_PRIVATE_KEY):
 *   BOT_PRIVATE_KEY=0x... node bin/bot.mjs --cities nyc,chicago,london,miami --interval 300 --bankroll 250
 */

import { callX402, evaluateBinaryEdge, DEFAULT_API_BASE } from "../src/ev.mjs";

function parseFlags(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      flags[key] = next;
      i++;
    } else {
      flags[key] = true;
    }
  }
  return flags;
}

async function getFetchImpl(sample) {
  if (!sample && process.env.BOT_PRIVATE_KEY) {
    const [{ wrapFetchWithPayment }, { privateKeyToAccount }] = await Promise.all([
      import("x402-fetch"),
      import("viem/accounts"),
    ]);
    const account = privateKeyToAccount(process.env.BOT_PRIVATE_KEY);
    return wrapFetchWithPayment(globalThis.fetch, account);
  }
  return globalThis.fetch;
}

async function runCycle({ fetchImpl, baseUrl, sample, cities, thresholdF, minEdgeBps, bankroll, includeCrypto, webhookUrl }) {
  const ts = new Date().toISOString();
  const mode = sample ? "FREE SAMPLE" : process.env.BOT_PRIVATE_KEY ? "LIVE x402 AUTO-PAY" : "QUOTE ONLY (402)";
  console.log(`\n================ [${ts}] ${mode} ================`);

  const alerts = [];

  // 1. Multi-model weather consensus ($0.002 USDC/city)
  for (const city of cities) {
    const res = await callX402("/v1/weather/polymarket-consensus", { city, threshold_f: thresholdF }, { fetch: fetchImpl, baseUrl, sample });
    if (res.paymentRequired) {
      console.log(`[402] weather(${city}): $${res.quote.priceUsdc} Base USDC -> payTo ${res.quote.payTo}`);
      continue;
    }
    if (!res.ok) {
      console.log(`[ERR] weather(${city}): HTTP ${res.status}`);
      continue;
    }
    const d = res.data?.data || res.data || {};
    const c = d.consensus || {};
    const brackets = Array.isArray(d.polymarket_brackets) ? d.polymarket_brackets : [];
    const sorted = brackets.slice().sort((a, b) => (b.probability || 0) - (a.probability || 0));
    const top = sorted[0];
    console.log(
      `[WEATHER] ${(d.location?.city || city).padEnd(14)} mean=${c.mean_high_f ?? "?"}F (+/-${c.std_dev_f ?? "?"}F, ${c.model_count ?? "?"} models)` +
        (top ? ` | modal=${top.label} (${Math.round((top.probability || 0) * 100)}%)` : "")
    );
    if (top && typeof top.probability === "number") {
      // Compare modal model probability against a conservative 0.45 benchmark market ask to demonstrate Kelly sizing
      const sampleEdge = evaluateBinaryEdge(top.probability, 0.45, { minEdgeBps });
      if (sampleEdge.actionable) {
        const stakeUsd = Number(((bankroll * sampleEdge.recommended_bankroll_pct) / 100).toFixed(2));
        alerts.push({ type: "weather_modal", city: d.location?.city || city, bracket: top.label, ...sampleEdge, stake_usd: stakeUsd });
      }
    }
  }

  // 2. Polymarket + Kalshi live prediction edge ($0.005 USDC)
  const edgeRes = await callX402("/v1/markets/prediction-edge", { limit: 10 }, { fetch: fetchImpl, baseUrl, sample });
  if (edgeRes.paymentRequired) {
    console.log(`[402] prediction-edge: $${edgeRes.quote.priceUsdc} Base USDC -> payTo ${edgeRes.quote.payTo}`);
  } else if (edgeRes.ok) {
    const d = edgeRes.data?.data || edgeRes.data || {};
    const matches = d.cross_venue_matches || [];
    const mm = d.wide_spread_mm_opportunities || [];
    console.log(
      `[MARKETS] Polymarket=${d.polymarket_markets?.length ?? 0} | Kalshi=${d.kalshi_markets?.length ?? 0} | cross_venue=${matches.length} | wide_spread_mm=${mm.length}`
    );
    for (const m of matches.slice(0, 3)) {
      console.log(`  [ARB] ${m.polymarket_question || m.title} | diff=${m.probability_diff_bps ?? "?"}bps`);
      alerts.push({ type: "cross_venue_arb", ...m });
    }
    for (const o of mm.slice(0, 3)) {
      console.log(`  [MM]  ${o.venue || "market"}: ${o.question || o.title} | spread=${o.spread_bps ?? "?"}bps`);
    }
  }

  // 3. Optional sub-50ms multi-venue crypto spot anchor ($0.001 USDC)
  if (includeCrypto) {
    const pxRes = await callX402("/v1/crypto/fast-price", { symbols: ["BTC", "ETH", "SOL"] }, { fetch: fetchImpl, baseUrl, sample });
    if (pxRes.paymentRequired) {
      console.log(`[402] fast-price: $${pxRes.quote.priceUsdc} Base USDC -> payTo ${pxRes.quote.payTo}`);
    } else if (pxRes.ok) {
      const prices = pxRes.data?.data?.prices || pxRes.data?.prices || {};
      const summary = Object.entries(prices)
        .map(([sym, p]) => `${sym}=$${p.median_usd ?? p.price_usd ?? "?"}(${p.spread_bps ?? 0}bps)`)
        .join(" | ");
      console.log(`[CRYPTO] ${summary || "ok"}`);
    }
  }

  if (alerts.length > 0 && webhookUrl && !sample) {
    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ timestamp: ts, alerts }),
    }).catch(() => {});
  }
}

async function main() {
  const flags = parseFlags(process.argv.slice(2));
  if (flags.help) {
    console.log(`polymarket-weather-x402-bot v1.0.0
Usage:
  polymarket-weather-bot [--cities nyc,chicago,london] [--threshold 60] [--interval 300] [--bankroll 250] [--crypto] [--sample] [--once]

Env:
  BOT_PRIVATE_KEY      Base Mainnet EVM private key with USDC (for live x402 auto-pay via x402-fetch)
  SAGE_X402_BASE_URL   API base URL (default: ${DEFAULT_API_BASE})
  ALERT_WEBHOOK_URL    Optional Discord/Slack/Telegram webhook URL for live edge alerts
`);
    return;
  }

  const sample = Boolean(flags.sample);
  const once = Boolean(flags.once) || sample;
  const cities = String(flags.cities || "nyc,chicago,london")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const thresholdF = Number(flags.threshold ?? 60);
  const intervalSec = Math.max(30, Number(flags.interval ?? 300) || 300);
  const minEdgeBps = Number(flags["min-edge-bps"] ?? 350);
  const bankroll = Number(flags.bankroll ?? 250);
  const includeCrypto = Boolean(flags.crypto) || true;
  const baseUrl = String(flags["base-url"] || process.env.SAGE_X402_BASE_URL || DEFAULT_API_BASE);
  const webhookUrl = typeof flags.webhook === "string" ? flags.webhook : process.env.ALERT_WEBHOOK_URL || "";

  const fetchImpl = await getFetchImpl(sample);

  do {
    await runCycle({ fetchImpl, baseUrl, sample, cities, thresholdF, minEdgeBps, bankroll, includeCrypto, webhookUrl });
    if (!once) {
      console.log(`Sleeping ${intervalSec}s before next poll...`);
      await new Promise((r) => setTimeout(r, intervalSec * 1000));
    }
  } while (!once);
}

main().catch((err) => {
  console.error("Fatal:", err.message);
  process.exit(1);
});
