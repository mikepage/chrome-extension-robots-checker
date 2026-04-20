import { fetchRobotsTxt, checkUrl } from '../lib/robots-parser.js';
import { analyzeHeaders } from '../lib/header-analyzer.js';
import { checkAiBots, groupByCompany } from '../lib/ai-bots.js';
import { parseDirectives } from '../lib/directives.js';

const urlDisplay = document.getElementById('urlDisplay');
const gearBtn = document.getElementById('gearBtn');
const settingsPanel = document.getElementById('settingsPanel');
const loadingEl = document.getElementById('loading');
const pageError = document.getElementById('pageError');
const resultsEl = document.getElementById('results');

// Section elements
const robotsStatus = document.getElementById('robotsStatus');
const robotsRule = document.getElementById('robotsRule');
const robotsLink = document.getElementById('robotsLink');
const robotsFullText = document.getElementById('robotsFullText');
const metaPills = document.getElementById('metaPills');
const metaSource = document.getElementById('metaSource');
const xRobotsPills = document.getElementById('xRobotsPills');
const xRobotsHeaders = document.getElementById('xRobotsHeaders');
const canonicalStatus = document.getElementById('canonicalStatus');
const canonicalDetails = document.getElementById('canonicalDetails');
const aiGrid = document.getElementById('aiGrid');

// State
let currentUrl = '';
let currentOrigin = '';
let robotsTxtData = null; // { text, status, error }
let pageData = null;      // { metaTags, htmlCanonical }
let headerData = null;    // { xRobotsTag, canonicalUrl, allHeaders, error }

// --- Settings ---

function getSelectedUA() {
  return localStorage.getItem('robots-checker-ua') || 'Googlebot';
}

function initSettings() {
  const saved = getSelectedUA();
  const radio = document.querySelector(`input[name="ua"][value="${saved}"]`);
  if (radio) radio.checked = true;

  document.querySelectorAll('input[name="ua"]').forEach((r) => {
    r.addEventListener('change', () => {
      localStorage.setItem('robots-checker-ua', r.value);
      renderRobotsSection();
      renderMetaSection();
    });
  });
}

// --- Section toggle ---

document.querySelectorAll('.section-header[data-toggle]').forEach((header) => {
  header.addEventListener('click', () => {
    header.classList.toggle('collapsed');
  });
});

// --- Gear toggle ---

gearBtn.addEventListener('click', () => {
  settingsPanel.classList.toggle('hidden');
});

// --- Main ---

async function init() {
  initSettings();

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url || !/^https?:\/\//.test(tab.url)) {
    loadingEl.classList.add('hidden');
    pageError.textContent = 'Cannot analyze this page';
    pageError.classList.remove('hidden');
    return;
  }

  currentUrl = tab.url;
  currentOrigin = new URL(tab.url).origin;
  urlDisplay.textContent = currentUrl;
  urlDisplay.title = currentUrl;

  // Gather all data in parallel
  const [robotsResult, headerResult, pageResult] = await Promise.all([
    fetchRobotsTxt(currentOrigin),
    analyzeHeaders(currentUrl),
    injectPageAnalyzer(tab.id),
  ]);

  robotsTxtData = robotsResult;
  headerData = headerResult;
  pageData = pageResult;

  loadingEl.classList.add('hidden');
  resultsEl.classList.remove('hidden');

  renderRobotsSection();
  renderMetaSection();
  renderXRobotsSection();
  renderCanonicalSection();
  renderAiSection();
}

async function injectPageAnalyzer(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const metaTags = [];
        document.querySelectorAll('meta[name]').forEach((el) => {
          const name = el.getAttribute('name').toLowerCase();
          if (['robots', 'googlebot', 'googlebot-news', 'bingbot', 'slurp'].includes(name)) {
            metaTags.push({
              name: el.getAttribute('name'),
              content: el.getAttribute('content') || '',
              html: el.outerHTML,
            });
          }
        });
        const canonicalEl = document.querySelector('link[rel="canonical"]');
        const htmlCanonical = canonicalEl ? canonicalEl.getAttribute('href') : null;
        return { metaTags, htmlCanonical };
      },
    });
    return results[0]?.result || { metaTags: [], htmlCanonical: null };
  } catch {
    return { metaTags: [], htmlCanonical: null, error: 'Could not read page content' };
  }
}

// --- Render: Robots.txt ---

