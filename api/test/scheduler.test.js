import test from 'node:test';
import assert from 'node:assert/strict';
import { runScheduler } from '../src/scheduler.js';

function harness(now) {
  const data = new Map();
  const candidates = Array.from({ length: 18 }, (_, i) => ({ symbol: `S${i}` }));
  const deps = {
    listDates: async () => [],
    readJson: async path => data.get(path) || null,
    writeJson: async (path, value, onlyIfAbsent) => {
      if (onlyIfAbsent && data.has(path)) return false;
      data.set(path, structuredClone(value));
      return true;
    },
    calendar: async () => ({ date: '2026-11-27', close: '13:00' }),
    marketInputs: async () => candidates,
    generateIdeas: async inputs => inputs.map(({ symbol }) => ({ symbol, reason: 'Uncertain historical trend.' })),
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

test('private research revisions carry forward once and recover after a failed review write', async () => {
  const now = new Date('2026-11-27T13:45:00Z');
  const { deps, data } = harness(now);
  const prefix = 'research/peer-momentum-v1';
  const key = prefix + '/2026-11-27.json';
  deps.marketInputs = async () => ['NVDA', 'AMD'].map((symbol, i) => ({
    symbol, previousSession: '2026-11-25', previousOpen: 100, previousClose: i ? 99 : 101
  }));
  deps.listDates = async () => ['2026-11-25'];
  data.set(prefix + '/2026-11-25.json', {
    nextModel: { version: 2, weights: { stock: 55, peers: 45 } },
    carry: { sessions: 19, stock: 0, peers: 38, combined: 17.1 }
  });
  await runScheduler(deps, now);
  const publication = data.get('picks/2026-11-27.json');
  assert.equal(publication.research, undefined);
  const research = data.get(publication.inputPath).research;
  assert.equal(research.forecasts.length, 2);
  assert.ok(research.forecasts[0].peers < 0);
  deps.dailyBars = async () => ({
    NVDA: { t: '2026-11-27T05:00:00Z', o: 100, c: 101 },
    AMD: { t: '2026-11-27T05:00:00Z', o: 100, c: 99 }
  });
  const evening = new Date('2026-11-27T18:30:00Z');
  const write = deps.writeJson;
  deps.writeJson = async (...args) => {
    if (args[0] === key) throw new Error('write failed');
    return write(...args);
  };
  await assert.rejects(runScheduler(deps, evening), /write failed/);
  deps.writeJson = write;
  await runScheduler(deps, evening);
  const report = data.get(key);
  assert.match(report.change, /55% to 60%/);
  assert.match(report.why, /smaller error/);
  assert.equal(report.carry.sessions, 0);
  await runScheduler(deps, evening);
  assert.equal(data.get(key), report);
  deps.listDates = async () => ['2026-11-27', '2026-11-25'];
  deps.clock = () => new Date('2026-11-30T13:45:00Z');
  await runScheduler(deps, deps.clock());
  const next = data.get(data.get('picks/2026-11-30.json').inputPath).research;
  assert.equal(next.model.version, 3);
  assert.deepEqual(next.model.weights, { stock: 60, peers: 40 });
});

test('incomplete sessions get a private explanation at the last retry only', async () => {
  const morning = new Date('2026-11-27T13:45:00Z');
  const { deps, data } = harness(morning);
  await runScheduler(deps, morning);
  const key = 'research/peer-momentum-v1/2026-11-27.json';
  await runScheduler(deps, new Date('2026-11-28T00:45:00Z'));
  assert.equal(data.has(key), false);
  await runScheduler(deps, new Date('2026-11-28T01:00:00Z'));
  assert.match(data.get(key).why, /missing/);
  assert.equal(data.get(key).carry.sessions, 0);
});
