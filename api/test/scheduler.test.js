import test from 'node:test';
import assert from 'node:assert/strict';
import { runScheduler } from '../src/scheduler.js';

function harness(now) {
  const data = new Map();
  const candidates = Array.from({ length: 18 }, (_, i) => ({ symbol: `S${i}` }));
  const deps = {
    readJson: async path => data.get(path) || null,
    writeJson: async (path, value, onlyIfAbsent) => {
      if (onlyIfAbsent && data.has(path)) return false;
      data.set(path, structuredClone(value));
      return true;
    },
    calendar: async () => ({ date: '2026-11-27', close: '13:00' }),
    marketInputs: async () => candidates,
    generateIdeas: async () => candidates.map(({ symbol }) => ({ symbol, reason: 'Uncertain historical trend.' })),
    dailyBars: async () => ({}),
    clock: () => now
  };
  return { deps, data };
}

test('publishes exactly once before 9 and preserves inputs', async () => {
  const now = new Date('2026-11-27T13:45:00Z');
  const { deps, data } = harness(now);
  assert.match(await runScheduler(deps, now), /Published/);
  const picks = data.get('picks/2026-11-27.json');
  assert.equal(picks.picks.length, 18);
  assert.equal(data.get(picks.inputPath).candidates.length, 18);
  assert.equal(await runScheduler(deps, now), 'nothing to do');
});

test('does not publish late or on a market holiday', async () => {
  const now = new Date('2026-11-27T13:45:00Z');
  const { deps, data } = harness(now);
  deps.clock = () => new Date('2026-11-27T14:00:00Z');
  await assert.rejects(runScheduler(deps, now), /deadline/);
  assert.equal(data.size, 0);
  deps.calendar = async () => null;
  assert.equal(await runScheduler(deps, now), 'market closed');
  assert.equal(data.size, 0);
});

test('respects early close and retries unknowns without losing known results', async () => {
  const morning = new Date('2026-11-27T13:45:00Z');
  const { deps, data } = harness(morning);
  await runScheduler(deps, morning);
  const date = '2026-11-27';
  assert.equal(await runScheduler(deps, new Date('2026-11-27T18:15:00Z')), 'waiting for session close');
  deps.dailyBars = async () => ({ S0: { t: '2026-11-27T05:00:00Z', o: 10, c: 11 } });
  await runScheduler(deps, new Date('2026-11-27T18:30:00Z'));
  assert.deepEqual(data.get(`results/${date}.json`).counts, { winner: 1, loser: 0, flat: 0, unknown: 17 });
  deps.dailyBars = async () => ({ S1: { t: '2026-11-27T05:00:00Z', o: 10, c: 9 } });
  await runScheduler(deps, new Date('2026-11-27T18:45:00Z'));
  assert.deepEqual(data.get(`results/${date}.json`).counts, { winner: 1, loser: 1, flat: 0, unknown: 16 });
});
