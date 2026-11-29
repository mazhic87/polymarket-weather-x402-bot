# Polymarket Weather & Prediction-Market Edge Bot (`polymarket-weather-x402-bot`)

[![npm version](https://img.shields.io/npm/v/polymarket-weather-x402-bot)](https://www.npmjs.com/package/polymarket-weather-x402-bot)
[![Protocol: x402 Base USDC](https://img.shields.io/badge/x402-Base_USDC-0052FF)](https://sage-x402-tools.sage-ibis.workers.dev/.well-known/x402)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-10B981)](./package.json)
[![Node >= 20](https://img.shields.io/badge/node-%3E%3D20-339933)](./package.json)
[![Python 3 Stdlib](https://img.shields.io/badge/python-3.9+-3776AB)](./python/weather_edge_bot.py)

**Zero-API-key, zero-subscription Polymarket weather & Kalshi prediction-market edge scanner** (Node.js + Python 3 + OpenClaw/Claude Code `SKILL.md`).

Instead of juggling paid weather API keys, exchange rate limits, or monthly SaaS plans, this bot polls edge-cached meteorological consensus & live prediction-market orderbooks over **HTTP x402 micropayments (`Base Mainnet USDC`)**:

| Data Feed | Endpoint | Cost / Call | What It Returns |
| :--- | :--- | :---: | :--- |
| **5-Model Weather Consensus** | `POST /v1/weather/polymarket-consensus` | **`$0.002`** | ECMWF + GFS + ICON + GEM + NOAA NWS consensus mean/std-dev + analytical normal-CDF Polymarket daily high-temp bracket probabilities (15 major cities or custom `lat/lon`) |
| **Polymarket + Kalshi Edge** | `POST /v1/markets/prediction-edge` | **`$0.005`** | Live Polymarket Gamma/CLOB + Kalshi orderbook spreads, wide-spread market-making opportunities & cross-venue probability divergences |
| **Multi-Venue Crypto Anchor** | `POST /v1/crypto/fast-price` | **`$0.001`** | Sub-50ms edge-cached Coinbase + Kraken + OKX + Hyperliquid median USD spot prices & spread bps |

Includes a built-in **Expected Value (EV) & Fractional-Kelly position sizing engine** (`src/ev.mjs`) so you can quantify mispriced brackets and trigger Discord/Slack/Telegram webhooks automatically.

---

## Try in 5 Seconds (Free `--sample` Dry-Run, No Wallet Needed)

```bash
# Node.js (zero dependencies, runs immediately via npx from npmjs.org)
npx -y polymarket-weather-x402-bot --sample --once --cities nyc,chicago,london

# Or clone & run tests
git clone https://github.com/mazhic87/polymarket-weather-x402-bot.git
cd polymarket-weather-x402-bot
npm test
```

### Python 3 (stdlib only, zero pip installs)

```bash
python python/weather_edge_bot.py --sample
python python/weather_edge_bot.py --city nyc --threshold 60
```

---

## Run Live Autonomous Polling Loop (`Base USDC`)

Fund any Base Mainnet wallet with a few dollars of USDC (e.g. `$5` USDC covers **~2,500 weather calls** or **~500 full multi-city + orderbook cycles**):

```bash
npm install x402-fetch viem

BOT_PRIVATE_KEY=0xYOUR_BASE_WALLET_KEY \
ALERT_WEBHOOK_URL=https://discord.com/api/webhooks/... \
node bin/bot.mjs --cities nyc,chicago,london,miami --interval 300 --bankroll 250 --min-edge-bps 350
```

### Supported Preset Cities

`nyc`, `chicago`, `miami`, `dallas`, `atlanta`, `seattle`, `la`, `denver`, `phoenix`, `london`, `paris`, `seoul`, `tokyo`, `toronto`, `buenos_aires` — or pass arbitrary `lat` & `lon` directly to `POST /v1/weather/polymarket-consensus`.

---

## Use as an AI Agent Skill or Remote MCP

### Install `SKILL.md` (Claude Code, OpenClaw, Codex, Antigravity)

```bash
npx skills add mazhic87/polymarket-weather-x402-bot
```

### Streamable-HTTP Remote MCP (All 29 Sage x402 Tools)

```json
{
  "mcpServers": {
    "sage-x402-tools": {
      "url": "https://sage-x402-tools.sage-ibis.workers.dev/mcp"
    }
  }
}
```

---

## Disclaimer & License

This repository is an open-source market data & EV calculation tool for educational and quantitative research purposes — not financial advice. Always validate Polymarket/Kalshi settlement station rules before placing trades.

MIT License — see [LICENSE](./LICENSE).
