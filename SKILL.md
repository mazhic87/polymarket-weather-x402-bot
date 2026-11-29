---
name: polymarket-weather-x402-bot
description: Zero-API-key Polymarket multi-model weather probability oracle (ECMWF/GFS/ICON/GEM/NOAA), Polymarket+Kalshi orderbook edge scanner, and fractional-Kelly EV sizing over Base USDC x402 ($0.001-$0.005/call).
---

# Polymarket Weather & Prediction Edge Skill (x402 Base USDC)

Use this skill whenever an autonomous agent needs **Polymarket daily high-temperature bracket probabilities**, **Polymarket vs Kalshi orderbook spreads / divergences**, or **sub-50ms multi-venue crypto spot prices** without signing up for API keys.

- **Base URL**: `https://sage-x402-tools.sage-ibis.workers.dev`
- **Remote MCP**: `https://sage-x402-tools.sage-ibis.workers.dev/mcp`
- **Free Sample Preview**: Append `/sample` (`GET`) to any endpoint for a free HTTP `200` schema preview.

## Endpoints

| Tool | Endpoint | Price (Base USDC) | Body |
| :--- | :--- | :---: | :--- |
| Multi-model weather consensus | `POST /v1/weather/polymarket-consensus` | `$0.002` | `{"city":"nyc","threshold_f":60}` |
| Polymarket + Kalshi edge scanner | `POST /v1/markets/prediction-edge` | `$0.005` | `{"query":"weather","limit":10}` |
| Multi-venue crypto fast-price | `POST /v1/crypto/fast-price` | `$0.001` | `{"symbols":["BTC","ETH","SOL"]}` |
| Drop-in OpenAI Edge LLM | `POST /v1/chat/completions` | `$0.001` | `{"model":"sage-fast","messages":[{"role":"user","content":"..."}]}` |

## Quick CLI

```bash
npx -y github:mazhic87/polymarket-weather-x402-bot --sample --once --cities nyc,chicago,london
```
