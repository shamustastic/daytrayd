// The two FirstRate sample pairs cover a single winter session in Eastern time.
const midnight = Date.parse('2022-01-03T00:00:00-05:00');
const minute = 60000;
const cutoff = midnight + 525 * minute;
const open = midnight + 570 * minute;
const close = midnight + 960 * minute;

function timestamp(value) {
  const match = /^2022-01-03 (\d\d):(\d\d):(\d\d)\.(\d{3,6})$/.exec(value);
  if (!match || +match[1] > 23 || +match[2] > 59 || +match[3] > 59) throw new Error('Unexpected sample timestamp.');
  return midnight + (+match[1] * 60 + +match[2]) * minute + +match[3] * 1000 + Number(match[4].slice(0, 3));
}

export function readSample(quotes, trades) {
  const events = [];
  const coverage = { quote: new Set(), trade: new Set() };
  const stats = { rejectedQuotes: 0, excludedTrades: 0, quote: 0, trade: 0 };
  let reference;
  for (const [type, text] of [['quote', quotes], ['trade', trades]]) {
    for (const line of text.split(/\r?\n/)) {
      if (!line) continue;
      const fields = line.split(',');
      const at = timestamp(fields[0]);
      if (at >= close || (at < open && (type === 'trade' || at >= cutoff))) continue;
      let event;
      if (type === 'quote') {
        const bid = Math.round(Number(fields[1]) * 100);
        const ask = Math.round(Number(fields[4]) * 100);
        if (!(bid > 0 && ask >= bid && +fields[2] > 0 && +fields[5] > 0)) {
          stats.rejectedQuotes++;
          continue;
        }
        event = { type, at, bid, ask };
        if (at < open) {
          if (!reference || reference.at <= at) reference = event;
          continue;
        }
      } else {
        // Only ordinary, odd-lot and sweep prints (including trade-through exemptions).
        if (fields.length !== 5 || !/^(?:[BSM](?:-[BSM])*)?$/.test(fields[4]) ||
            !(+fields[1] > 0 && +fields[2] > 0)) {
          stats.excludedTrades++;
          continue;
        }
        // Round up sub-cent prints so a print above a cent stop cannot trigger it.
        event = { type, at, price: Math.ceil(Number(fields[1]) * 100 - 1e-8) };
      }
      events.push(event);
      coverage[type].add(Math.floor((at - open) / minute));
      stats[type]++;
    }
  }
  if (!reference || cutoff - reference.at > 30000) throw new Error('Missing or stale premarket quote.');
  // Stable sort preserves file order. Quotes precede trades within the same millisecond.
  events.sort((a, b) => a.at - b.at);
  const complete = Object.values(coverage).every(minutes => minutes.size === (close - open) / minute);
  return { reference, stats, session: { open, close, complete }, events };
}

export function baseline(reference, discount = 0.025) {
  const target = Math.round((reference.bid + reference.ask) / 2);
  const entry = Math.round(target * (1 - discount));
  return { target, entry, stop: Math.round(entry * 0.985), publishedAt: cutoff, expiresAt: open + 90 * minute };
}
