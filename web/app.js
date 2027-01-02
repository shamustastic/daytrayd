import { groups, watchlist } from './watchlist.js';
import { getSampleData } from './sample-data.js';

const localPreview = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const isSample = new URLSearchParams(location.search).get('demo') === '1';
const marketstack = localPreview && window.MARKETSTACK_PREVIEW && !isSample;
const modeSwitch = document.querySelector('#mode-switch');
modeSwitch.textContent = isSample ? (window.MARKETSTACK_PREVIEW ? 'View Marketstack' : 'View live data') : 'View sample data';
document.querySelector('#sample-banner').hidden = !isSample;
if (isSample) document.querySelector('#footer-prices').textContent = 'Sample prices and results are fictional.';

const pages = {
  today: {
    title: 'The companies behind <em>AI.</em>',
    description: 'Follow 18 companies from AI models to the chips, power and cooling that make them possible.',
    kicker: 'THREE GROUPS · SIX COMPANIES EACH', heading: 'AI watchlist'
  },
  yesterday: {
    title: 'The day, in <em>hindsight.</em>',
    description: 'Compare opening and closing prices from the previous market session.',
    kicker: 'PRICE CHANGES', heading: 'Yesterday’s prices'
  },
  history: {
    title: 'Market <em>history.</em>',
    description: 'Explore how prices moved from open to close across the watchlist.',
    kicker: 'DAILY PRICE CHANGES', heading: 'Past sessions'
  }
};

if (isSample) Object.assign(pages.today, {
  title: 'Premarket <em>price study.</em>',
  description: 'Compare fictional price levels across the AI watchlist. Each percentage measures the distance from the reference price.',
  heading: 'Sample price levels', kicker: '18 STOCKS · FICTIONAL DATA'
});

const $ = selector => document.querySelector(selector);
if (marketstack) {
  $('#sample-banner').hidden = false;
  $('#sample-banner strong').textContent = 'Marketstack preview';
  $('#sample-banner span').textContent = 'Saved daily prices for 18 AI-related stocks. These are watchlist results, not AI predictions.';
  $('#footer-prices').textContent = 'Marketstack end-of-day prices · Local development only';
  $('nav [data-page="today"]').textContent = 'Watchlist';
  $('nav [data-page="yesterday"]').textContent = 'Latest session';
  pages.today.kicker = 'MARKETSTACK · DAILY CLOSES';
  Object.assign(pages.yesterday, { title: 'Latest saved session', description: 'Open and close prices for the fixed watchlist.', heading: 'Session prices' });
  Object.assign(pages.history, { title: 'Watchlist history', description: 'Daily open-to-close results for the same 18 companies.', kicker: 'MARKETSTACK' });
}
const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const formatDate = date => new Intl.DateTimeFormat('en-US', {
  month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'
}).format(new Date(`${date}T12:00:00Z`));
const formatTime = date => new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York'
}).format(new Date(date)) + ' ET';
const price = value => typeof value === 'number' && Number.isFinite(value) ? `$${value.toFixed(2)}` : 'Unavailable';

function showStatus(message, error = false) {
  const status = $('#status');
  status.className = error ? 'status error' : 'status';
  status.textContent = message;
}

function outcome({ result }) {
  if (result === 'flat') return 'loser';
  return result === 'winner' || result === 'loser' ? result : null;
}

function summary(picks) {
  const wrapper = element('div', 'summary');
  for (const [label, key] of [['Up', 'winner'], ['Down or flat', 'loser']]) {
    const item = element('div', 'summary-item ' + key);
    item.append(element('span', '', label), element('strong', '', String(picks.filter(pick => outcome(pick) === key).length)));
    wrapper.append(item);
  }
  return wrapper;
}

function appendCard(list, className) {
  const item = element('li');
  const card = element('md-outlined-card', className);
  item.append(card);
  list.append(item);
  return card;
}

function sampleLevels({ lower, reference, upper }) {
  const levels = element('div', 'levels');
  for (const [label, value] of [['Lower level', lower], ['Reference', reference], ['Upper level', upper]]) {
    const cell = element('div');
    const percent = (value - reference) / reference * 100;
    cell.append(element('span', '', label), element('strong', '', price(value / 100)),
      element('small', '', percent ? (percent > 0 ? '+' : '') + percent.toFixed(2) + '%' : 'Baseline'));
    levels.append(cell);
  }
  return levels;
}

