import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { SYMBOLS, validateDate } from '../api/src/core.js';
import { auditBars, fetchBars } from './intraday.js';

const [start = '2026-12-01', end = '2027-01-01', ...requested] = process.argv.slice(2);
const symbols = requested.length ? [...new Set(requested)] : ['AAPL', 'MSFT', 'NVDA'];
if (!validateDate(start) || !validateDate(end) || end <= start || Date.parse(end) - Date.parse(start) > 31 * 86400000 ||
    !symbols.every(s => SYMBOLS.includes(s) || ['AAPL', 'MSFT'].includes(s))) throw new Error('Use a 1–31 day range and known watchlist symbols.');
mkdirSync('.research', { recursive: true });
const report = {};
for (const symbol of symbols) {
  const file = '.research/' + symbol + '-' + start + '-' + end + '-15min.json';
  const cached = existsSync(file);
  const rows = cached ? JSON.parse(readFileSync(file, 'utf8'))
    : await fetchBars(symbol, start, end, process.env.MARKETSTACK_API_KEY);
  const days = auditBars(rows, symbol, start, end);
  if (!days.length) throw new Error('No bars within requested dates.');
  if (!cached) writeFileSync(file, JSON.stringify(rows), { mode: 0o600, flag: 'wx' });
  report[symbol] = days;
  const sum = field => days.reduce((n, d) => n + d[field], 0);
  console.log(symbol, cached ? 'cached' : 'downloaded', sum('bars'), 'bars,', sum('quotes'), 'bid/ask pairs,',
    days.filter(d => d.proxy !== null).length, '/', days.length, 'days with active 08:30 ET bar,',
    days.filter(d => d.active).length, 'days with earlier or current volume');
}
writeFileSync('.research/intraday-audit.json', JSON.stringify(report, null, 2));
