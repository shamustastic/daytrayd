import { snapshotResearch, saveReview } from './research.js';
import { easternParts, evaluate, summarize, timeMinutes } from './core.js';

const picksPath = date => `picks/${date}.json`;
const resultsPath = date => `results/${date}.json`;

export async function runScheduler(deps, now = new Date()) {
  const { date, minutes } = easternParts(now);
  const generateWindow = minutes >= 8 * 60 + 15 && minutes < 9 * 60;
  const resultWindow = minutes >= 12 * 60 && minutes <= 20 * 60;
  if (!generateWindow && !resultWindow) return 'outside scheduled windows';
  const existing = await deps.readJson(picksPath(date));
  if ((generateWindow && existing) || (resultWindow && !existing)) return 'nothing to do';
  const session = await deps.calendar(date);
  if (!session) return 'market closed';

  if (generateWindow) {
    const candidates = await deps.marketInputs(now);
    const ideas = await deps.generateIdeas(candidates);
    const finished = deps.clock();
    const finishedEastern = easternParts(finished);
    if (finishedEastern.date !== date || finishedEastern.minutes >= 9 * 60) {
      throw new Error('Generation finished after the 9:00 AM Eastern deadline; no ideas were published.');
    }
    const sources = new Map(candidates.map(candidate => [candidate.symbol, candidate]));
    const inputPath = `inputs/${date}/${finished.toISOString()}.json`;
    const document = {
      date,
      generatedAt: finished.toISOString(),
      dataSource: 'Alpaca IEX',
      dataLimitations: 'IEX prices reflect one exchange, not the consolidated US market. Social and cultural trends are not included.',
      promptVersion: process.env.IDEAS_PROMPT_VERSION || 'default-v1',
      model: process.env.AZURE_OPENAI_DEPLOYMENT || 'unconfigured',
      inputPath,
      picks: ideas.map(idea => ({ ...idea, market: sources.get(idea.symbol) }))
    };
    const stored = await deps.writeJson(inputPath, {
      research: await snapshotResearch(deps, date, candidates),
      date, collectedAt: now.toISOString(), candidates,
      promptVersion: document.promptVersion,
      rankingGuidance: process.env.IDEAS_PROMPT || null,
      model: document.model
    }, true);
    if (!stored) throw new Error('Input snapshot already exists; refusing to publish without a matching snapshot.');
    const beforePublish = easternParts(deps.clock());
    if (beforePublish.date !== date || beforePublish.minutes >= 9 * 60) {
      throw new Error('The publication deadline passed while storing inputs; no ideas were published.');
    }
    const published = await deps.writeJson(picksPath(date), document, true);
    return published ? `Published ${date} ideas.` : `Ideas for ${date} already exist.`;
  }

  if (minutes < timeMinutes(session.close) + 20) return 'waiting for session close';
  const previous = await deps.readJson(resultsPath(date));
  if (previous && previous.counts.unknown === 0) {
    await saveReview(deps, existing, previous, now);
    return 'results already complete';
  }
  const bars = await deps.dailyBars(date, existing.picks.map(pick => pick.symbol));
  const results = evaluate(existing.picks, bars, date, now);
  if (previous) {
    const known = new Map(previous.picks.filter(pick => pick.result !== 'unknown').map(pick => [pick.symbol, pick]));
    results.picks = results.picks.map(pick => known.get(pick.symbol) || pick);
    results.counts = summarize(results.picks);
  }
  await deps.writeJson(resultsPath(date), results);
  if (!results.counts.unknown || minutes === 20 * 60) await saveReview(deps, existing, results, now);
  return `Recorded ${date} results; ${results.counts.unknown} unknown.`;
}
