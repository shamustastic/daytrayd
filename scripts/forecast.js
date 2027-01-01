import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { auditBars } from './intraday.js';
import { dailySeries, forecast, summarizeForecasts, walkForward } from '../api/src/forecast.js';

async function daily(symbol) {
  const path = '.research/' + symbol + '-daily.json';
  if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8'));
  const key = process.env.MARKETSTACK_API_KEY;
  if (!key) throw new Error('Missing MARKETSTACK_API_KEY.');
  const url = new URL('https://api.marketstack.com/v2/eod');
  url.search = new URLSearchParams({ access_key: key, symbols: symbol, date_from: '2024-01-01', date_to: '2026-12-31', limit: '1000' });
  const r = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) })
    .catch(() => { throw new Error('Marketstack connection failed.'); });
  if (!r.ok) throw new Error('Marketstack HTTP ' + r.status);
  const p = await r.json().catch(() => null);
  if (!p?.data?.length || p.pagination?.total !== p.data.length) throw new Error('Incomplete daily response.');
  dailySeries(p.data, symbol);
  writeFileSync(path, JSON.stringify(p.data), { flag: 'wx', mode: 0o600 });
  return p.data;
}

mkdirSync('.research', { recursive: true });
const report = {};
const summary = {};
const paired = [];
for (const symbol of ['AAPL', 'MSFT', 'NVDA']) {
  const series = dailySeries(await daily(symbol), symbol);
  const scores = walkForward(series, '2026-01-01');
  const file = '.research/' + symbol + '-2026-12-01-2027-01-01-15min.json';
  if (existsSync(file)) {
    const bars = auditBars(JSON.parse(readFileSync(file, 'utf8')), symbol, '2026-12-01', '2027-01-01');
    for (const { date, proxy } of bars) {
      const row = scores.find(s => s.date === date);
      if (proxy !== null && row && !row.skipped) paired.push({ ...row, symbol, proxy });
    }
  }
  summary[symbol] = summarizeForecasts(scores);
  report[symbol] = { scores, nextSession: forecast(series) };
}
summary.all = summarizeForecasts(Object.values(report).flatMap(r => r.scores));
console.table(summary);
const proxyCheck = summarizeForecasts(paired);
if (paired.length) {
  proxyCheck.proxyBps = summarizeForecasts(paired.map(row => ({ ...row, predicted: row.proxy }))).modelBps;
  console.log('Exploratory December comparison, active premarket bars only', proxyCheck);
}
writeFileSync('.research/forecast.json', JSON.stringify({ version: 1, summary, report, proxyCheck, paired }, null, 2));
