import { watchlist } from '../../web/watchlist.js';

const groups = new Map(watchlist.map(company => [company.symbol, company.group]));
const initial = {
  version: 1,
  philosophy: 'Test whether a stock’s previous open-to-close move or the average move of its peers better estimates its next open-to-close move.',
  weights: { stock: 50, peers: 50 }
};
const empty = { sessions: 0, stock: 0, peers: 0, combined: 0 };
const prefix = 'research/peer-momentum-v1';
const path = date => prefix + '/' + date + '.json';
const move = (open, close) => 100 * (close / open - 1);

export async function snapshotResearch(deps, date, candidates) {
  const priorDate = (await deps.listDates(prefix)).find(day => day < date);
  const previous = priorDate ? await deps.readJson(path(priorDate)) : null;
  if (priorDate && !previous) throw new Error('Missing prior research review.');
  const model = previous?.nextModel ?? initial;
  const observations = candidates.filter(c => groups.has(c.symbol) &&
    c.previousSession < date && [c.previousOpen, c.previousClose].every(n => Number.isFinite(n) && n > 0))
    .map(c => ({ symbol: c.symbol, group: groups.get(c.symbol), session: c.previousSession,
      stock: move(c.previousOpen, c.previousClose) }));
  const forecasts = [];
  for (const item of observations) {
    const others = observations.filter(p => p.group === item.group && p.symbol !== item.symbol && p.session === item.session);
    if (!others.length) continue;
    const peers = others.reduce((sum, p) => sum + p.stock, 0) / others.length;
    const combined = (model.weights.stock * item.stock + model.weights.peers * peers) / 100;
    forecasts.push({ ...item, peers, combined });
  }
  return { model, priorDate: priorDate ?? null, window: previous?.carry ?? empty, forecasts };
}

export function review(snapshot, results) {
  const { model, window, forecasts, priorDate } = snapshot;
  const actual = new Map(results.picks.map(p => [p.symbol, p]));
  const errors = { stock: 0, peers: 0, combined: 0 };
  const record = { date: results.date, priorDate, model, nextModel: model, carry: window,
    change: 'Weights stayed the same.' };
  if (!forecasts.length || forecasts.length !== actual.size || forecasts.some(f => {
    const p = actual.get(f.symbol);
    return !(p?.open > 0 && p.close > 0);
  })) return { ...record, why: 'Some forecasts or prices were missing. This session was excluded.' };

  const totals = { ...window, sessions: window.sessions + 1 };
  for (const f of forecasts) {
    const p = actual.get(f.symbol);
    const observed = move(p.open, p.close);
    for (const key of Object.keys(errors)) {
      errors[key] += Math.abs(f[key] - observed) / forecasts.length;
    }
  }
  for (const key of Object.keys(errors)) totals[key] += errors[key];
  record.dailyErrorPctPoints = errors;
  record.windowTotals = totals;
  record.carry = totals;
  if (totals.sessions < 20) return { ...record,
    why: 'Collected ' + totals.sessions + ' of 20 complete sessions needed to compare forecast errors.' };

  record.carry = empty;
  const stockError = totals.stock / totals.sessions;
  const peerError = totals.peers / totals.sessions;
  const gap = peerError - stockError;
  record.why = 'Over 20 sessions, the average absolute error was ' + stockError.toFixed(3) +
    ' percentage points for individual stocks and ' + peerError.toFixed(3) + ' for peers. ';
  if (Math.abs(gap) < 0.1) {
    record.why += 'The difference was below the 0.10 percentage point threshold.';
    return record;
  }
  const stock = model.weights.stock + Math.sign(gap) * 5;
  if (stock < 20 || stock > 80) {
    record.why += 'The more accurate factor already has the maximum weight of 80%.';
    return record;
  }
  record.nextModel = { ...model, version: model.version + 1, weights: { stock, peers: 100 - stock } };
  record.change = 'Individual stock weight changed from ' + model.weights.stock + '% to ' + stock +
    '%. Peer weight changed from ' + model.weights.peers + '% to ' + (100 - stock) + '%.';
  record.why += 'The ' + (gap > 0 ? 'individual stock' : 'peer') + ' estimate had the smaller error.';
  return record;
}

export async function saveReview(deps, publication, results, now) {
  const key = path(results.date);
  if (await deps.readJson(key)) return;
  const input = await deps.readJson(publication.inputPath);
  if (!input?.research) return; // Legacy publication
  await deps.writeJson(key, { ...review(input.research, results), inputPath: publication.inputPath,
    reviewedAt: now.toISOString() }, true);
}
