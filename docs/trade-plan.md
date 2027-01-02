# Daytrayd premarket research plan

## Decision to test

By 9 AM Eastern, can we identify a price at which buying a dip has positive expected value after costs, given what the market has already priced in? Test two claims separately.

1. A forecast improves on predicting that the stock closes at the last usable premarket midpoint.
2. A frozen entry and exit plan improves on a simple rule using that same midpoint, on the same symbols and dates, with identical risk and execution assumptions.

A correct closing forecast can still produce a losing trade. A profitable trade can also come from an inaccurate forecast.

## First experiment

Use a fixed watchlist of 20 liquid US stocks, long only, one simulated share and at most one entry per symbol per day. Record every candidate, including abstentions. Freeze a versioned watchlist before evaluation. Results apply to that universe only.

- Collect news, market context and quotes through 8:45 AM ET. Require both event and availability times at or before the cutoff. Reject stale, crossed or missing quotes under a documented freshness rule. Record feed coverage and delay. Never substitute the opening price for a premarket quote.
- Freeze and publish once before 9 AM ET. Keep the original deadline. Late runs record a missed session. Use the exchange calendar for holidays, daylight saving changes and early closes.
- Treat “locked in” as instructions fixed before the bell. Simulated orders become eligible at 9:30 AM ET. No premarket fills, order routing, leverage or overnight strategy in v1.
- Cancel unfilled entries at 11 AM ET. Begin liquidating remaining positions five minutes before scheduled close. These are initial research settings to freeze before testing. Record any failed liquidation as unresolved exposure.

## Build sequence

### 1. Prove the simulator before buying data

Create a pure replay function in api/src/replay.js and deterministic tests in api/test/replay.test.js. Inputs are a frozen plan, calendar session, ordered market events and versioned execution assumptions. Outputs are an event log, fills, fees, exit reason, realized return and data quality flags.