function renderRobotsSection() {
  const ua = getSelectedUA();

  if (robotsTxtData.error) {
    robotsStatus.textContent = 'Error';
    robotsStatus.className = 'status-badge neutral';
    robotsRule.textContent = 'Could not fetch robots.txt';
    robotsRule.classList.add('empty');
    robotsLink.classList.add('hidden');
    return;
  }

  if (!robotsTxtData.text) {
    robotsStatus.textContent = 'No file';
    robotsStatus.className = 'status-badge neutral';
    robotsRule.textContent = 'No robots.txt found';
    robotsRule.classList.add('empty');
    robotsLink.href = `${currentOrigin}/robots.txt`;
    return;
  }

  const urlPath = new URL(currentUrl).pathname + new URL(currentUrl).search;
  const result = checkUrl(robotsTxtData.text, ua, urlPath);

  robotsStatus.textContent = result.allowed ? 'Allowed' : 'Disallowed';
  robotsStatus.className = `status-badge ${result.allowed ? 'allowed' : 'disallowed'}`;

  if (result.matchingRule) {
    robotsRule.textContent = `${result.matchingRule.type}: ${result.matchingRule.path}`;
    robotsRule.classList.remove('empty');
  } else {
    robotsRule.textContent = 'No specific rule (allowed by default)';
    robotsRule.classList.add('empty');
  }

  robotsLink.href = `${currentOrigin}/robots.txt`;
  robotsLink.classList.remove('hidden');

  // Full robots.txt with highlighting
  const lines = robotsTxtData.text.split('\n');
  robotsFullText.innerHTML = '';
  lines.forEach((line, i) => {
    const lineNum = i + 1;
    const span = document.createElement('span');
    span.textContent = line + '\n';
    if (result.matchingRule && lineNum === result.matchingRule.line) {
      span.className = 'highlight';
    }
    robotsFullText.appendChild(span);
  });

  // Scroll relevant user-agent block into view when details opened
  const details = robotsFullText.closest('details');
  details.addEventListener('toggle', () => {
    if (details.open) {
      // Find the user-agent line for the matched group and scroll to it
      if (result.group) {
        const uaLine = findGroupStartLine(robotsTxtData.text, result.group);
        if (uaLine) {
          const spans = robotsFullText.querySelectorAll('span');
          if (spans[uaLine - 1]) spans[uaLine - 1].scrollIntoView({ block: 'start' });
          return;
        }
      }
      const hl = robotsFullText.querySelector('.highlight');
      if (hl) hl.scrollIntoView({ block: 'center' });
    }
  }, { once: false });
}

// --- Render: Meta Robots ---

function renderMetaSection() {
  const ua = getSelectedUA().toLowerCase();
  metaPills.innerHTML = '';
  metaSource.textContent = '';

  if (!pageData || pageData.error) {
    metaPills.innerHTML = '<span class="text-muted">Could not read page content</span>';
    return;
  }

  // Filter tags relevant to selected UA: "robots" applies to all, plus agent-specific
  const relevant = pageData.metaTags.filter(
    (t) => t.name.toLowerCase() === 'robots' || t.name.toLowerCase() === ua
  );

  if (relevant.length === 0) {
    metaPills.innerHTML = '<span class="text-muted">No meta robots tags found</span>';
    return;
  }

  // Collect all directives
  const allDirectives = [];
  relevant.forEach((tag) => {
    allDirectives.push(...parseDirectives(tag.content));
  });

  allDirectives.forEach(({ directive, color }) => {
    const pill = document.createElement('span');
    pill.className = `pill ${color}`;
    pill.textContent = directive;
    metaPills.appendChild(pill);
  });

  // Show raw HTML
  metaSource.textContent = pageData.metaTags.map((t) => t.html).join('\n');
}

// --- Render: X-Robots-Tag ---

function renderXRobotsSection() {
  xRobotsPills.innerHTML = '';
  xRobotsHeaders.innerHTML = '';

  if (headerData.error) {
    xRobotsPills.innerHTML = '<span class="text-muted">Could not fetch headers</span>';
    return;
  }

  if (headerData.xRobotsTag.length === 0) {
    xRobotsPills.innerHTML = '<span class="text-muted">No X-Robots-Tag header found</span>';
  } else {
    headerData.xRobotsTag.forEach((value) => {
      parseDirectives(value).forEach(({ directive, color }) => {
        const pill = document.createElement('span');
        pill.className = `pill ${color}`;
        pill.textContent = directive;
        xRobotsPills.appendChild(pill);
      });
    });
  }

  // Full headers with X-Robots-Tag highlighted
  headerData.allHeaders.forEach(([key, value]) => {
    const line = `${key}: ${value}\n`;
    const span = document.createElement('span');
    span.textContent = line;
    if (key.toLowerCase() === 'x-robots-tag') {
      span.className = 'highlight';
    }
    xRobotsHeaders.appendChild(span);
  });
}

