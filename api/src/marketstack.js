import { SYMBOLS, classify, easternParts, summarize, validateDate } from './core.js';

const watchlist = SYMBOLS.slice(0, 20);

export async function importMarketstack(key, now = new Date()) {
  if (!key) throw new Error('Set MARKETSTACK_API_KEY in .env before the first import.');
  // Exclude the current Eastern day so an incomplete bar cannot be scored.
  const today = new Date(easternParts(now).date);
  const daysAgo = days => new Date(today - days * 86400000).toISOString().slice(0, 10);
  const start = daysAgo(42);
  const end = daysAgo(1);
  const url = new URL('https://api.marketstack.com/v2/eod');
  url.search = new URLSearchParams({
    access_key: key, symbols: watchlist.join(','), date_from: start, date_to: end, limit: '1000'
  });
  // Never log the URL or forward the key through redirects.
  let response;
  try {
    response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
  } catch {
    throw new Error('Could not connect to Marketstack. Check your network before retrying.');
  }
  if (!response.ok) throw new Error('Marketstack HTTP ' + response.status + '. Check your API key, plan and usage.');
  const payload = await response.json().catch(() => null);
  if (!Array.isArray(payload?.data) || payload.pagination?.total !== payload.data.length) {
    throw new Error('Invalid or incomplete Marketstack response.');
  }
  const sessions = new Map();
  for (const bar of payload.data) {
    // Marketstack timestamps label the trading date, even at midnight UTC.
    const date = bar.date?.slice(0, 10);
    if (!validateDate(date) || date < start || date > end || !watchlist.includes(bar.symbol)) continue;
    if (!sessions.has(date)) sessions.set(date, new Map());
    const bars = sessions.get(date);
    if (bars.has(bar.symbol)) throw new Error('Ambiguous Marketstack prices for ' + bar.symbol + ' on ' + date);
    bars.set(bar.symbol, bar);
  }
  const history = [...sessions.keys()].sort().reverse().map(date => {
    const picks = watchlist.map(symbol => {
      const bar = sessions.get(date).get(symbol);
      const result = classify(bar?.open, bar?.close);
      return result === 'unknown' ? { symbol, open: null, close: null, result }
        : { symbol, open: bar.open, close: bar.close, result };
    });
    return { date, picks, total: picks.length, counts: summarize(picks) };
  }).filter(day => day.counts.unknown < watchlist.length);
  if (!history.length) throw new Error('Marketstack returned no usable daily prices.');
  return { importedAt: now.toISOString(), history };
}

export function previewPages({ importedAt, history }) {
  const latest = history[0];
  const picks = latest.picks.map(pick => ({
    ...pick, reason: 'Fixed development watchlist · Marketstack end-of-day prices.',
    market: { previousSession: latest.date, previousClose: pick.close }
  }));
  return {
    today: { date: latest.date, generatedAt: importedAt, picks, dataLimitations: 'Latest saved closing prices. Missing prices are unavailable.' },
    yesterday: { date: latest.date, generatedAt: importedAt, picks, results: { counts: latest.counts, evaluatedAt: importedAt } },
    history
  };
}
