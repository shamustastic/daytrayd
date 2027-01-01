import test from 'node:test';
import assert from 'node:assert/strict';
import functions from '@azure/functions';
import { classify, easternParts, evaluate, jsonResponse, validateIdeas, timeMinutes } from '../src/core.js';

test('Eastern time handles daylight saving changes', () => {
  assert.deepEqual(easternParts(new Date('2026-03-06T13:45:00Z')), { date: '2026-03-06', minutes: 525 });
  assert.deepEqual(easternParts(new Date('2026-03-09T12:45:00Z')), { date: '2026-03-09', minutes: 525 });
});

test('results compare valid same-session IEX prices and preserve flat and unknown', () => {
  const picks = ['UP', 'DOWN', 'FLAT', 'MISSING', 'OLD'].map(symbol => ({ symbol }));
  const bars = {
    UP: { t: '2026-06-01T04:00:00Z', o: 10, c: 11 },
    DOWN: { t: '2026-06-01T04:00:00Z', o: 10, c: 9 },
    FLAT: { t: '2026-06-01T04:00:00Z', o: 10, c: 10 },
    OLD: { t: '2026-05-29T04:00:00Z', o: 10, c: 11 }
  };
  const result = evaluate(picks, bars, '2026-06-01', new Date('2026-06-01T21:00:00Z'));
  assert.deepEqual(result.counts, { winner: 1, loser: 1, flat: 1, unknown: 2 });
  assert.equal(result.picks[4].open, null);
  assert.equal(classify(0, 10), 'unknown');
  assert.equal(classify(10, NaN), 'unknown');
});

test('AI output must contain exactly 18 unique allowed symbols and explanations', () => {
  const candidates = Array.from({ length: 18 }, (_, i) => ({ symbol: `S${i}` }));
  const ideas = candidates.map(({ symbol }) => ({ symbol, reason: 'Uncertain historical trend.' }));
  assert.equal(validateIdeas(JSON.stringify({ ideas }), candidates).length, 18);
  assert.throws(() => validateIdeas(JSON.stringify({ ideas: ideas.slice(1) }), candidates));
  assert.throws(() => validateIdeas(JSON.stringify({ ideas: ideas.map(() => ideas[0]) }), candidates));
  assert.throws(() => validateIdeas(JSON.stringify({ ideas: [{ symbol: 'INVALID', reason: 'A plausible explanation' }, ...ideas.slice(1)] }), candidates));
  assert.throws(() => validateIdeas(JSON.stringify({ ideas: [{ ...ideas[0], reason: '' }, ...ideas.slice(1)] }), candidates));
});

test('market close time is validated', () => {
  assert.equal(timeMinutes('13:00'), 780);
  assert.throws(() => timeMinutes('25:00'));
  assert.throws(() => timeMinutes('noon'));
});

test('empty API data serializes to JSON null for the frontend', async () => {
  const response = new functions.HttpResponse(jsonResponse(null));
  assert.equal(await response.text(), 'null');
});