function renderIdeas(data, isYesterday) {
  const content = $('#content');
  $('#updated').textContent = `${isSample ? 'Sample session' : 'Session'}: ${formatDate(data.date)}\n${marketstack ? 'Imported' : 'Generated'}: ${formatTime(data.generatedAt)}`;
  if (isYesterday) {
    content.append(summary(data.picks));
    const note = element('p', 'reason', data.results
      ? isSample
        ? 'Fictional prices show the change from open to close.'
        : marketstack ? 'Marketstack daily prices.'
        : `IEX daily-bar open vs. close; evaluated ${formatTime(data.results.evaluatedAt)}. Not official consolidated prices.`
      : 'Results are not available yet.');
    content.append(note);
  } else {
    content.append(element('p', 'reason', data.dataLimitations));
  }
  const bySymbol = new Map(data.picks.map(pick => [pick.symbol, pick]));
  let index = 0;
  for (const group of groups) {
    const members = watchlist.filter(c => c.group === group.name && bySymbol.has(c.symbol));
    if (!members.length) continue;
    const list = element('ol', 'cards');
    const heading = element('h3', 'group-title', group.name);
    content.append(heading, list);
    for (const company of members) addCard(list, bySymbol.get(company.symbol), company);
  }

  function addCard(list, pick, company) {
    const row = appendCard(list, 'idea');
    const number = element('div', 'number', String(++index).padStart(2, '0'));
    const symbol = element('h3', 'symbol', pick.symbol);
    symbol.append(element('small', '', company.name));
    const detail = element('div', 'detail');
    detail.append(element('p', 'reason', company.role));
    if (isSample && !isYesterday) detail.append(sampleLevels(pick.levels));
    else if (!marketstack) detail.append(element('p', 'reason', pick.reason));
    if (pick.market?.headlines?.length) {
      const sources = element('div', 'sources');
      pick.market.headlines.forEach(item => {
        try {
          const url = new URL(item.url);
          if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
          const link = element('a', '', item.source || 'News source');
          link.href = url.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.title = item.headline || '';
          sources.append(link);
        } catch {
          // Ignore invalid provider links rather than making them clickable.
        }
      });
      detail.append(sources);
    }
    const market = element('div', 'market');
    if (isYesterday) {
      const result = outcome(pick);
      if (result) market.append(element('span', 'badge ' + result, pick.close > pick.open ? 'Up' : pick.close < pick.open ? 'Down' : 'Flat'));
      market.append(element('strong', '', `${price(pick.open)} → ${price(pick.close)}`));
      market.append(document.createTextNode(isSample ? 'Sample open → close' : marketstack ? 'Marketstack open → close' : 'IEX open → close'));
    } else {
      market.append(element('strong', '', price(pick.market?.previousClose)));
      market.append(document.createTextNode(`${isSample ? 'Sample' : marketstack ? 'Marketstack' : 'Previous IEX'} close · ${pick.market?.previousSession || 'date unavailable'}`));
    }
    const heading = element('div', 'card-heading');
    heading.append(number, symbol, market);
    row.append(heading, detail);
  }
}

function winRate(wins, losses) {
  return wins + losses ? Math.round(100 * wins / (wins + losses)) + '%' : '—';
}

function change({ open, close }) {
  if (!(open > 0 && close > 0)) return '—';
  return (close > open ? '+' : '') + ((close - open) / open * 100).toFixed(2) + '%';
}

function historyDetails(day) {
  const table = element('table', 'prices');
  table.setAttribute('aria-label', formatDate(day.date) + ' results');
  const header = table.createTHead().insertRow();
  for (const label of ['Symbol', 'Open', 'Close', 'Change']) header.append(element('th', '', label));
  const body = table.createTBody();
  for (const pick of day.picks) {
    const row = body.insertRow();
    row.append(element('th', '', pick.symbol.toUpperCase()));
    for (const value of [price(pick.open), price(pick.close), change(pick)]) {
      row.append(element('td', '', value));
    }
  }
  return table;
}

