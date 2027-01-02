import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { replay } from '../api/src/replay.js';
import { baseline, readSample } from './tick-sample.js';

const file = '.research/ticks.zip';
if (createHash('sha256').update(readFileSync(file)).digest('hex') !==
    '0afc1e8e2db7fc600b1321630de803c93982e3ee0ba219085a6ecbc2b1c395da') {
  throw new Error('Unexpected sample archive. Check the provider format before replaying.');
}
import { variants, study, summarize } from "./strategy-study.js";
const samples = [];
const report = [];
for (const symbol of ['MSFT', 'GOOG']) {
  const extract = kind => execFileSync('unzip', ['-p', file, symbol + '_' + kind + '_2022_01_03.txt'],
    { encoding: 'utf8', maxBuffer: 25000000 });
  const { reference, stats, session, events } = readSample(extract('Quote'), extract('Trade'));
  samples.push({ symbol, reference, session, events });
  for (const [scenario, discount] of [['baseline', 0.025], ['diagnostic', 0.005]]) {
    const plan = baseline(reference, discount);
    const result = replay(plan, session, events, { slippage: 1, latencyMs: 100 });
    report.push({ symbol, scenario, reference, stats, session, plan, result });
    console.log(symbol, scenario, result.outcome, 'net cents:', result.net ?? 'n/a');
  }
}
writeFileSync('.research/replay.json', JSON.stringify(report, null, 2));

const comparisons = variants().map(rule => {
  const results = samples.map(sample => ({ symbol: sample.symbol, ...study(sample, rule) }));
  return { rule, ...summarize(results), results };
});
writeFileSync('.research/strategy-study.json', JSON.stringify(comparisons, null, 2));
console.log('Saved', comparisons.length, 'exploratory comparisons to .research/strategy-study.json');
