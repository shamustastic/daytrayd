# Daytrayd

An experimental, public journal of AI-generated US equity ideas. It is not investment advice; an educational label or disclaimer alone does not determine regulatory obligations. Review applicable law, exchange rules, and data licenses before publishing.

The site has Today, Yesterday (the previous market session), and History views. It does not place trades or manage accounts.

## What works and what is not configured

- Azure Functions runs the scheduler and serves three read-only JSON endpoints. Private Azure Blob Storage stores snapshots and results.
- Alpaca's IEX feed supplies historical daily bars; Alpaca news supplies recent headlines. The fixed AI watchlist in `web/watchlist.js` covers six AI model and application companies, six chipmakers and six infrastructure providers. AI reviews all 18 companies using up to 10 previous-session bars and available headlines.
- **Social and cultural trends are not implemented.** The site discloses this; they are not inferred or fabricated. Premarket prices are not included.
- IEX represents one exchange. Its daily-bar open and close are **not official consolidated US opening and closing prices**, and results can differ from other sources. Daily-bar eligibility rules also apply. A winner has a higher IEX daily close than open; a loser has a lower close; unchanged is flat and unavailable is unknown.
- Azure OpenAI and market-data credentials are not included. Azure OpenAI is generally paid; this project does **not** provision services, subscribe to paid plans, or enforce a spending cap. Free credits and tiers may be limited or unavailable. Without credentials, the application cannot produce real picks.
- A model's rationale is not independently fact-checked; output validation checks the number and uniqueness of symbols and the presence of explanations, not accuracy or investment performance.

## How scheduling works

The timer wakes every 15 minutes using UTC and checks the time in `America/New_York`, including daylight-saving changes. On a market session, generation is attempted at 8:15, 8:30, and 8:45 AM Eastern until one valid set of all 18 watchlist companies is published. Generation that finishes at or after 9 AM is rejected. Delivery by 9 AM is a target, **not a guarantee**: cold starts, service failures, network delays, or publication latency can prevent it.

Alpaca's market calendar determines holidays and the scheduled close, including early closes. Results are attempted on the first timer run at least 20 minutes after close and retried through 8 PM Eastern if prices are unknown. Known results are retained on retry. Failures are logged and surfaced as missing/unknown data, not fabricated. A complete failure or outage beyond these windows requires manual operational recovery; there is no automatic multi-day backfill.

The daily picks blob is written only once. The input snapshot and prompt configuration are retained privately for auditing. History includes sessions with published picks; when results are missing, all ideas for that session are unknown. There is no claim that winners represent achievable returns, especially given execution costs, spreads, and IEX limitations.

## Run locally

Requirements: Node.js 24 (or another Azure Functions-supported Node version), Azure Functions Core Tools v4, and Azure Storage or Azurite. Installing dependencies alone does not incur AI usage:

```powershell
npm install
npm run build
npm test
npm run check
```

Create `local.settings.json` in the project root (never commit it), and fill in real values only when you are ready to use the services:

```json
{
  "IsEncrypted": false,
  "Values": {
    "AzureWebJobsStorage": "UseDevelopmentStorage=true",
    "FUNCTIONS_WORKER_RUNTIME": "node",
    "ALPACA_API_KEY": "",
    "ALPACA_API_SECRET": "",
    "AZURE_OPENAI_ENDPOINT": "https://YOUR-RESOURCE.openai.azure.com",
    "AZURE_OPENAI_API_KEY": "",
    "AZURE_OPENAI_DEPLOYMENT": "",
    "AZURE_OPENAI_API_VERSION": "2024-10-21",
    "IDEAS_PROMPT_VERSION": "default-v1"
  },
  "Host": {
    "CORS": "http://localhost:8000"
  }
}
```

Start Azurite separately if using `UseDevelopmentStorage=true`, then run `func start` from the project root. In a separate terminal, use a static web server; for example, with Python 3 installed, run `python -m http.server 8000 --directory web` and open `http://localhost:8000`. The default frontend API address is `http://localhost:7071/api`. With no published data, the site deliberately displays an empty state. The Yesterday view requires a working Alpaca calendar connection.

On localhost, if the API cannot be reached, the frontend opens labeled sample mode. Use `?demo=0` to require live data and see connection errors. To explore without credentials, start only the static web server and select **View sample data**, or open `http://localhost:8000/?demo=1`. All three pages then show clearly labeled fictional data without contacting the API. Select **View live data** to return to the normal live-data behavior; sample data is never saved as real results.

The timer only acts in the windows above. To avoid unexpected paid AI calls, leave its credentials unset until deliberately enabling it. An HTTP error or a failed timer invocation is logged by the Functions host.

## Azure setup

