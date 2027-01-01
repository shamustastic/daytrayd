import { easternParts, validateDate } from '../api/src/core.js';

export async function fetchBars(symbol, start, end, key) {
  if (!key) throw new Error('Missing MARKETSTACK_API_KEY.');
  const url = new URL('https://api.marketstack.com/v2/intraday');
  url.search = new URLSearchParams({ access_key: key, symbols: symbol, interval: '15min',
    after_hours: 'true', date_from: start, date_to: end, limit: '1000' });
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) })
    .catch(() => { throw new Error('Marketstack connection failed.'); });
  if (!response.ok) throw new Error('Marketstack HTTP ' + response.status);
  const payload = await response.json().catch(() => null);
  if (!Array.isArray(payload?.data) || !payload.data.length || payload.pagination?.total !== payload.data.length) {
    throw new Error('Empty or truncated intraday data. Try a shorter date range.');
  }
  return payload.data;
}

export function auditBars(rows, symbol, start, end) {
  if (!validateDate(start) || !validateDate(end) || start >= end) throw new Error('Invalid range.');
  const days = new Map();
  const seen = new Set();
  for (const row of rows) {
    const at = Date.parse(row.date);
    if (!Number.isFinite(at) || row.symbol !== symbol || at % 900000 !== 0 || seen.has(at)) {
      throw new Error('Unexpected symbol, timestamp or duplicate bar.');
    }
    seen.add(at);
    const { date, minutes } = easternParts(new Date(at));
    if (date < start || date >= end) continue;
    if (!days.has(date)) days.set(date, { date, bars: 0, quotes: 0, premarket: 0, active: 0, proxy: null });
    const day = days.get(date);
    day.bars++;
    if (row.bid_price > 0 && row.ask_price >= row.bid_price) day.quotes++;
    // Treat timestamps as interval starts. Exclude the still-forming 08:45 bar.
    if (minutes < 240 || minutes + 15 > 525) continue;
    day.premarket++;
    if (!Number.isFinite(row.volume) || row.volume <= 0 || !Number.isFinite(row.close) || row.close <= 0) continue;
    day.active++;
    if (minutes === 510) day.proxy = row.close;
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}