function renderHistory(data) {
  const content = $('#content');
  const stats = element('div', 'history-stats');
  const table = element('table', 'history');
  const header = table.createTHead().insertRow();
  for (const label of ['Date', '% up', 'Up', 'Down or flat']) header.append(element('th', '', label));
  const body = table.createTBody();
  const dateFormat = new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'
  });
  let wins = 0;
  let losses = 0;
  for (const day of data) {
    const winners = day.picks.filter(p => outcome(p) === 'winner');
    const losers = day.picks.filter(p => outcome(p) === 'loser');
    const missing = day.picks.length - winners.length - losers.length;
    wins += winners.length;
    losses += losers.length;

    const row = body.insertRow();
    row.className = 'session';
    const date = row.insertCell();
    const toggle = element('button', 'day-toggle', dateFormat.format(new Date(day.date)));
    date.append(toggle);
    if (missing) date.append(element('small', '', missing + ' unavailable'));
    const rate = row.insertCell();
    rate.textContent = winRate(winners.length, losers.length);
    if (winners.length + losers.length) {
      const bar = element('div', 'rate-bar');
      bar.style.setProperty('--wins', rate.textContent);
      rate.append(bar);
    }
    for (const [key, picks] of [['winner', winners], ['loser', losers]]) {
      const group = element('div', 'outcomes');
      group.append(element('strong', '', String(picks.length)));
      for (const pick of picks) {
        const tile = element('span', 'tile ' + key, pick.symbol.toUpperCase());
        tile.title = 'Open ' + price(pick.open) + ' · Close ' + price(pick.close) + ' · ' + change(pick);
        group.append(tile);
      }
      row.insertCell().append(group);
    }
    const details = body.insertRow();
    details.hidden = true;
    details.id = 'results-' + day.date;
    const cell = details.insertCell();
    cell.colSpan = 4;
    toggle.setAttribute('aria-controls', details.id);
    toggle.setAttribute('aria-expanded', 'false');
    toggle.onclick = () => {
      if (!cell.firstChild) cell.append(historyDetails(day));
      details.hidden = !details.hidden;
      toggle.setAttribute('aria-expanded', String(!details.hidden));
    };
  }
  for (const [label, value] of [
    ['% up overall', winRate(wins, losses)], ['Up', wins], ['Down or flat', losses], ['Trading days', data.length]
  ]) {
    const stat = element('div', '', label);
    stat.append(element('strong', '', String(value)));
    stats.append(stat);
  }
  content.append(stats, table, element('p', 'reason',
    'Select a date for prices and percentage changes. % up is the share of stocks that rose from open to close, excluding missing prices.' +
    (isSample || marketstack ? '' : ' IEX daily prices may differ from consolidated prices.')));
}

function renderWatchlist(data, page) {
  const content = $('#content');
  const filters = element('div', 'group-filters');
  const buttons = ['All 18', ...groups.map(group => group.name)].map((label, index) => {
    const button = element('button', '', label);
    button.onclick = () => {
      for (const item of buttons) item.setAttribute('aria-pressed', String(item === button));
      content.replaceChildren(filters);
      const selected = new Set(watchlist.filter(c => !index || c.group === label).map(c => c.symbol));
      const filterDay = day => ({ ...day, picks: day.picks.filter(pick => selected.has(pick.symbol)) });
      if (page === 'history') {
        const days = data.map(filterDay).filter(day => day.picks.length);
        if (days.length) renderHistory(days);
        else content.append(element('p', 'reason', 'No sessions for this group yet.'));
      } else {
        const day = filterDay(data);
        if (day.picks.length) renderIdeas(day, page === 'yesterday');
        else content.append(element('p', 'reason', 'No data for this group yet.'));
      }
    };
    return button;
  });
  filters.append(...buttons);
  buttons[0].click();
}

async function navigate() {
  const modeUrl = new URL(location.href);
  if (isSample && localPreview) modeUrl.searchParams.set('demo', '0');
  else if (isSample) modeUrl.searchParams.delete('demo');
  else modeUrl.searchParams.set('demo', '1');
  modeSwitch.href = modeUrl.href;
  const requested = location.hash.slice(1);
  const page = Object.hasOwn(pages, requested) ? requested : 'today';
  const config = pages[page];
  document.title = `${config.heading}${isSample ? ' (Sample)' : ''} — Daytrayd`;
  $('#page-title').innerHTML = config.title;
  $('#page-description').textContent = config.description;
  $('#section-kicker').textContent = config.kicker;
  $('#section-title').textContent = config.heading;
  $('#updated').textContent = '';
  $('#content').replaceChildren();
  for (const link of document.querySelectorAll('nav a')) {
    const active = link.dataset.page === page;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  showStatus('Loading the latest data…');
  try {
    let data;
    if (isSample) {
      data = getSampleData(page);
    } else {
      let response;
      try {
        response = await fetch(`${window.DAYTRAYD_API_BASE}/${page}`, { headers: { Accept: 'application/json' } });
      } catch (error) {
        if (marketstack || !localPreview || new URLSearchParams(location.search).has('demo')) throw error;
        location.replace(modeUrl.href);
        return;
      }
      if (!response.ok) throw new Error(`API returned ${response.status}`);
      data = await response.json();
    }
    if ((location.hash.slice(1) || 'today') !== page) return;
    if (!data || (Array.isArray(data) && data.length === 0)) {
      showStatus(page === 'today'
        ? 'No observations have been published for today. This can happen on market holidays or when data or AI services are unavailable.'
        : page === 'yesterday'
          ? 'No observations were published for the previous market session.'
          : 'No previous sessions have been published yet.');
      return;
    }
    showStatus('');
    renderWatchlist(data, page);
  } catch (error) {
    if ((location.hash.slice(1) || 'today') !== page) return;
    console.error('Unable to load Daytrayd data:', error);
    showStatus('The data service is unavailable. Please try again later.', true);
  }
}

window.addEventListener('hashchange', navigate);
navigate();
