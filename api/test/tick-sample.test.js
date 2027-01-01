import test from 'node:test';
import assert from 'node:assert/strict';
import { baseline, readSample } from '../../scripts/tick-sample.js';
import { replay } from '../src/replay.js';

const quote = '2022-01-03 08:44:55.000,19.99,100,1,20.01,100,1';
test('premarket reference respects cutoff and filters invalid quotes', () => {
  const sample = readSample([quote,
    '2022-01-03 08:44:59.000,21,100,1,20,100,1',
    '2022-01-03 08:45:01.000,30,100,1,31,100,1'].join('\n'), '');
  const plan = baseline(sample.reference);
  assert.equal(plan.target, 2000);
  assert.equal(plan.entry, 1950);
  assert.equal(plan.publishedAt, Date.parse('2022-01-03T13:45:00Z'));
  assert.equal(sample.stats.rejectedQuotes, 1);
  assert.equal(replay(plan, sample.session, sample.events).outcome, 'unresolved');
  assert.throws(() => readSample(quote.replace('44:55', '43:55'), ''), /stale/);
});

test('normalize trade conditions, sub-cent stops and chronological order', () => {
  const { events, stats } = readSample(quote + '\n2022-01-03 09:31:00.001,19,100,1,20,100,1',
    ['2022-01-03 09:30:00.000001,19.2001,10,1,S-B-M',
     '2022-01-03 09:30:00.000002,18,10,1,D-B-M'].join('\n'));
  assert.equal(stats.excludedTrades, 1);
  assert.deepEqual(events.map(e => e.type), ['trade', 'quote']);
  assert.equal(events[0].price, 1921);
});
