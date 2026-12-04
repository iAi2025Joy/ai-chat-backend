// bitcoinPrediction.js
// ====================
// Bitcoin (BTC-USD) price outlook for GARNET: calibrated 10 / 20 / 30 / 60-minute ranges from the same engine as gold and oil
// (short_range_latest.json, asset "bitcoin"), re-centred on a live spot price from a free public API (Coinbase, then Kraken).
// Bitcoin trades 24/7, so there is no market-closed case. No trained direction model is used: strict tests on gold and oil
// found no reliable direction edge, and Bitcoin direction is shown the same honest way (calculated, with its live hit rate).

import { fetchShortTermRanges, SHORT_TERM_RANGE_INSTRUCTION, buildAnswerFooter } from "./shortTermRanges.js";

async function fetchJson(url, ms = 6000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { "User-Agent": "GARNET/1.0" } });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; } finally { clearTimeout(t); }
}

async function fetchLiveBitcoinPrice() {
  const cb = await fetchJson("https://api.coinbase.com/v2/prices/BTC-USD/spot");
  const p1 = parseFloat(cb?.data?.amount);
  if (p1 > 0) return { price: p1, source: "Coinbase" };
  const kr = await fetchJson("https://api.kraken.com/0/public/Ticker?pair=XBTUSD");
  const res = kr?.result && Object.values(kr.result)[0];
  const p2 = parseFloat(res?.c?.[0]);
  if (p2 > 0) return { price: p2, source: "Kraken" };
  return null;
}

export function getBitcoinPredictionToolDefinition() {
  return {
    type: "function",
    function: {
      name: "get_bitcoin_prediction",
      description:
        "Get GARNET's Bitcoin (BTC) outlook: the live price plus calibrated 10 / 20 / 30 / 60-minute price ranges (70% and 90%), the live direction record and a measured price floor and ceiling. Use this whenever the user asks about Bitcoin / BTC price, prediction, forecast, direction or the next minutes or hour. Bitcoin trades 24/7, so there is no closed-market case. Direction is NOT a reliable forecast.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  };
}

export async function handleBitcoinPredictionCall(userTimezone) {
  let tz = "UTC";
  try { new Intl.DateTimeFormat(undefined, { timeZone: userTimezone }); if (userTimezone) tz = userTimezone; } catch { /* keep UTC */ }
  const live = await fetchLiveBitcoinPrice();
  const now = new Date();
  const fmtTime = now.toLocaleString("en-US", {
    year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit",
    timeZoneName: "short", timeZone: tz,
  });
  const ranges = await fetchShortTermRanges("bitcoin", live?.price ?? null);
  const price = live?.price ?? null;
  const response = {
    asset: "Bitcoin (BTC-USD)",
    current_price_usd: price,
    live_price_used: !!live,
    live_price_source: live?.source ?? null,
    formatted_live_price_fetched_at: fmtTime,
    bitcoin_market_open: true,
    price_label: "Current Price",
    short_term_ranges: ranges,
    required_answer_footer: buildAnswerFooter("Bitcoin", {}, ranges),
    note: "Bitcoin trades around the clock. Ranges are built from recent 5-minute Bitcoin prices and scored live; Bitcoin can move much faster than gold or oil, so its ranges are wider.",
  };
  if (!ranges) {
    response.important_context_for_the_model =
      "Bitcoin range data is not available right now. Give only current_price_usd with its time if present, say the ranges are temporarily unavailable, and end with: This is not financial advice. Do your own analysis before taking your investment decisions.";
  } else {
    response.important_context_for_the_model =
      "This is a BITCOIN answer: write 'Bitcoin' where the format says 'Gold' or 'Oil', and use the live price in current_price_usd with the time in formatted_live_price_fetched_at. " + SHORT_TERM_RANGE_INSTRUCTION;
  }
  return JSON.stringify(response);
}
