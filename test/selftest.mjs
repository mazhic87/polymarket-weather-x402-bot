import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateBinaryEdge, callX402 } from "../src/ev.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const BOT_PATH = join(__dirname, "..", "bin", "bot.mjs");

async function main() {
  // 1. Unit tests for EV & fractional Kelly
  const edgeYes = evaluateBinaryEdge(0.72, 0.55, { kellyFraction: 0.25, minEdgeBps: 350 });
  assert.equal(edgeYes.actionable, true);
  assert.equal(edgeYes.side, "BUY_YES");
  assert.equal(edgeYes.edge_bps, 1700);
  assert.ok(edgeYes.recommended_bankroll_pct > 0 && edgeYes.recommended_bankroll_pct <= 5);

  const noEdge = evaluateBinaryEdge(0.51, 0.50, { minEdgeBps: 350 });
  assert.equal(noEdge.actionable, false);
  assert.equal(noEdge.side, "HOLD");

  // 2. Live x402 quotes verified against Cloudflare Edge
  const w402 = await callX402("/v1/weather/polymarket-consensus", { city: "nyc", threshold_f: 60 });
  assert.equal(w402.status, 402);
  assert.equal(w402.quote.priceUsdc, "0.002");
  assert.equal(w402.quote.network, "eip155:8453");

  const m402 = await callX402("/v1/markets/prediction-edge", { limit: 6 });
  assert.equal(m402.status, 402);
  assert.equal(m402.quote.priceUsdc, "0.005");

  const p402 = await callX402("/v1/crypto/fast-price", { symbols: ["BTC", "ETH"] });
  assert.equal(p402.status, 402);
  assert.equal(p402.quote.priceUsdc, "0.001");

  // 3. Full CLI dry-run (--sample --once)
  const out = execFileSync(process.execPath, [BOT_PATH, "--sample", "--once", "--cities", "nyc,london"], {
    encoding: "utf8",
    timeout: 25000,
  });
  assert.ok(out.includes("[WEATHER]"), "Missing [WEATHER] output");
  assert.ok(out.includes("[MARKETS]"), "Missing [MARKETS] output");
  assert.ok(out.includes("[CRYPTO]"), "Missing [CRYPTO] output");

  console.log("ALL_POLYMARKET_WEATHER_BOT_TESTS_PASSED");
}

main().catch((err) => {
  console.error("TEST_FAILED:", err);
  process.exit(1);
});
