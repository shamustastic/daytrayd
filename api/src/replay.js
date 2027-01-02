// One share, one symbol. Prices and fees are integer cents, times are Unix milliseconds.
// Events are normalized, eligible observations in exchange sequence order.
export function replay(plan, session, events, options = {}) {
  const { entry, stop, target, publishedAt, expiresAt } = plan;
  const { open, close } = session;
  const assumptions = {
    version: 1, limitMode: options.limitMode ?? 'through',
    fee: options.fee ?? 0, slippage: options.slippage ?? 0, latencyMs: options.latencyMs ?? 0
  };
  const { limitMode, fee, slippage, latencyMs } = assumptions;
  const positive = n => Number.isSafeInteger(n) && n > 0;
  const liquidateAt = plan.liquidateAt ?? close - 300000;
  if (![stop, entry, target].every(positive) || !(stop < entry && entry < target)) {
    throw new Error('Expected positive cent prices with stop < entry < target.');
  }
  if (![publishedAt, open, expiresAt, liquidateAt, close].every(Number.isSafeInteger) ||
      !(publishedAt < open && open < expiresAt && expiresAt < liquidateAt && liquidateAt < close)) {
    throw new Error('Invalid session or plan deadlines.');
  }
  if (!['through', 'touch'].includes(limitMode) ||
      ![fee, slippage, latencyMs].every(n => Number.isSafeInteger(n) && n >= 0)) {
    throw new Error('Invalid execution assumptions.');
  }

  const log = [];
  const flags = new Set();
  const seen = new Map();
  let buy = null;
  let sell = null;
  let halted = false;
  let sawQuote = false;
  let triggered = null;
  let previous = -Infinity;
  const record = (at, type, price) => log.push(price === undefined ? { at, type } : { at, type, price });
  function finish(outcome) {
    const fees = fee * (Number(!!buy) + Number(!!sell));
    const net = sell ? sell.price - buy.price - fees : null;
    return { outcome, assumptions, buy, sell, fees, net, returnPct: sell ? 100 * net / buy.price : null,
      flags: [...flags], log };
  }
  function unresolved(reason) {
    flags.add(reason);
    return finish('unresolved');
  }

  // Coverage must be asserted by the data adapter, never inferred from an empty array.
  if (session.complete !== true) return unresolved('unverified-coverage');
  for (const event of events) {
    const { at, id, type, bid, ask, price } = event;
    if (!Number.isSafeInteger(at) || at < previous) throw new Error('Invalid event chronology.');
    previous = at;
    if (at < open) continue;
    if (at >= close || (!buy && at >= expiresAt)) break;
    if (id != null) {
      const signature = JSON.stringify([at, type, bid, ask, price]);
      if (seen.has(id)) {
        if (seen.get(id) !== signature) return unresolved('conflicting-event');
        flags.add('duplicate-event');
        continue;
      }
      seen.set(id, signature);
    }
    if (type === 'gap') return unresolved('missing-events');
    if (type === 'halt' || type === 'resume') {
      halted = type === 'halt';
      record(at, type);
      continue;
    }
    if (halted) continue;
    if (type === 'trade') {
      if (!positive(price)) return unresolved('invalid-trade');
      if (buy && triggered === null && at < liquidateAt && price <= stop) {
        triggered = at;
        record(at, 'stop-trigger', price);
      }
      continue;
    }
    if (type !== 'quote') throw new Error('Expected quote, trade, halt, resume or gap.');
    if (!positive(bid) || !positive(ask) || bid > ask) return unresolved('invalid-quote');
    sawQuote = true;
    if (!buy) {
      if (ask > entry || (ask === entry && limitMode === 'through')) continue;
      buy = { at, price: Math.min(entry, ask + slippage) };
      record(at, 'entry', buy.price);
      if (buy.price <= stop) flags.add('entry-at-or-below-stop');
      continue;
    }
    let reason;
    if (triggered !== null) {
      if (bid >= target) return unresolved('competing-exits');
      if (at < triggered + latencyMs) continue;
      reason = 'stop';
    } else if (at >= liquidateAt) {
      reason = 'timed-exit';
    } else if (bid > target || (bid === target && limitMode === 'touch')) {
      reason = 'target';
    } else continue;
    const proceeds = bid - slippage;
    if (reason !== 'target' && proceeds <= 0) return unresolved('invalid-execution-price');
    sell = { at, price: reason === 'target' ? Math.max(target, proceeds) : proceeds };
    record(at, reason, sell.price);
    return finish(reason);
  }
  if (buy) return unresolved(halted ? 'halted-at-close' : 'no-executable-exit');
  if (!sawQuote) return unresolved('no-entry-quotes');
  record(expiresAt, 'expired');
  return finish('no-entry');
}
