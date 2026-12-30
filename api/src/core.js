export const SYMBOLS = [
  'AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'AMD', 'INTC', 'NFLX',
  'AVGO', 'CRM', 'ADBE', 'ORCL', 'PLTR', 'UBER', 'ABNB', 'SHOP', 'COIN', 'HOOD',
  'JPM', 'BAC', 'GS', 'V', 'MA', 'PYPL', 'WMT', 'COST', 'TGT', 'HD',
  'DIS', 'NKE', 'SBUX', 'MCD', 'BA', 'CAT', 'GE', 'XOM', 'CVX', 'OXY',
  'LLY', 'JNJ', 'PFE', 'MRK', 'UNH', 'ABBV', 'T', 'VZ', 'GM', 'F'
];

export function easternParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return { date: `${value.year}-${value.month}-${value.day}`, minutes: Number(value.hour) * 60 + Number(value.minute) };
}

export function timeMinutes(value) {
  if (!/^\d{2}:\d{2}$/.test(value)) throw new Error(`Invalid market time: ${value}`);
  const [hours, minutes] = value.split(':').map(Number);
  if (hours > 23 || minutes > 59) throw new Error(`Invalid market time: ${value}`);
  return hours * 60 + minutes;
}

export function classify(open, close) {
  if (!Number.isFinite(open) || open <= 0 || !Number.isFinite(close) || close <= 0) return 'unknown';
  return close > open ? 'winner' : close < open ? 'loser' : 'flat';
}

export function summarize(picks) {
  const counts = { winner: 0, loser: 0, flat: 0, unknown: 0 };
  for (const pick of picks) counts[pick.result]++;
  return counts;
}

export function validateIdeas(content, candidates) {
  const parsed = JSON.parse(content);
  if (!Array.isArray(parsed.ideas) || parsed.ideas.length !== 20) throw new Error('AI must return exactly 20 ideas.');
  const allowed = new Set(candidates.map(candidate => candidate.symbol));
  const seen = new Set();
  return parsed.ideas.map(idea => {
    if (!idea || typeof idea.symbol !== 'string' || !allowed.has(idea.symbol) || seen.has(idea.symbol)) {
      throw new Error('AI returned an unknown or duplicate symbol.');
    }
    if (typeof idea.reason !== 'string' || idea.reason.trim().length < 10 || idea.reason.length > 500) {
      throw new Error(`AI returned an invalid explanation for ${idea.symbol}.`);
    }
    seen.add(idea.symbol);
    return { symbol: idea.symbol, reason: idea.reason.trim() };
  });
}

export function evaluate(picks, bars, date, evaluatedAt = new Date()) {
  const evaluated = picks.map(pick => {
    const bar = bars[pick.symbol];
    const matchesDate = bar && typeof bar.t === 'string' && !Number.isNaN(Date.parse(bar.t))
      && easternParts(new Date(bar.t)).date === date;
    const open = matchesDate && Number.isFinite(bar.o) && bar.o > 0 ? bar.o : null;
    const close = matchesDate && Number.isFinite(bar.c) && bar.c > 0 ? bar.c : null;
    return { symbol: pick.symbol, open, close, result: classify(open, close) };
  });
  return { date, evaluatedAt: evaluatedAt.toISOString(), picks: evaluated, counts: summarize(evaluated) };
}

export function validateDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

export function jsonResponse(value) {
  return value === null
    ? { body: 'null', headers: { 'Content-Type': 'application/json' } }
    : { jsonBody: value };
}
