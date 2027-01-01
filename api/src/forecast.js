import { validateDate } from './core.js';

export function dailySeries(rows, symbol) {
  const dates = new Set();
  return rows.map(row => {
    const date = row.date?.slice(0, 10);
    if (!validateDate(date) || row.symbol !== symbol || dates.has(date)) throw new Error('Invalid daily series.');
    dates.add(date);
    const { high, low, close, split_factor } = row;
    const usable = [high, low, close].every(v => Number.isFinite(v) && v > 0) &&
      low <= close && close <= high && split_factor === 1;
    return { date, high, low, close, usable };
  }).sort((a, b) => a.date.localeCompare(b.date));
}

// Features for session i use exactly the six preceding daily records.
function features(series, i) {
  const window = series.slice(i - 6, i);
  if (window.some(bar => !bar.usable)) return null;
  const last = window[5];
  const range = window.slice(1).reduce((sum, b) => sum + (b.high - b.low) / b.close, 0) / 5;
  return [last.close / window[4].close - 1, (last.close / window[0].close - 1) / Math.sqrt(5), range];
}

export function forecast(history) {
  const n = history.length;
  if (n < 258) return null;
  const x = features(history, n);
  if (!x) return null;
  const matches = [];
  for (let i = n - 252; i < n; i++) {
    if (!history[i].usable) continue;
    const y = features(history, i);
    if (!y) continue;
    const distance = x.reduce((sum, v, k) => sum + (v - y[k]) ** 2, 0);
    matches.push({ distance, move: history[i].close / history[i - 1].close - 1 });
  }
  if (matches.length < 40) return null;
  const moves = matches.sort((a, b) => a.distance - b.distance).slice(0, 40)
    .map(m => m.move).sort((a, b) => a - b);
  const baseline = history[n - 1].close;
  const price = move => Math.round(baseline * (1 + move) * 100) / 100;
  return { baseline, predicted: price((moves[19] + moves[20]) / 2),
    lower: price(moves[3]), upper: price(moves[36]), asOf: history[n - 1].date };
}

export function walkForward(series, start) {
  const scores = [];
  for (let i = 0; i < series.length; i++) {
    const actual = series[i];
    if (actual.date < start) continue;
    const prediction = forecast(series.slice(0, i));
    if (!actual.usable || !prediction) {
      scores.push({ date: actual.date, skipped: !actual.usable ? 'invalid-target' : 'insufficient-history' });
      continue;
    }
    scores.push({ date: actual.date, actual: actual.close, ...prediction });
  }
  return scores;
}

export function summarizeForecasts(rows) {
  const valid = rows.filter(row => !row.skipped);
  const stats = { scored: valid.length, skipped: rows.length - valid.length };
  if (!valid.length) return stats;
  const mean = fn => valid.reduce((sum, row) => sum + fn(row), 0) / valid.length;
  const error = key => mean(row => 10000 * Math.abs(row[key] - row.actual) / row.actual);
  return { ...stats, modelBps: +error('predicted').toFixed(2), baselineBps: +error('baseline').toFixed(2),
    coveragePct: +mean(row => row.lower <= row.actual && row.actual <= row.upper ? 100 : 0).toFixed(1) };
}
