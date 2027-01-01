import { SYMBOLS, groups } from '../../web/watchlist.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { getSampleData } from '../../web/sample-data.js';

test('sample pages contain fictional picks and consistent result counts', () => {
  assert.deepEqual(groups.map(g => g.companies.length), [6, 6, 6]);
  const today = getSampleData('today');
  const yesterday = getSampleData('yesterday');
  const history = getSampleData('history');
  assert.equal(today.picks.length, 18);
  assert.equal(yesterday.picks.length, 18);
  for (const pick of [...today.picks, ...yesterday.picks]) {
    assert.ok(SYMBOLS.includes(pick.symbol));
    assert.ok(pick.reason);
  }
  const counts = { winner: 0, loser: 0, flat: 0, unknown: 0 };
  for (const pick of yesterday.picks) {
    const result = pick.open === null || pick.close === null ? 'unknown'
      : pick.close > pick.open ? 'winner' : pick.close < pick.open ? 'loser' : 'flat';
    assert.equal(pick.result, result);
    counts[result]++;
  }
  assert.deepEqual(yesterday.results.counts, counts);
  assert.deepEqual(history[0].counts, counts);
  assert.equal(history[0].date, yesterday.date);
  for (const session of history) {
    assert.equal(new Set(session.picks.map(pick => pick.symbol)).size, 18);
    for (const [result, count] of Object.entries(session.counts)) {
      assert.equal(session.picks.filter(pick => pick.result === result).length, count);
    }
    assert.equal(Object.values(session.counts).reduce((sum, count) => sum + count, 0), session.total);
  }
});
