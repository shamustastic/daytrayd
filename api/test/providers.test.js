import test from 'node:test';
import assert from 'node:assert/strict';
import { SYMBOLS } from '../src/core.js';
import { dailyBars, generateIdeas, marketInputs } from '../src/providers.js';

test('provider adapters use historical IEX data, previous sessions, news and validated AI output', async t => {
  const originalFetch = globalThis.fetch;
  const names = ['ALPACA_API_KEY', 'ALPACA_API_SECRET', 'AZURE_OPENAI_ENDPOINT', 'AZURE_OPENAI_API_KEY', 'AZURE_OPENAI_DEPLOYMENT'];
  const original = Object.fromEntries(names.map(name => [name, process.env[name]]));
  t.after(() => {
    globalThis.fetch = originalFetch;
    for (const name of names) {
      if (original[name] === undefined) delete process.env[name];
      else process.env[name] = original[name];
    }
  });
  Object.assign(process.env, {
    ALPACA_API_KEY: 'test', ALPACA_API_SECRET: 'test',
    AZURE_OPENAI_ENDPOINT: 'https://example.openai.azure.com',
    AZURE_OPENAI_API_KEY: 'test', AZURE_OPENAI_DEPLOYMENT: 'model'
  });
  const calls = [];
  globalThis.fetch = async (input, options) => {
    const url = new URL(input);
    calls.push(url);
    let data;
    if (url.pathname === '/v2/calendar') {
      data = [{ date: '2026-06-05', close: '16:00' }, { date: '2026-06-08', close: '16:00' }];
    } else if (url.pathname === '/v2/stocks/bars') {
      assert.equal(url.searchParams.get('feed'), 'iex');
      data = {
        bars: Object.fromEntries(SYMBOLS.map(symbol => [symbol, [
          { t: '2026-06-05T04:00:00Z', o: 10, c: 11, v: 100 },
          { t: '2026-06-08T04:00:00Z', o: 11, c: 12, v: 100 }
        ]])), next_page_token: null
      };
    } else if (url.pathname === '/v1beta1/news') {
      data = { news: [{ symbols: ['AAPL'], headline: 'A headline', source: 'Example', created_at: '2026-06-08T11:00:00Z', url: 'https://example.com' }] };
    } else {
      const request = JSON.parse(options.body);
      assert.equal(request.response_format.type, 'json_object');
      data = { choices: [{ message: { content: JSON.stringify({ ideas: SYMBOLS.slice(0, 20).map(symbol => ({ symbol, reason: 'Uncertain historical trend.' })) }) } }] };
    }
    return { ok: true, json: async () => data };
  };
  const candidates = await marketInputs(new Date('2026-06-08T12:15:00Z'));
  assert.equal(candidates.length, SYMBOLS.length);
  assert.equal(candidates[0].previousSession, '2026-06-05');
  assert.equal(candidates[0].history.length, 1);
  assert.equal(candidates[0].headlines.length, 1);
  assert.equal((await generateIdeas(candidates)).length, 20);
  const bars = await dailyBars('2026-06-08', ['AAPL']);
  assert.equal(bars.AAPL.c, 12);
  assert.ok(calls.some(url => url.pathname.includes('/chat/completions')));
});
