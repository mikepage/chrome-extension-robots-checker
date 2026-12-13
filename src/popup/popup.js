import { BOTS, DEFAULT_BOT } from '../lib/bots.js';
import { BADGE_MODE } from '../lib/badge-mode.js';

const $ = (sel) => document.querySelector(sel);
const out = $('#out');
const botSelect = $('#bot');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const VERDICT_TEXT = { ok: 'Crawlable and indexable', warning: 'Crawlable, with warnings', blocked: 'Blocked for this crawler' };

let tab;

async function init() {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const { bot = DEFAULT_BOT } = await chrome.storage.sync.get('bot');
  botSelect.innerHTML = BOTS.map((b) => `<option value="${b.id}"${b.id === bot ? ' selected' : ''}>${esc(b.label)}</option>`).join('');
  botSelect.addEventListener('change', async () => {
    await chrome.storage.sync.set({ bot: botSelect.value });
    run(false);
  });
  $('#refresh').addEventListener('click', () => run(true));

  const toggle = $('#badge-mode');
  toggle.checked = await chrome.permissions.contains(BADGE_MODE);
  toggle.addEventListener('change', async () => {
    // Chrome may close the popup while it asks; the service worker picks up the change either way.
    toggle.checked = toggle.checked
      ? await chrome.permissions.request(BADGE_MODE)
      : !(await chrome.permissions.remove(BADGE_MODE));
  });

  if (!tab?.url || !/^https?:/.test(tab.url)) {
    out.innerHTML = '<p class="muted">Only http and https pages can be checked.</p>';
    return;
  }
  run(false);
}

async function run(refresh) {
  out.innerHTML = '<p class="muted">Checking…</p>';
  const res = await chrome.runtime.sendMessage({ type: 'analyze', tabId: tab.id, botId: botSelect.value, refresh });
  if (res?.error) {
    out.innerHTML = `<p class="muted">Could not check this page: ${esc(res.error)}</p>`;
    return;
  }
  const r = res.report;
  const robots = await chrome.runtime.sendMessage({ type: 'robotsText', origin: new URL(r.url).origin });
  render(r, robots);
}

function render(r, robots) {
  out.innerHTML = [
    `<div class="verdict ${r.verdict}">${VERDICT_TEXT[r.verdict]}</div>`,
    r.reasons.length ? `<ul class="reasons">${r.reasons.map((x) => `<li class="${x.level}">${esc(x.text)}</li>`).join('')}</ul>` : '',
    robotsSection(r, robots),
    metaSection(r),
    headerSection(r),
    canonicalSection(r),
    linksSection(r),
  ].join('');

  $('#highlight')?.addEventListener('click', async (e) => {
    const on = e.target.dataset.on !== 'true';
    const page = await chrome.tabs.sendMessage(tab.id, { type: 'highlight', on });
    e.target.dataset.on = String(page.highlighted);
    e.target.textContent = page.highlighted ? 'Hide highlight' : 'Highlight on page';
  });
  out.querySelector('pre.robots .hit')?.scrollIntoView({ block: 'center' });
}

function pill(level, text) {
  return `<span class="pill ${level}">${esc(text)}</span>`;
}

function robotsSection(r, robots) {
  const t = r.robotsTxt;
  let status;
  if (t.outcome === 'unreachable') status = pill('blocked', t.httpStatus ? `HTTP ${t.httpStatus}` : 'Unreachable');
  else if (t.outcome === 'missing') status = pill('neutral', `None (HTTP ${t.httpStatus})`);
  else status = t.allowed ? pill('ok', 'Allowed') : pill('blocked', 'Disallowed');

  let detail;
  if (t.outcome === 'ok') {
    const rule = t.rule ? `<code>${esc(t.rule.type === 'allow' ? 'Allow' : 'Disallow')}: ${esc(t.rule.path)}</code> (line ${t.rule.line})` : 'No rule matches';
    detail = `<dl><dt>Group</dt><dd>${t.agent ? `<code>User-agent: ${esc(t.agent)}</code>` : 'No group applies'}</dd><dt>Rule</dt><dd>${rule}</dd></dl>`;
  } else if (t.outcome === 'missing') {
    detail = '<p class="muted">No robots.txt: everything is allowed.</p>';
  } else {
    detail = `<p class="muted">${esc(t.error ?? '')} Crawlers stop crawling the site until robots.txt answers again.</p>`;
  }

  const sitemaps = t.sitemaps?.length
    ? `<details><summary>${t.sitemaps.length} sitemap${t.sitemaps.length > 1 ? 's' : ''}</summary>${t.sitemaps.map((s) => `<div class="url"><a href="${esc(s)}" target="_blank">${esc(s)}</a></div>`).join('')}</details>`
    : '';

  let file = '';
  if (robots?.text) {
    const groupLines = new Set(t.groupLines ?? []);
    file = `<details${t.rule ? ' open' : ''}><summary>robots.txt</summary><pre class="robots">${robots.text
      .split(/\r\n|\r|\n/)
      .map((line, i) => `<span class="${t.rule?.line === i + 1 ? 'hit' : groupLines.has(i + 1) ? 'group' : ''}"><i>${i + 1}</i>${esc(line)}</span>`)
      .join('')}</pre></details>`;
  }

  return `<section><h2><a href="${esc(t.url)}" target="_blank">robots.txt</a>${status}</h2>${detail}${sitemaps}${file}</section>`;
}

