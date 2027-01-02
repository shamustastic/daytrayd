import { SYMBOLS } from './watchlist.js';

const reasons = [
  'Example: recent price movement is shown for illustration only.',
  'Example: a hypothetical change in volume might warrant further research.',
  'Example: a fictional trend is included to demonstrate the daily list.',
  'Example: a simulated price pattern is uncertain and may not continue.'
];

function makePicks(previousSession) {
  return SYMBOLS.map((symbol, index) => ({
    symbol,
    reason: reasons[index % reasons.length],
    market: {
      previousSession,
      previousClose: 25 + index * 2,
      headlines: []
    }
  }));
}

const today = {
  date: '2026-03-16',
  generatedAt: '2026-03-16T12:45:00Z',
  dataLimitations: 'These levels illustrate a price range. They are hypothetical, and no trades are simulated or recorded.',
  picks: makePicks('2026-03-13').map((pick, index) => {
    const upper = index === 0 ? 2000 : pick.market.previousClose * 100;
    const reference = Math.round(upper * 0.975);
    const lower = index === 0 ? 1850 : Math.round(reference * 0.985);
    return { ...pick, market: { ...pick.market, previousClose: upper / 100 }, levels: { lower, reference, upper } };
  })
};

const outcomes = [
  ...Array(9).fill('winner'),
  ...Array(7).fill('loser'),
  ...Array(2).fill('flat')
];

const yesterdayPicks = makePicks('2026-03-12').map((pick, index) => {
  const result = outcomes[index];
  const open = result === 'unknown' ? null : 30 + index * 2;
  const close = result === 'unknown' ? null : open + (result === 'winner' ? 1 : result === 'loser' ? -1 : 0);
  return { ...pick, open, close, result };
});

const counts = { winner: 0, loser: 0, flat: 0, unknown: 0 };
for (const pick of yesterdayPicks) counts[pick.result]++;

const yesterday = {
  date: '2026-03-13',
  generatedAt: '2026-03-13T12:45:00Z',
  picks: yesterdayPicks,
  results: { counts, evaluatedAt: '2026-03-13T20:30:00Z' }
};

function sampleSession(date, winners, offset) {
  const picks = yesterdayPicks.map(({ symbol, open }, i) => {
    const winner = (i + offset) % yesterdayPicks.length < winners;
    const move = (i % 5 + 1) * 0.25;
    return { symbol, open, close: open + (winner ? move : -move), result: winner ? 'winner' : 'loser' };
  });
  return { date, picks, total: picks.length, counts: { winner: winners, loser: picks.length - winners, flat: 0, unknown: 0 } };
}

const history = [
  { date: yesterday.date, total: yesterdayPicks.length, counts, picks: yesterdayPicks },
  sampleSession('2026-03-12', 8, 4),
  sampleSession('2026-03-11', 12, 9)
];

export function getSampleData(page) {
  return { today, yesterday, history }[page];
}
