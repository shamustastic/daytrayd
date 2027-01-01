import test from 'node:test';
import assert from 'node:assert/strict';
import { replay } from '../src/replay.js';

const open = Date.parse('2026-06-08T13:30:00Z');
const minute = 60000;
const session = { open, close: open + 390 * minute, complete: true };
const plan = Object.freeze({ entry: 1950, target: 2010, stop: 1920,
  publishedAt: open - 45 * minute, expiresAt: open + 90 * minute });
const q = (m, bid, ask = bid + 1) => ({ at: open + m * minute, type: 'quote', bid, ask });
const event = (m, type, price) => ({ at: open + m * minute, type, price });
const run = (events, options) => replay(plan, session, events, options);
const low = q(5, 1948);
const high = q(10, 2011);
const end = q(385, 1980);

test('same range and close, different sequence changes the trade', () => {
  const a = run([q(0, 2000), low, high, end]);
  const b = run([q(0, 2000), q(5, 2011), q(10, 1948), end]);
  assert.equal(a.outcome, 'target');
  assert.equal(b.outcome, 'timed-exit');
  assert.equal(a.net, 62);
  assert.equal(b.net, 31);
  assert.equal(a.returnPct, 6200 / 1949);
});

test('stop triggers on trade and fills after latency through a gap', () => {
  const r = run([low, q(6, 1910), event(7, 'trade', 1919), q(7, 1918), q(8, 1880), high],
    { latencyMs: 100, slippage: 2, fee: 1 });
  assert.equal(r.buy.price, 1950);
  assert.equal(r.sell.price, 1878);
  assert.equal(r.net, -74);
  assert.deepEqual(r.log.map(e => e.type), ['entry', 'stop-trigger', 'stop']);
});

test('touch mode respects both limits and applies fees once per side', () => {
  const quotes = [q(0, 1949), q(1, 2010)];
  assert.equal(run(quotes).outcome, 'no-entry');
  const r = run(quotes, { limitMode: 'touch', slippage: 3, fee: 2 });
  assert.equal(r.net, 56);
  assert.equal(r.fees, 4);
});

test('premarket and expired orders cannot enter', () => {
  const r = run([q(-1, 1900), q(0, 2000), q(90, 1900)]);
  assert.equal(r.outcome, 'no-entry');
  assert.equal(r.net, null);
});

test('entry below stop waits for an eligible post-entry trade', () => {
  const r = run([event(0, 'trade', 1800), q(0, 1900), event(1, 'trade', 1901), q(2, 1890)]);
  assert.equal(r.outcome, 'stop');
  assert.ok(r.flags.includes('entry-at-or-below-stop'));
});

test('early close, halt and resume honor the liquidation window', () => {
  const short = { ...session, close: open + 210 * minute };
  const events = [low, event(204, 'halt'), q(205, 2000)];
  assert.equal(replay(plan, short, events).outcome, 'unresolved');
  const r = replay(plan, short, [...events, event(206, 'resume'), q(207, 1990)]);
  assert.equal(r.outcome, 'timed-exit');
  assert.equal(r.sell.price, 1990);
});

test('missing data and conflicting events cannot become completed trades', () => {
  assert.equal(replay(plan, { ...session, complete: false }, []).outcome, 'unresolved');
  for (const events of [[], [event(1, 'gap')], [low, q(390, 1900)], [q(1, 2000, 1900)],
    [low, event(6, 'trade', 1900), high], [{ ...low, id: 1 }, { ...low, id: 1, ask: 1950 }]]) {
    assert.equal(run(events).outcome, 'unresolved');
  }
  const quote = { ...low, id: 2 };
  assert.deepEqual(run([quote, quote, high]).flags, ['duplicate-event']);
});

test('rejects invalid plans, assumptions and unordered inputs', () => {
  assert.throws(() => replay({ ...plan, stop: plan.entry }, session, []), /prices/);
  assert.throws(() => replay({ ...plan, publishedAt: open }, session, []), /deadlines/);
  assert.throws(() => run([], { fee: -1 }), /assumptions/);
  assert.throws(() => run([high, low]), /chronology/);
});
