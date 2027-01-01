import test from 'node:test';
import assert from 'node:assert/strict';
import { auditBars, fetchBars } from '../../scripts/intraday.js';

const bar = { symbol: 'MSFT', date: '2026-12-01T13:30:00+0000', close: 100, volume: 5 };
const audit = rows => auditBars(rows, 'MSFT', '2026-12-01', '2026-12-02');

test('only positive volume in the last completed bar qualifies for the 8:45 proxy', () => {
  const future = { ...bar, date: '2026-12-01T13:45:00Z', close: 200 };
  assert.equal(audit([future, bar])[0].proxy, 100);
  assert.equal(audit([future, { ...bar, volume: 0 }])[0].proxy, null);
  assert.equal(auditBars([{ ...bar, date: '2026-07-01T12:30:00Z' }], 'MSFT', '2026-07-01', '2026-07-02')[0].proxy, 100);
  assert.throws(() => audit([bar, bar]), /duplicate/);
});

test('reject truncated intraday responses without automatic retries', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ data: [bar], pagination: { total: 2 } }));
  await assert.rejects(fetchBars('MSFT', '2026-12-01', '2026-12-02', 'test'), /truncated/);
  assert.equal(mock.mock.callCount(), 1);
});
