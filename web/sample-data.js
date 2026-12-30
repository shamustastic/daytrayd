const reasons = [
  'Example: recent price movement is shown for illustration only.',
  'Example: a hypothetical change in volume might warrant further research.',
  'Example: a fictional trend is included to demonstrate the daily list.',
  'Example: a simulated price pattern is uncertain and may not continue.'
];

function makePicks(previousSession) {
  return Array.from({ length: 20 }, (_, index) => ({
    symbol: `DEMO${String(index + 1).padStart(2, '0')}`,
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
  dataLimitations: 'Fictional symbols, prices, and explanations. This is not market data.',
  picks: makePicks('2026-03-13')
};

const outcomes = [
  ...Array(9).fill('winner'),
  ...Array(7).fill('loser'),
  ...Array(2).fill('flat'),
  ...Array(2).fill('unknown')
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

const history = [
  { date: yesterday.date, total: yesterdayPicks.length, counts },
  { date: '2026-03-12', total: 20, counts: { winner: 8, loser: 10, flat: 1, unknown: 1 } },
  { date: '2026-03-11', total: 20, counts: { winner: 12, loser: 6, flat: 2, unknown: 0 } }
];

export function getSampleData(page) {
  return { today, yesterday, history }[page];
}
