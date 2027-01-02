import { app } from '@azure/functions';
import { easternParts, jsonResponse } from './core.js';
import { calendar, dailyBars, generateIdeas, marketInputs, previousMarketSession } from './providers.js';
import { listDates, readJson, writeJson } from './storage.js';
import { runScheduler } from './scheduler.js';

const picksPath = date => `picks/${date}.json`;
const resultsPath = date => `results/${date}.json`;

async function combined(date) {
  const picks = await readJson(picksPath(date));
  if (!picks) return null;
  const results = await readJson(resultsPath(date));
  const bySymbol = new Map((results?.picks || []).map(pick => [pick.symbol, pick]));
  return {
    ...picks,
    picks: picks.picks.map(pick => ({ ...pick, ...(bySymbol.get(pick.symbol) || { open: null, close: null, result: 'unknown' }) })),
    results: results ? { counts: results.counts, evaluatedAt: results.evaluatedAt } : null
  };
}

app.http('today', {
  methods: ['GET'], authLevel: 'anonymous', route: 'today',
  handler: async () => jsonResponse(await combined(easternParts().date))
});

app.http('yesterday', {
  methods: ['GET'], authLevel: 'anonymous', route: 'yesterday',
  handler: async () => {
    const today = easternParts().date;
    const date = await previousMarketSession(today);
    return jsonResponse(await combined(date));
  }
});

app.http('history', {
  methods: ['GET'], authLevel: 'anonymous', route: 'history',
  handler: async () => {
    const today = easternParts().date;
    const dates = (await listDates('picks')).filter(date => date < today);
    const history = await Promise.all(dates.map(async date => {
      const { picks, results } = await combined(date);
      return {
        date,
        total: picks.length,
        picks: picks.map(({ symbol, result, open, close }) => ({ symbol, result, open, close })),
        counts: results?.counts || { winner: 0, loser: 0, flat: 0, unknown: picks.length },
        evaluatedAt: results?.evaluatedAt || null
      };
    }));
    return { jsonBody: history };
  }
});

app.timer('marketScheduler', {
  schedule: '0 */15 * * * *',
  handler: async (_timer, context) => {
    const message = await runScheduler({
      listDates, readJson, writeJson, calendar, marketInputs, generateIdeas, dailyBars, clock: () => new Date()
    });
    context.log(message);
  }
});
