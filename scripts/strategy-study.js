import { replay } from '../api/src/replay.js';

const minute = 60000;
const execution = { slippage: 1, latencyMs: 100 };

// Change one parameter at a time around each existing sample scenario.
export function variants() {
  const rows = [];
  for (const discount of [250, 50, 100]) {
    const base = { discount, stopBps: 150, gainBps: null, expiryMinutes: 90, beforeClose: 5 };
    rows.push(base);
    for (const [key, values] of Object.entries({
      stopBps: [50, 100, 200, 300, 500],
      atrMultiple: [0.5, 1, 1.5],
      gainBps: [50, 100, 200, 300],
      expiryMinutes: [210, 270],
      beforeClose: [120, 60, 30]
    })) {
      for (const value of values) rows.push({ ...base, [key]: value });
    }
    if (discount === 250) {
      for (const value of [150, 200, 300, 350, 400]) rows.push({ ...base, discount: value });
    }
  }
  return rows;
}

// Simple mean of 14 true ranges, oldest first, prices in cents.
export function priorAtr(days, cutoff) {
  const bars = days.slice(-15);
  if (bars.length !== 15 || bars.some(({ at, high, low, close }, i) =>
    !Number.isSafeInteger(at) || at >= cutoff || (i && at <= bars[i - 1].at) ||
    ![high, low, close].every(x => Number.isFinite(x) && x > 0) || low > close || close > high)) return null;
  return bars.slice(1).reduce((sum, bar, i) => sum +
    Math.max(bar.high, bars[i].close) - Math.min(bar.low, bars[i].close), 0) / 14;
}

export function study({ reference, session, events, history = [], nextOpenBid }, rule) {
  const { open, close } = session;
  const publishedAt = open - 45 * minute;
  if (!(reference.at <= publishedAt && reference.at >= publishedAt - 30000 &&
      reference.bid > 0 && reference.ask >= reference.bid)) return { outcome: 'invalid-reference' };
  const midpoint = Math.round((reference.bid + reference.ask) / 2);
  const entry = Math.round(midpoint * (1 - rule.discount / 10000));
  const target = rule.gainBps ? Math.round(entry * (1 + rule.gainBps / 10000)) : midpoint;
  const atr = priorAtr(history, publishedAt);
  if (rule.atrMultiple && !atr) return { outcome: 'missing-history' };
  const stop = Math.round(entry - (rule.atrMultiple ? atr * rule.atrMultiple : entry * rule.stopBps / 10000));
  const liquidateAt = close - rule.beforeClose * minute;
  const expiresAt = open + rule.expiryMinutes * minute;
  if (expiresAt >= liquidateAt || !(0 < stop && stop < entry && entry < target)) {
    return { outcome: 'invalid-plan' };
  }
  const plan = { entry, target, stop, publishedAt, expiresAt, liquidateAt };
  const result = replay(plan, session, events, execution);
  // Counterfactual only for positions still held at the liquidation deadline.
  const overnightNet = result.outcome === 'timed-exit' && Number.isSafeInteger(nextOpenBid) &&
    nextOpenBid > execution.slippage ? nextOpenBid - execution.slippage - result.buy.price - result.fees : null;
  return { plan, ...result, overnightNet };
}

export function summarize(results) {
  const counts = {};
  let total = 0, fills = 0, unknown = 0;
  for (const { outcome, returnPct } of results) {
    counts[outcome] = (counts[outcome] ?? 0) + 1;
    if (Number.isFinite(returnPct)) {
      total += returnPct;
      fills++;
    } else if (outcome !== 'no-entry') unknown++;
  }
  return { counts, unknown, meanCandidatePct: unknown || !results.length ? null : total / results.length,
    meanClosedTradePct: fills ? total / fills : null };
}
