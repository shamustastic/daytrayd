import test from 'node:test';
import assert from 'node:assert/strict';
import { priorAtr, study, summarize, variants } from '../../scripts/strategy-study.js';

const minute = 60000;
const open = 10000000;
const sample = {
  reference: { at: open - 45 * minute, bid: 1999, ask: 2001 },
  session: { open, close: open + 390 * minute, complete: true },
  events: [[1, 1948], [270, 1960], [385, 1930]].map(([m, bid]) =>
    ({ type: 'quote', at: open + m * minute, bid, ask: bid + 1 }))
};
const [base] = variants();

test('timed sales use the first executable bid at the chosen deadline', () => {
  const early = study(sample, { ...base, beforeClose: 120 });
  assert.equal(early.net, 9);
  assert.equal(early.overnightNet, null);
  const late = study({ ...sample, nextOpenBid: 1800 }, base);
  assert.equal(late.net, -21);
  assert.equal(late.overnightNet, -151);
  assert.equal(late.outcome, 'timed-exit');
});

test('conflicting early close deadlines are excluded', () => {
  const session = { ...sample.session, close: open + 210 * minute };
  assert.equal(study({ ...sample, session }, { ...base, beforeClose: 120 }).outcome, 'invalid-plan');
});

test('true range includes gaps and rejects future data', () => {
  const bars = Array.from({ length: 15 }, (_, at) => ({ at, high: 101, low: 99, close: 100 }));
  bars[0] = { at: 0, high: 115, low: 115, close: 115 };
  assert.equal(priorAtr(bars, 15), 3);
  assert.equal(priorAtr(bars, 14), null);
  assert.equal(study(sample, { ...base, atrMultiple: 1 }).outcome, 'missing-history');
});

test('no entry earns zero and missing coverage blocks candidate averages', () => {
  const results = [{ outcome: 'no-entry' }, { outcome: 'target', returnPct: 2 }];
  assert.equal(summarize(results).meanCandidatePct, 1);
  assert.equal(summarize([...results, { outcome: 'unresolved' }]).meanCandidatePct, null);
});
