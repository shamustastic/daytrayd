import { getSampleData } from './sample-data.js';

const isSample = new URLSearchParams(location.search).get('demo') === '1';
const modeSwitch = document.querySelector('#mode-switch');
modeSwitch.textContent = isSample ? 'View live data' : 'View sample data';
document.querySelector('#sample-banner').hidden = !isSample;
if (isSample) document.querySelector('#footer-prices').textContent = 'Sample symbols and prices are fictional.';

const pages = {
  today: {
    title: 'A little perspective<br>before the <em>bell.</em>',
    description: 'Twenty market ideas, a closer look at the data, and an honest record of what happened next.',
    kicker: 'THE DAILY LIST', heading: 'Today’s ideas'
  },
  yesterday: {
    title: 'The day, in<br><em>hindsight.</em>',
    description: 'A look back at the previous session’s ideas and how their prices moved.',
    kicker: 'THE FOLLOW-THROUGH', heading: 'Yesterday’s results'
  },
  history: {
    title: 'Keeping an<br>honest <em>record.</em>',
    description: 'A session-by-session view of the outcomes, including the days that didn’t go to plan.',
    kicker: 'THE TRACK RECORD', heading: 'Past sessions'
  }
};

const $ = selector => document.querySelector(selector);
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

function summary(counts) {
  const wrapper = element('div', 'summary');
  for (const [label, key] of [['Winners', 'winner'], ['Losers', 'loser'], ['Flat', 'flat'], ['Unknown', 'unknown']]) {
    const item = element('div', 'summary-item');
    item.append(element('span', '', label), element('strong', '', String(counts[key])));
    wrapper.append(item);
  }
  return wrapper;
}

function renderIdeas(data, isYesterday) {
  const content = $('#content');
  $('#updated').textContent = `${isSample ? 'Sample session' : 'Session'}: ${formatDate(data.date)}\nGenerated: ${formatTime(data.generatedAt)}`;
  if (isYesterday) {
    const counts = data.results?.counts || { winner: 0, loser: 0, flat: 0, unknown: data.picks.length };
    content.append(summary(counts));
    const note = element('p', 'reason', data.results
      ? isSample
        ? 'Fictional open and close prices demonstrate how outcomes are counted.'
        : `IEX daily-bar open vs. close; evaluated ${formatTime(data.results.evaluatedAt)}. Not official consolidated prices.`
      : 'Results are not available yet. All ideas are currently counted as unknown.');
    content.append(note);
  } else {
    content.append(element('p', 'reason', data.dataLimitations));
  }
  data.picks.forEach((pick, index) => {
    const row = element('article', 'idea');
    const number = element('div', 'number', String(index + 1).padStart(2, '0'));
    const symbol = element('div', 'symbol', pick.symbol);
    symbol.append(element('small', '', isSample ? 'FICTIONAL SYMBOL' : 'US EQUITY'));
    const detail = element('div');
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
      market.append(element('span', `badge ${pick.result}`, pick.result));
      market.append(element('strong', '', `${price(pick.open)} → ${price(pick.close)}`));
      market.append(document.createTextNode(isSample ? 'Sample open → close' : 'IEX open → close'));
    } else {
      market.append(element('strong', '', price(pick.market?.previousClose)));
      market.append(document.createTextNode(`${isSample ? 'Sample' : 'Previous IEX'} close · ${pick.market?.previousSession || 'date unavailable'}`));
    }
    row.append(number, symbol, detail, market);
    content.append(row);
  });
}

function renderHistory(data) {
  const content = $('#content');
  content.append(element('p', 'reason', isSample
    ? 'Fictional session results. Flat and missing prices are counted separately.'
    : 'IEX daily-bar open vs. close. Flat and missing prices are counted separately. IEX prices are not official consolidated prices.'));
  const table = element('div', 'history-table');
  const header = element('div', 'history-row header');
  for (const text of ['Session', 'Ideas', 'Winners', 'Losers', 'Flat', 'Unknown']) header.append(element('span', '', text));
  table.append(header);
  for (const day of data) {
    const row = element('div', 'history-row');
    row.append(element('strong', '', formatDate(day.date)), element('span', '', String(day.total)));
    for (const key of ['winner', 'loser', 'flat', 'unknown']) row.append(element('span', '', String(day.counts[key])));
    table.append(row);
  }
  content.append(table);
}

async function navigate() {
  const modeUrl = new URL(location.href);
  if (isSample) modeUrl.searchParams.delete('demo');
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
      const response = await fetch(`${window.DAYTRAYD_API_BASE}/${page}`, { headers: { Accept: 'application/json' } });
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
