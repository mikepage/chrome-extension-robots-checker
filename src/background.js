import { parseRobots, isAllowed, robotsFetchOutcome } from './lib/robots.js';
import { metaDirectivesFor, headerDirectivesFor, effective, parseLinkCanonical, sameUrl, splitCombinedXRobots } from './lib/directives.js';
import { getBot, DEFAULT_BOT } from './lib/bots.js';
import { BADGE_MODE } from './lib/badge-mode.js';

const ROBOTS_TTL_MS = 5 * 60 * 1000;
const COLORS = { ok: '#1e8e3e', warning: '#e37400', blocked: '#d93025' };
const BADGE = { ok: '✓', warning: '!', blocked: '✕' };

// ---- Response headers of each tab's top-level document --------------------
// Kept in memory and mirrored to storage.session, since the service worker can be stopped.

const navs = new Map();

async function getNav(tabId) {
  if (navs.has(tabId)) return navs.get(tabId);
  const key = `nav:${tabId}`;
  const nav = (await chrome.storage.session.get(key))[key] ?? null;
  if (nav) navs.set(tabId, nav);
  return nav;
}

function saveNav(tabId, nav) {
  navs.set(tabId, nav);
  chrome.storage.session.set({ [`nav:${tabId}`]: nav });
}

const MAIN = { urls: ['http://*/*', 'https://*/*'], types: ['main_frame'] };

// ---- Badge on every page (opt-in) -----------------------------------------
// By default the extension only gets access to a tab when the user clicks its icon (activeTab).
// "Badge on every page" asks for these optional permissions; with them granted we watch every
// page's real response and run the content script everywhere.

const CONTENT_SCRIPT_ID = 'robots-checker-page';
let watching = false;

function watchResponses() {
  if (watching || !chrome.webRequest || !chrome.webNavigation) return;
  watching = true;

  chrome.webRequest.onBeforeRequest.addListener((d) => {
    if (d.tabId < 0) return;
    const prev = navs.get(d.tabId);
    // Redirect hops reuse the requestId; a new id is a new navigation.
    if (prev?.requestId === d.requestId) return;
    saveNav(d.tabId, { requestId: d.requestId, url: d.url, statusCode: null, xRobots: [], linkCanonical: [], redirects: [], source: 'response' });
  }, MAIN);

  chrome.webRequest.onBeforeRedirect.addListener(async (d) => {
    if (d.tabId < 0) return;
    const nav = await getNav(d.tabId);
    if (!nav || nav.requestId !== d.requestId) return;
    nav.redirects.push({ from: d.url, to: d.redirectUrl, statusCode: d.statusCode });
    saveNav(d.tabId, nav);
  }, MAIN);

  chrome.webRequest.onHeadersReceived.addListener(async (d) => {
    if (d.tabId < 0) return;
    const nav = (await getNav(d.tabId)) ?? { requestId: d.requestId, redirects: [], source: 'response' };
    if (nav.requestId !== d.requestId) return;
    const headers = d.responseHeaders ?? [];
    const values = (name) => headers.filter((h) => h.name.toLowerCase() === name).map((h) => h.value ?? '');
    Object.assign(nav, {
      url: d.url,
      statusCode: d.statusCode,
      xRobots: values('x-robots-tag'),
      linkCanonical: values('link').flatMap((v) => parseLinkCanonical(v, d.url)),
    });
    saveNav(d.tabId, nav);
  }, MAIN, ['responseHeaders']);

  // Single-page apps change the URL without a new document: ask the page to report again.
  chrome.webNavigation.onHistoryStateUpdated.addListener((d) => {
    if (d.frameId !== 0) return;
    setTimeout(() => chrome.tabs.sendMessage(d.tabId, { type: 'rescan' }).catch(() => {}), 500);
  });
}

async function badgeModeOn() {
  return chrome.permissions.contains(BADGE_MODE);
}

async function syncBadgeMode() {
  const on = await badgeModeOn();
  const registered = await chrome.scripting.getRegisteredContentScripts({ ids: [CONTENT_SCRIPT_ID] });
  if (on) {
    watchResponses();
    if (!registered.length) {
      await chrome.scripting.registerContentScripts([{
        id: CONTENT_SCRIPT_ID,
        matches: BADGE_MODE.origins,
        js: ['src/content.js'],
        runAt: 'document_idle',
        persistAcrossSessions: true,
      }]);
    }
  } else if (registered.length) {
    await chrome.scripting.unregisterContentScripts({ ids: [CONTENT_SCRIPT_ID] });
  }
}