// --- Render: Canonical ---

function renderCanonicalSection() {
  canonicalDetails.innerHTML = '';

  const htmlCanonical = pageData?.htmlCanonical || null;
  const httpCanonical = headerData?.canonicalUrl || null;

  if (!htmlCanonical && !httpCanonical) {
    const hasError = pageData?.error || headerData?.error;
    if (hasError) {
      canonicalStatus.textContent = 'Error';
      canonicalStatus.className = 'status-badge neutral';
      const msgs = [];
      if (pageData?.error) msgs.push('Could not read page content');
      if (headerData?.error) msgs.push('Could not fetch headers');
      canonicalDetails.innerHTML = `<span class="text-muted">${msgs.join('. ')}</span>`;
      return;
    }
    canonicalStatus.textContent = 'None';
    canonicalStatus.className = 'status-badge match';
    canonicalDetails.innerHTML = '<span class="text-muted">No canonical tag found</span>';
    return;
  }

  // Normalize for comparison
  const normalize = (url) => {
    try {
      return new URL(url, currentUrl).href;
    } catch {
      return url;
    }
  };

  const canonicals = [];
  if (htmlCanonical) canonicals.push({ source: 'HTML', url: normalize(htmlCanonical) });
  if (httpCanonical) canonicals.push({ source: 'HTTP', url: normalize(httpCanonical) });

  const currentNorm = normalize(currentUrl);
  const hasMismatch = canonicals.some((c) => c.url !== currentNorm);
  const hasConflict = canonicals.length === 2 && canonicals[0].url !== canonicals[1].url;

  if (hasMismatch || hasConflict) {
    canonicalStatus.textContent = 'Mismatch';
    canonicalStatus.className = 'status-badge mismatch';
  } else {
    canonicalStatus.textContent = 'Match';
    canonicalStatus.className = 'status-badge match';
  }

  // Current URL row
  const currentRow = document.createElement('div');
  currentRow.className = 'canonical-row';
  currentRow.innerHTML = `<span class="canonical-source">Page</span><span class="canonical-url">${escapeHtml(currentUrl)}</span>`;
  canonicalDetails.appendChild(currentRow);

  canonicals.forEach(({ source, url }) => {
    const row = document.createElement('div');
    row.className = 'canonical-row';
    row.innerHTML = `<span class="canonical-source">${source}</span><span class="canonical-url">${escapeHtml(url)}</span>`;
    canonicalDetails.appendChild(row);
  });
}

// --- Render: AI Bots ---

function renderAiSection() {
  aiGrid.innerHTML = '';

  if (!robotsTxtData.text) {
    aiGrid.innerHTML = '<span class="text-muted">No robots.txt to check</span>';
    return;
  }

  const results = checkAiBots(robotsTxtData.text);
  const companies = groupByCompany(results);

  companies.forEach(({ company, bots, blockedCount, totalCount }) => {
    const card = document.createElement('div');
    card.className = 'ai-company';

    const header = document.createElement('div');
    header.className = 'ai-company-header';
    header.innerHTML = `
      <span class="ai-company-name">${escapeHtml(company)}</span>
      <span class="ai-company-summary">${blockedCount}/${totalCount} blocked</span>
    `;
    card.appendChild(header);

    bots.forEach((bot) => {
      const row = document.createElement('div');
      row.className = 'ai-bot-row';
      row.innerHTML = `
        <span class="ai-bot-name">${escapeHtml(bot.name)}</span>
        <span class="ai-bot-type">${escapeHtml(bot.type)}</span>
        <span class="ai-bot-status ${bot.blocked ? 'blocked' : 'allowed-bot'}">${bot.blocked ? 'Blocked' : 'Allowed'}</span>
      `;
      card.appendChild(row);
    });

    aiGrid.appendChild(card);
  });
}

// --- Utilities ---

function findGroupStartLine(robotsTxt, group) {
  const lines = robotsTxt.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const stripped = lines[i].replace(/#.*$/, '').trim().toLowerCase();
    const match = stripped.match(/^user-agent:\s*(.*)$/);
    if (match && group.agents.includes(match[1].trim())) {
      return i + 1;
    }
  }
  return null;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// --- Boot ---

init();
