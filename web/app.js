import { getSampleData } from './sample-data.js';

const localPreview = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const isSample = new URLSearchParams(location.search).get('demo') === '1';
const marketstack = localPreview && window.MARKETSTACK_PREVIEW && !isSample;
const modeSwitch = document.querySelector('#mode-switch');
modeSwitch.textContent = isSample ? (window.MARKETSTACK_PREVIEW ? 'View Marketstack' : 'View live data') : 'View sample data';
document.querySelector('#sample-banner').hidden = !isSample;
if (isSample) document.querySelector('#footer-prices').textContent = 'Sample symbols and prices are fictional.';

const pages = {
  today: {
    title: 'A little perspective before the <em>bell.</em>',
    description: 'Twenty market ideas, a closer look at the data, and an honest record of what happened next.',
    kicker: 'THE DAILY LIST', heading: 'Today’s ideas'
  },
  yesterday: {
    title: 'The day, in <em>hindsight.</em>',
    description: 'A look back at the previous session’s ideas and how their prices moved.',
    kicker: 'THE FOLLOW-THROUGH', heading: 'Yesterday’s results'
  },
  history: {
    title: 'Keeping an honest <em>record.</em>',
    description: 'A session-by-session view of the outcomes, including the days that didn’t go to plan.',
    kicker: 'THE TRACK RECORD', heading: 'Past sessions'
  }
};

const $ = selector => document.querySelector(selector);
if (marketstack) {
  $('#sample-banner').hidden = false;
  $('#sample-banner strong').textContent = 'Marketstack preview';
  $('#sample-banner span').textContent = 'Saved daily prices for 20 fixed symbols. These are watchlist results, not AI predictions.';
  $('#footer-prices').textContent = 'Marketstack end-of-day prices · Local development only';
  $('nav [data-page="today"]').textContent = 'Watchlist';
  $('nav [data-page="yesterday"]').textContent = 'Latest session';
  Object.assign(pages.today, { title: 'Marketstack watchlist', description: 'Last saved prices for the development watchlist.', kicker: 'MARKETSTACK', heading: 'Watchlist' });
  Object.assign(pages.yesterday, { title: 'Latest saved session', description: 'Open and close prices for the fixed watchlist.', heading: 'Session results' });
  Object.assign(pages.history, { title: 'Watchlist history', description: 'Daily open-to-close results for the same 20 symbols.', kicker: 'MARKETSTACK' });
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
  for (const [label, key] of [['Winners', 'winner'], ['Losers', 'loser']]) {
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

function renderIdeas(data, isYesterday) {
  const content = $('#content');
  $('#updated').textContent = `${isSample ? 'Sample session' : 'Session'}: ${formatDate(data.date)}\n${marketstack ? 'Imported' : 'Generated'}: ${formatTime(data.generatedAt)}`;
  if (isYesterday) {
    content.append(summary(data.picks));
    const note = element('p', 'reason', data.results
      ? isSample
        ? 'Fictional open and close prices demonstrate how outcomes are counted.'
        : marketstack ? 'Marketstack daily prices. Flat closes count as losses.'
        : `IEX daily-bar open vs. close; evaluated ${formatTime(data.results.evaluatedAt)}. Not official consolidated prices.`
      : 'Results are not available yet.');
    content.append(note);
  } else {
    content.append(element('p', 'reason', data.dataLimitations));
  }
  const list = element('ol', 'cards');
  content.append(list);
  data.picks.forEach((pick, index) => {
    const row = appendCard(list, 'idea');
    const number = element('div', 'number', String(index + 1).padStart(2, '0'));
    const symbol = element('h3', 'symbol', pick.symbol);
    symbol.append(element('small', '', isSample ? 'FICTIONAL SYMBOL' : 'US EQUITY'));
    const detail = element('div', 'detail');
    detail.append(element('p', 'reason', pick.reason));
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
      if (result) market.append(element('span', 'badge ' + result, result));
      market.append(element('strong', '', `${price(pick.open)} → ${price(pick.close)}`));
      market.append(document.createTextNode(isSample ? 'Sample open → close' : marketstack ? 'Marketstack open → close' : 'IEX open → close'));
    } else {
      market.append(element('strong', '', price(pick.market?.previousClose)));
      market.append(document.createTextNode(`${isSample ? 'Sample' : marketstack ? 'Marketstack' : 'Previous IEX'} close · ${pick.market?.previousSession || 'date unavailable'}`));
    }
    const heading = element('div', 'card-heading');
    heading.append(number, symbol, market);
    row.append(heading, detail);
  });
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
  for (const label of ['Date', 'Win rate', 'Winners', 'Losers']) header.append(element('th', '', label));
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
    ['Overall win rate', winRate(wins, losses)], ['Winners', wins], ['Losers', losses], ['Trading days', data.length]
  ]) {
    const stat = element('div', '', label);
    stat.append(element('strong', '', String(value)));
    stats.append(stat);
  }
  content.append(stats, table, element('p', 'reason',
    'Select a date for prices and percentage changes. Flat closes count as losses. Missing prices are excluded from win rates.' +
    (isSample || marketstack ? '' : ' IEX daily prices may differ from consolidated prices.')));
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
        ? 'No ideas have been published for today. This can happen on market holidays or when data or AI services are unavailable.'
        : page === 'yesterday'
          ? 'No ideas were published for the previous market session.'
          : 'No previous sessions have been published yet.');
      return;
    }
    showStatus('');
    if (page === 'history') renderHistory(data);
    else renderIdeas(data, page === 'yesterday');
  } catch (error) {
    if ((location.hash.slice(1) || 'today') !== page) return;
    console.error('Unable to load Daytrayd data:', error);
    showStatus('The data service is unavailable. Please try again later.', true);
  }
}

window.addEventListener('hashchange', navigate);
navigate();