chrome.permissions.onAdded.addListener(() => syncBadgeMode());
chrome.permissions.onRemoved.addListener(() => syncBadgeMode());
chrome.runtime.onInstalled.addListener(() => syncBadgeMode());
chrome.runtime.onStartup.addListener(() => syncBadgeMode());
// Listeners must be added on every service worker start, not only after install.
if (chrome.webRequest && chrome.webNavigation) watchResponses();

chrome.tabs.onRemoved.addListener((tabId) => {
  navs.delete(tabId);
  chrome.storage.session.remove(`nav:${tabId}`);
});

// Without badge mode there are no captured headers: fetch the page once more to read them.
async function fetchHeaders(url) {
  const controller = new AbortController();
  try {
    const res = await fetch(url, { credentials: 'include', cache: 'no-store', redirect: 'follow', signal: controller.signal });
    controller.abort(); // headers are all we need
    return {
      url: res.url,
      statusCode: res.status,
      // fetch() joins repeated headers with ", "; split them back per user-agent.
      xRobots: splitCombinedXRobots(res.headers.get('x-robots-tag')),
      linkCanonical: parseLinkCanonical(res.headers.get('link'), res.url),
      redirects: res.redirected ? [{ from: url, to: res.url, statusCode: null }] : [],
      source: 'request',
    };
  } catch (e) {
    return { url, statusCode: null, xRobots: [], linkCanonical: [], redirects: [], source: 'request', error: String(e?.message ?? e) };
  }
}

// ---- robots.txt ----------------------------------------------------------

async function getRobots(origin, refresh) {
  const key = `robots:${origin}`;
  if (!refresh) {
    const cached = (await chrome.storage.session.get(key))[key];
    if (cached && Date.now() - cached.fetchedAt < ROBOTS_TTL_MS) return cached;
  }
  const url = `${origin}/robots.txt`;
  let entry;
  try {
    const res = await fetch(url, { credentials: 'omit', cache: refresh ? 'no-cache' : 'default', redirect: 'follow' });
    entry = { url, finalUrl: res.url, httpStatus: res.status, text: res.ok ? await res.text() : '', fetchedAt: Date.now() };
  } catch (e) {
    entry = { url, finalUrl: url, httpStatus: 0, error: String(e?.message ?? e), text: '', fetchedAt: Date.now() };
  }
  await chrome.storage.session.set({ [key]: entry });
  return entry;
}

// ---- Analysis ------------------------------------------------------------

async function currentBotId() {
  return (await chrome.storage.sync.get('bot')).bot ?? DEFAULT_BOT;
}

