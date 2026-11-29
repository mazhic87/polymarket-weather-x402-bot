#!/usr/bin/env python3
"""
Zero-API-Key Polymarket Weather & Prediction Edge Scanner (Python 3 stdlib only).

Free dry-run preview (HTTP 200, $0):
    python python/weather_edge_bot.py --sample

Inspect live x402 Base USDC payment quote (HTTP 402):
    python python/weather_edge_bot.py --city nyc --threshold 60

Live paid mode (pass PAYMENT-SIGNATURE from x402-py / cdp-agentkit / PayAI):
    X402_PAYMENT_HEADER=<sig> python python/weather_edge_bot.py --city nyc
"""

import argparse
import base64
import json
import os
import urllib.error
import urllib.request

BASE_URL = os.environ.get("SAGE_X402_BASE_URL", "https://sage-x402-tools.sage-ibis.workers.dev").rstrip("/")


def call_endpoint(path: str, payload: dict, sample: bool = False):
    base_headers = {
        "Accept": "application/json",
        "User-Agent": "polymarket-weather-x402-bot/1.0 (+https://github.com/mazhic87/polymarket-weather-x402-bot)",
    }
    if sample:
        req = urllib.request.Request(f"{BASE_URL}{path}/sample", headers=base_headers)
    else:
        headers = {**base_headers, "Content-Type": "application/json"}
        sig = os.environ.get("X402_PAYMENT_HEADER")
        if sig:
            headers["PAYMENT-SIGNATURE"] = sig
            headers["X-PAYMENT"] = sig
        req = urllib.request.Request(
            f"{BASE_URL}{path}",
            data=json.dumps(payload).encode("utf-8"),
            headers=headers,
            method="POST",
        )
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8")), dict(resp.headers)
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            body = json.loads(raw)
        except Exception:
            body = {"raw": raw}
        return e.code, body, dict(e.headers)


def decode_quote(headers: dict):
    b64 = headers.get("PAYMENT-REQUIRED") or headers.get("payment-required")
    if not b64:
        return None
    v2 = json.loads(base64.b64decode(b64).decode("utf-8"))
    acc = (v2.get("accepts") or [{}])[0]
    usd = int(acc.get("amount", 0)) / 1_000_000 if acc.get("amount") else None
    return {"price_usdc": usd, "network": acc.get("network"), "payTo": acc.get("payTo")}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--city", default="nyc")
    p.add_argument("--threshold", type=float, default=60.0)
    p.add_argument("--sample", action="store_true")
    args = p.parse_args()

    st, body, hdrs = call_endpoint(
        "/v1/weather/polymarket-consensus",
        {"city": args.city, "threshold_f": args.threshold},
        sample=args.sample,
    )
    if st == 402:
        print("[402 WEATHER QUOTE]", json.dumps(decode_quote(hdrs), indent=2))
    else:
        d = body.get("data", body)
        print("[WEATHER]", json.dumps(d.get("consensus", d), indent=2))

    st2, body2, hdrs2 = call_endpoint("/v1/markets/prediction-edge", {"limit": 6}, sample=args.sample)
    if st2 == 402:
        print("[402 MARKETS QUOTE]", json.dumps(decode_quote(hdrs2), indent=2))
    else:
        d2 = body2.get("data", body2)
        print(
            "[MARKETS]",
            f"polymarket={len(d2.get('polymarket_markets', []))}",
            f"kalshi={len(d2.get('kalshi_markets', []))}",
        )


if __name__ == "__main__":
    main()