- Validate positive prices and stop < entry < target. A buy limit is a maximum price. Model fills using eligible asks, sell limits using eligible bids, and stop-market exits using a defined trade trigger and the next executable bid after modeled latency. Record spread through quotes, add fees and slippage once, and respect limit prices. A touch alone cannot establish queue priority. Compare conservative trade-through and optimistic touch assumptions.
- Activate linked exits only after entry. Ignore target touches before entry. Model cancellation of the other exit after a fill. Flag races or inconsistent events for review. The simulator simplifies live mechanics. [Alpaca's order documentation](https://docs.alpaca.markets/us/docs/orders-at-alpaca) describes activation and cancellation risks.
- Test gap-through stops, opens below the stop, no entry, early closes, expiry, halts, missing events and duplicate events. Missing coverage is not evidence of no entry. With minute bars, report bounds for ambiguous sequences and show their frequency. Do not assume a favorable ordering.
- Acceptance fixture A uses a $19.50 entry, $20.10 target and $19.20 stop. After an executable entry, a bid through $20.10 hits the target. Fixture B places the same high before entry with no later recovery. The same daily OHLC must produce different outcomes. Fixture C triggers the stop and fills below $19.20.

### 2. Obtain a small historical sample

Keep the cached Marketstack daily preview for UI and daily forecast experiments. It cannot validate premarket signals or execution order. Before subscribing, request a sample with timestamped premarket bid/ask, regular-session quotes and trades, sizes, condition codes, corrections, splits and calendar coverage. Check storage, historical replay, AI processing and public display rights separately.

Normalize times to UTC and assign Eastern session dates. Use as-traded prices for fills. Handle splits consistently across overnight comparisons. Verify one ordinary session, one gap day and one early close by manually tracing events. Start with a few symbols before scaling.

### 3. Compare forecasts and trade rules

Predict remaining return from the premarket midpoint, then convert it to a closing price and interval. Start with the unchanged midpoint and historical volatility. Test gap size, relative premarket volume, sector moves and timestamped news incrementally. Measure what each adds. Let AI summarize sourced evidence without changing numeric levels.

For the first paired experiment, set the target to the forecast close, buy limit 2.5% below target and stop 1.5% below entry, rounded to valid ticks. Apply identical offsets to the unchanged-midpoint baseline. These are illustrative test parameters inspired by the $20 example. Freeze them before evaluation. Flag already marketable entries separately from dip entries. Skip invalid plans and log why.

Measure entry probability and target-before-stop probability conditional on entry. Include timed exits and their actual returns in expectancy. Compare net P&L per candidate using equal reserved capital and zero return for no entry or abstention. Also report net return per fill. Keep unresolved cases visible with sensitivity bounds. Never count missing data as a zero return.

Use chronological training, validation and untouched test periods. Fit only on prior sessions. Freeze parameters and evaluation criteria before opening the test set. Compare paired daily differences with uncertainty intervals resampled by trading day. Report closing error in basis points, interval coverage, fill rate, exit mix, net expectancy and downside. Stress wider spreads, delays and worse fills. Define portfolio cash and exposure limits before reporting portfolio drawdown.

### 4. Publish a private paper journal

Keep the existing Azure Functions, Blob Storage and static UI. Preserve legacy picks and results. Add versioned immutable plans and separate append-only execution records. Store plan ID, symbol, session, cutoff, publication time, input snapshot ID, quote and timestamp, model and rule versions, forecast, entry, target, stop, expiry and liquidation deadline. Replays must never replace published forecasts.

Split the current 15-minute scheduler into preparation, cutoff snapshot, publication and post-close reconciliation. The existing 8:45 invocation leaves little retry time. Use shorter retries before 9 and enforce create-only writes. Replay after close first. A 15-minute timer cannot establish intraday execution order. Alert on missed publication and incomplete market data.

- Today shows the frozen plan, premarket reference, estimated upside, planned reward and risk, and skipped reasons.
- Yesterday shows a timestamped replay with actual simulated prices, costs, exit reason and a separate forecast error.
- History separates prediction accuracy from simulated returns. Keep no-entry, abstained and unresolved counts outside executed win rates. Label historical replay, forward paper results and legacy directional scores separately.

### 5. Decide whether to continue

Run at least 20 forward sessions as an operational shakedown. Reconcile every day against saved inputs. Require reproducible results, no look-ahead, visible missing data and no silent revisions. Require sustained out-of-sample improvement over the baseline after costs under conservative assumptions before claiming an edge. If uncertainty includes no improvement, keep collecting evidence. Public release requires data rights and compliance review. Live brokerage execution is a separate decision.

## Running the first replay tests

Run `node --test api/test/replay.test.js`. The fixtures show the input contract for `replay(plan, session, events, options)`. Supply UTC epoch milliseconds, integer cents and one symbol per stream. The caller converts calendar deadlines, checks the 9 AM publication cutoff and certifies session coverage. An explicit gap invalidates an active simulation. Equal timestamps use feed order. Optional event IDs must be unique within a stream.

Version 1 assumes one share, a five-minute liquidation window, strict quote penetration for limit fills and zero costs unless supplied. Use `limitMode: 'touch'` for the optimistic comparison. The `fee` and `slippage` settings are cents per side. `latencyMs` applies to stop execution. The result reports net cents and percent return on entry price. A missing exit leaves both null. This engine accepts quote and trade events only. Minute-bar ambiguity analysis requires a separate adapter.

## Phase 2 pilot – January 3, 2022

The [FirstRate Data sample](https://tick.firstratedata.com/about/FAQ) includes MSFT and GOOG for one full winter session. Keep it local. To recreate the cache on a fresh checkout with curl and unzip installed, run

```sh
mkdir -p .research
curl -fSL https://tick.firstratedata.com/sample/tickhistory_sample.zip -o .research/ticks.zip
npm run replay:sample
```

The runner pins the archive checksum, reads two quote/trade pairs and writes .research/replay.json. Times are UTC epoch milliseconds and prices are cents. No account or Marketstack credits are needed. This adapter only accepts the sample date. The feed has no separate receipt timestamp, so the 8:45 ET cutoff uses event time only and cannot establish real-time availability.

The last valid quote before cutoff must be at most 30 seconds old. Require a positive size on each side and exclude crossed quotes. Require at least one eligible trade and quote in each of the 390 regular minutes as a sample coverage check. This cannot rule out shorter gaps. Quote timestamps have millisecond precision. Within a millisecond, process quotes before trades as a modeling assumption. Exclude special prints except odd lots, sweeps and trade-through exemptions. The pilot uses strict penetration, one cent adverse slippage per fill subject to price limits, zero fees and 100 ms stop latency.

For both stocks the 2.5% baseline expired unfilled. A separate 0.5% diagnostic exercised both exits at the target. The MSFT entry was at the opening quote and GOOG entered at 09:51:31.937 ET. Both entry asks and exit bids were checked against the original files. The diagnostic is a mechanics check only. Do not use this date for out-of-sample evaluation or select a discount based on these results.

Still needed for broader validation are multiple sessions including gaps and early closes, arrival timestamps, exchange calendar and halt records, split handling, data rights for extended research and a separate holdout period.

## Marketstack Basic intraday coverage

Run `npm run marketstack:intraday` for the December 2026 pilot or `npm run marketstack:intraday -- 2026-12-01 2027-01-01 MSFT` for one symbol. Dates are inclusive start and exclusive end. Each uncached symbol and range uses one request. The command rejects truncated responses. Data and the most recent intraday-audit.json stay under the ignored .research directory.

Of 66 observed symbol-days across AAPL, MSFT and NVDA, 19 had positive volume and a usable close in the 08:30 Eastern bar. All 2,351 bars lacked a usable bid/ask pair. Treating timestamps as interval starts, the 08:30 bar is the last one ending by 08:45. A positive-volume close is only a retrospective proxy. The feed does not establish that the completed bar was available at publication time. Do not substitute it for a midpoint or use these bars to assert bracket fills.

## Daily closing-price experiment v1

Run `npm run forecast` to reproduce the fixed 2024–2026 experiment. It downloads up to three missing daily series, reuses cached files and writes .research/forecast.json. The file includes dated predictions, actuals, skipped observations and a next-session estimate based on the end of the frozen dataset. Run the default intraday import first to include the optional December proxy comparison.

For each 2026 observation, look back 252 prior records for that symbol. Compare one-day returns, five-day returns scaled by the square root of five, and five-day average high-low range divided by close. Use Euclidean distance and the 40 closest previous examples. Apply their median next-session return to the latest close. The 4th and 37th ordered returns provide an exploratory range. Reject invalid prices and split days in labels or input windows. Missing entire dates require separate calendar verification.

The 726 paired observations had mean absolute percentage error of 1.6654% versus 1.6362% for the prior close. The range covered 73.6% of outcomes. Thirty observations were skipped. The model underperformed on each symbol. Keep the previous close as the daily benchmark. The 19 December observations with active 08:30 bars are exploratory only. These historical snapshots do not verify original publication times or revisions. Reserve new dates for validation before changing trade selection.

## Exploratory replay

Run `npm run replay:sample` with the verified FirstRate archive at `.research/ticks.zip`.
The local `.research/strategy-study.json` contains plans, fills, outcomes and equal-weight percentage returns.
The 59 settings vary one parameter at a time around 0.5%, 1% and 2.5% midpoint discounts.
Discounts and fixed stop distances are basis points. A null gain uses the premarket midpoint as target.
An ATR multiple overrides stopBps. Expiry is minutes after open and liquidation is minutes before
scheduled close. Both limits require trade-through of the quoted price. Assume one cent of
slippage per share subject to limits, 100 ms stop latency and zero commissions.

The January 3, 2022 sample is for debugging only. At a 1% discount and 1.5% stop,
MSFT returned −21, −22, −17 and +58 cents per share at 2, 3, 3:30 and 3:55 PM ET.
Keep the original baseline frozen. Reserve later sessions for validation before tuning.
Do not treat variants on the same two stocks as independent observations.

For additional normalized samples, pass study() the last 15 consecutive completed daily bars
as history (ascending close timestamps at in Unix milliseconds, high/low/close in consistent cents)
and the first eligible next-session bid in cents as nextOpenBid. The adapter must verify session
continuity and corporate actions. OvernightNet (JSON key overnightNet) compares a timed sale with
holding unprotected from that deadline until the next open, excluding financing and dividends.
Missing history blocks ATR trials and missing bids leave overnight comparisons null.