async function analyze({ tabId, page, botId, refresh = false }) {
  const bot = getBot(botId ?? (await currentBotId()));
  const url = page.url;
  const origin = new URL(url).origin;

  // robots.txt
  const robots = await getRobots(origin, refresh);
  const outcome = robotsFetchOutcome(robots.httpStatus);
  let robotsResult;
  if (outcome === 'ok') {
    const parsed = parseRobots(robots.text);
    robotsResult = { ...isAllowed(parsed, bot.agents, url), sitemaps: parsed.sitemaps };
  } else {
    robotsResult = { allowed: outcome === 'missing', rule: null, agent: null, sitemaps: [] };
  }

  // Headers: only trust them if they belong to the document now shown.
  let nav = await getNav(tabId);
  if (!(nav && nav.statusCode !== null && sameUrl(nav.url, url)) || (refresh && nav.source === 'request')) {
    nav = { ...(await fetchHeaders(url)), requestId: 'fetch' };
    saveNav(tabId, nav);
  }
  const headersKnown = nav.statusCode !== null;
  const header = headerDirectivesFor(headersKnown ? nav.xRobots : [], bot.metaNames);
  const meta = metaDirectivesFor(page.metas, bot.metaNames);

  const metaEff = effective(meta.directives);
  const headerEff = effective(header.directives);
  const noindex = metaEff.noindex || headerEff.noindex;
  const nofollow = metaEff.nofollow || headerEff.nofollow;

  const canonicals = [...new Set([...page.canonical, ...(headersKnown ? nav.linkCanonical : [])])];
  const canonicalTarget = canonicals[0] ?? null;
  const canonicalSelf = canonicalTarget ? sameUrl(canonicalTarget, url) : null;

  // Verdict
  const reasons = [];
  let verdict = 'ok';
  const warn = (text) => {
    reasons.push({ level: 'warning', text });
    if (verdict === 'ok') verdict = 'warning';
  };
  if (outcome === 'unreachable') {
    verdict = 'blocked';
    reasons.push({ level: 'blocked', text: `robots.txt returned ${robots.httpStatus || 'a network error'}; crawlers treat the whole site as disallowed` });
  } else if (!robotsResult.allowed) {
    verdict = 'blocked';
    reasons.push({ level: 'blocked', text: `Blocked by robots.txt: Disallow: ${robotsResult.rule.path} (line ${robotsResult.rule.line})` });
  }
  if (noindex) warn(`noindex via ${[metaEff.noindex && 'meta tag', headerEff.noindex && 'X-Robots-Tag'].filter(Boolean).join(' and ')}`);
  if (nofollow) warn('Page-level nofollow: links on this page are not followed');
  if (headersKnown && (nav.statusCode < 200 || nav.statusCode >= 300)) warn(`HTTP status ${nav.statusCode}`);
  if (canonicalSelf === false) warn('Canonical points to another URL');
  if (canonicals.length > 1) warn(`${canonicals.length} different canonicals`);
  if (verdict === 'blocked' && noindex) {
    reasons.push({ level: 'info', text: 'Crawlers cannot see the noindex because robots.txt blocks the page; it can still be indexed from links' });
  }

  return {
    url,
    bot: { id: bot.id, label: bot.label },
    verdict,
    reasons,
    robotsTxt: { url: robots.url, finalUrl: robots.finalUrl, httpStatus: robots.httpStatus, error: robots.error, outcome, ...robotsResult },
    meta: { sources: meta.sources, directives: meta.directives },
    header: {
      known: headersKnown,
      source: nav.source,
      error: nav.error,
      statusCode: headersKnown ? nav.statusCode : null,
      redirects: headersKnown ? nav.redirects : [],
      sources: header.sources,
      directives: header.directives,
      allValues: headersKnown ? nav.xRobots : [],
    },
    canonical: { html: page.canonical, header: headersKnown ? nav.linkCanonical : [], target: canonicalTarget, self: canonicalSelf },
    links: { total: page.linkCount, nofollow: page.nofollowCount, highlighted: page.highlighted },
  };
}

function setBadge(tabId, report) {
  chrome.action.setBadgeText({ tabId, text: BADGE[report.verdict] }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ tabId, color: COLORS[report.verdict] }).catch(() => {});
  const lines = report.reasons.length ? report.reasons.map((r) => r.text) : ['Crawlable and indexable'];
  chrome.action.setTitle({ tabId, title: `Robots Checker (${report.bot.label})\n${lines.join('\n')}` }).catch(() => {});
}

async function collectFromTab(tabId) {
  try {
    return await chrome.tabs.sendMessage(tabId, { type: 'collect' });
  } catch {
    // Tab was open before the extension was installed or reloaded: inject and retry.
    await chrome.scripting.executeScript({ target: { tabId }, files: ['src/content.js'] });
    return await chrome.tabs.sendMessage(tabId, { type: 'collect' });
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'page' && sender.tab?.id != null) {
    const tabId = sender.tab.id;
    analyze({ tabId, page: msg.data })
      .then((r) => setBadge(tabId, r))
      .catch((e) => console.warn('analyze failed', e));
    return false;
  }
  if (msg?.type === 'analyze') {
    (async () => {
      const page = await collectFromTab(msg.tabId);
      const report = await analyze({ tabId: msg.tabId, page, botId: msg.botId, refresh: msg.refresh });
      setBadge(msg.tabId, report);
      return report;
    })()
      .then((report) => sendResponse({ report }))
      .catch((e) => sendResponse({ error: String(e?.message ?? e) }));
    return true;
  }
  if (msg?.type === 'robotsText') {
    getRobots(msg.origin, false).then((r) => sendResponse(r));
    return true;
  }
  return false;
});