Use the [GitHub Actions deployment guide](docs/deployment.md) for automated builds, Azure provisioning and releases. The scheduler defaults to disabled. No database is deployed.

### Manual setup

Check prices, quotas, eligibility, and licenses before creating anything. Azure budgets and alerts are **not hard spending limits**.

1. Create a Function App running the Node.js 24 v4 programming model, and a storage account for its host and private `daytrayd` blob container. The configured `AzureWebJobsStorage` must support the Functions timer trigger and Blob Storage connection-string access. Use a current supported hosting plan; check its current charges and free grants.
2. Obtain authorized Alpaca paper-account API credentials with access to IEX bars, the calendar, and news. Verify the rights to display derived data and link to news publicly. Enable an Azure OpenAI deployment that supports Chat Completions, JSON-object response format, and `max_tokens`; confirm access, cost, quotas, and usage terms.
3. Configure the settings in the local example as Function App application settings; use the actual storage connection string rather than `UseDevelopmentStorage=true`. Store credentials as secure settings or Key Vault references; never put them in the static site. Configure `IDEAS_PROMPT` optionally to add ranking guidance, and update `IDEAS_PROMPT_VERSION` whenever the guidance changes. Do not put secrets in the prompt.
4. Deploy this project root to the Function App using Azure Functions Core Tools or your deployment workflow. The app registers the timer and `/api/today`, `/api/yesterday`, and `/api/history` routes automatically. Confirm the timer is enabled and examine invocation logs.
5. Deploy the `web` directory to Azure Static Web Apps. Before deployment, set `window.DAYTRAYD_API_BASE` in `web/config.js` to the separate Function App's HTTPS URL ending in `/api`. Configure the Function App's CORS allowed origins to include the exact Static Web Apps origin. CORS is not authentication or rate limiting.
6. Configure monitoring for function errors, a missing morning publication, and missing results. Check that the Blob container is private. The anonymous read endpoints can incur request and storage charges: apply appropriate rate limiting and cost alerts before public launch. Confirm the site's empty states and endpoint responses, then enable the scheduler deliberately.

Do not expose market-data or AI secrets to browsers. The app uses IEX and does not automatically upgrade a provider subscription. All external API access is contingent on the account's entitlements; a provider error stops publication.

## Tuning and testing

The candidate list and output validation live in `api/src/core.js`; data adapters and the baseline system prompt live in `api/src/providers.js`. The optional `IDEAS_PROMPT` supplies additional guidance without removing baseline constraints. Historical snapshots contain the selected model/deployment and prompt version; input snapshots also include the guidance.

Tests use the Node test runner and simulated provider responses; they do not call paid services. They cover daylight-saving transitions, the deadline, holidays, early closes, missing and flat outcomes, provider request/response shapes, and output validation. Live provider integration, entitlements, deployment, and public-data redistribution must still be verified with your own accounts.

## Local Marketstack preview (Node 24)

Put `MARKETSTACK_API_KEY=your_key` in the ignored root `.env` file. Run `npm run marketstack` and open http://127.0.0.1:8001/#history. No Azure, Alpaca or AI credentials are needed.

The first run caches prices in `.research/ai18.json` and requests 42 calendar days through yesterday Eastern for the 18 AI watchlist symbols. The [Marketstack API](https://marketstack.com/documentation) counts each symbol separately. Budget 18 of the [free plan's 100 monthly requests](https://marketstack.com/pricing/) per import. Restarts and page loads reuse the ignored local snapshot. Stop the server and run `npm run marketstack -- --refresh` to replace it explicitly. A failed import preserves the previous snapshot.

Use this only for private noncommercial development. These are fixed watchlist results, not historical AI selections. The production scheduler, news and calendar still use Alpaca. Keep the snapshot and .env out of deployment packages.

### Private daily model history

The morning scheduler stores a separate experimental model and its forecasts in the private input snapshot. It uses the latest earlier review, starting at equal weights. The public AI summaries and price history do not use these weights.

After results are complete, the scheduler creates one private `research/peer-momentum-v1/YYYY-MM-DD.json` blob per published session. Read `change` and `why` for the English history. Each record links to its morning snapshot and previous review and includes the current and next models. The next morning uses the revised version automatically. If prices are still incomplete at the 8 PM Eastern retry, the review explains the exclusion. A missed final run can leave a gap.

The two estimates of today's open-to-close percentage change are the stock's previous session change and the mean of its watchlist peers' changes in the same group, excluding itself. Average absolute errors are measured in percentage points across stocks and then sessions. Every 20 complete sessions, move five percentage points toward the factor with lower error if the gap is at least 0.10 percentage points, keeping each weight between 20% and 80%. These are experimental defaults. A smaller individual error does not guarantee an improved blend. Use a new storage prefix for incompatible changes to the model or evaluation rule.
