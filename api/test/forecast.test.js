import test from 'node:test';
import assert from 'node:assert/strict';
import { dailySeries, forecast, summarizeForecasts, walkForward } from '../src/forecast.js';

const rows = Array.from({ length: 260 }, (_, i) => ({
  date: new Date(Date.UTC(2025, 0, i + 1)).toISOString(), symbol: 'ABC',
  close: 100, low: 98, high: 102, split_factor: 1
}));
const series = dailySeries(rows, 'ABC');

test('constant history forecasts the unchanged close after warmup', () => {
  assert.equal(forecast(series.slice(0, 257)), null);
  assert.deepEqual(forecast(series), { predicted: 100, baseline: 100, lower: 100, upper: 100, asOf: series.at(-1).date });
});

test('changing target and future prices cannot alter the forecast', () => {
  const changed = series.map((r, i) => i < 258 ? r : { ...r, close: 101 });
  const [score] = walkForward(changed, series[258].date);
  assert.equal(score.actual, 101);
  assert.equal(score.predicted, 100);
  assert.equal(score.asOf, series[257].date);
});

test('missing prices and splits break feature windows and are counted as skips', () => {
  for (const patch of [{ close: null }, { split_factor: 10 }]) {
    const input = rows.map((row, i) => i === 258 ? { ...row, ...patch } : row);
    assert.deepEqual(summarizeForecasts(walkForward(dailySeries(input, 'ABC'), series[258].date)),
      { scored: 0, skipped: 2 });
  }
  assert.throws(() => dailySeries([rows[0], rows[0]], 'ABC'), /Invalid/);
});

test('paired absolute errors use the same actual and denominator', () => {
  assert.deepEqual(summarizeForecasts([{ predicted: 101, baseline: 98, actual: 100, lower: 99, upper: 102 }]),
    { scored: 1, skipped: 0, modelBps: 100, baselineBps: 200, coveragePct: 100 });
});
