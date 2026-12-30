import test from 'node:test';
import assert from 'node:assert/strict';
import { importMarketstack, previewPages } from '../src/marketstack.js';

test('one Marketstack import supplies all three pages without shifting midnight dates', async t => {
  const data = [
    { symbol: 'AAPL', date: '2026-06-04T00:00:00+0000', open: 11, close: 10 },
    { symbol: 'AAPL', date: '2026-06-05T00:00:00+0000', open: 10, close: 11 },
    { symbol: 'MSFT', date: '2026-06-05T00:00:00+0000', open: 20, close: 20 },
    { symbol: 'NVDA', date: '2026-06-08T00:00:00+0000', open: 20, close: 21 }
  ];
  const fetch = t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url.origin + url.pathname, 'https://api.marketstack.com/v2/eod');
    assert.equal(url.searchParams.get('date_to'), '2026-06-07');
    assert.equal(url.searchParams.get('symbols').split(',').length, 20);
    return Response.json({ pagination: { total: data.length }, data });
  });
  const pages = previewPages(await importMarketstack('secret', new Date('2026-06-08T12:00:00Z')));
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(pages.today.picks[0].market.previousClose, 11);
  assert.equal(pages.yesterday.date, '2026-06-05');
  assert.deepEqual(pages.history[0].counts, { winner: 1, loser: 0, flat: 1, unknown: 18 });
  assert.equal(pages.history[1].picks[0].result, 'loser');
  assert.ok(!JSON.stringify(pages).includes('secret'));
});

test('Marketstack rejects missing credentials, quota errors and truncated responses', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 429 }));
  await assert.rejects(importMarketstack(''), /MARKETSTACK_API_KEY/);
  assert.equal(fetch.mock.callCount(), 0);
  await assert.rejects(importMarketstack('secret'), /429/);
  fetch.mock.mockImplementation(async () => Response.json({ pagination: { total: 30 }, data: [] }));
  await assert.rejects(importMarketstack('secret'), /incomplete/);
});