function directivesPill(directives) {
  const set = new Set(directives);
  const noindex = set.has('noindex') || set.has('none');
  const nofollow = set.has('nofollow') || set.has('none');
  if (noindex && nofollow) return pill('warning', 'noindex, nofollow');
  if (noindex) return pill('warning', 'noindex');
  if (nofollow) return pill('warning', 'nofollow');
  return pill('ok', directives.length ? 'Index' : 'None');
}

function metaSection(r) {
  const body = r.meta.sources.length
    ? `<dl>${r.meta.sources.map((s) => `<dt>${esc(s.name)}</dt><dd><code>${esc(s.content)}</code></dd>`).join('')}</dl>`
    : '<p class="muted">No robots meta tags for this crawler.</p>';
  return `<section><h2>Meta robots${directivesPill(r.meta.directives)}</h2>${body}</section>`;
}

function headerSection(r) {
  const h = r.header;
  if (!h.known) {
    return `<section><h2>X-Robots-Tag${pill('neutral', 'Unknown')}</h2><p class="muted">Could not read the response headers${h.error ? `: ${esc(h.error)}` : ''}.</p></section>`;
  }
  const source = h.source === 'request'
    ? '<p class="muted note">Read from a new request to this URL. Turn on <b>Badge on every page</b> below to see the headers and redirects of the page as it loaded.</p>'
    : '';
  const values = h.allValues.length
    ? `<dl>${h.allValues.map((v) => `<dt>value</dt><dd><code>${esc(v)}</code></dd>`).join('')}</dl>`
    : '<p class="muted">No X-Robots-Tag header.</p>';
  const redirects = h.redirects.length
    ? `<details><summary>${h.redirects.length} redirect${h.redirects.length > 1 ? 's' : ''}</summary>${h.redirects.map((x) => `<div class="url">${x.statusCode ?? ''} ${esc(x.from)} → ${esc(x.to)}</div>`).join('')}</details>`
    : '';
  const status = h.statusCode >= 200 && h.statusCode < 300 ? '' : ` ${pill('warning', `HTTP ${h.statusCode}`)}`;
  return `<section><h2>X-Robots-Tag<span>${directivesPill(h.directives)}${status}</span></h2>${values}${redirects}${source}</section>`;
}

function canonicalSection(r) {
  const c = r.canonical;
  const status = c.target === null ? pill('neutral', 'None') : c.self ? pill('ok', 'Self') : pill('warning', 'Other URL');
  const rows = [
    ...c.html.map((u) => `<dt>HTML</dt><dd class="url"><a href="${esc(u)}" target="_blank">${esc(u)}</a></dd>`),
    ...c.header.map((u) => `<dt>Link header</dt><dd class="url"><a href="${esc(u)}" target="_blank">${esc(u)}</a></dd>`),
  ];
  const body = rows.length ? `<dl>${rows.join('')}</dl>` : '<p class="muted">No canonical tag or Link header.</p>';
  return `<section><h2>Canonical${status}</h2>${body}</section>`;
}

function linksSection(r) {
  const l = r.links;
  const status = l.nofollow ? pill('warning', `${l.nofollow} nofollow`) : pill('ok', 'All followed');
  return `<section><h2>Links${status}</h2><div class="row"><span class="muted">${l.nofollow} of ${l.total} links have rel nofollow, ugc or sponsored.</span>${
    l.nofollow ? `<button id="highlight" data-on="${l.highlighted}">${l.highlighted ? 'Hide highlight' : 'Highlight on page'}</button>` : ''
  }</div></section>`;
}

init();
