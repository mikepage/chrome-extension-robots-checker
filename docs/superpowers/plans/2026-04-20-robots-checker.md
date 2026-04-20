# Robots Checker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Chrome extension that analyzes robots.txt, meta robots, X-Robots-Tag, canonical tags, and AI bot exclusions for the current page — all on-demand when the popup opens.

**Architecture:** Pure popup-driven. No service worker. Popup opens → gathers data from 3 sources in parallel (DOM injection, robots.txt fetch, HEAD request) → renders 6 sections. Settings in localStorage.

**Tech Stack:** Chrome Extension MV3, vanilla JS (ES modules), no dependencies.

**Spec:** `docs/superpowers/specs/2026-04-20-robots-checker-design.md`

---

### Task 1: Manifest and cleanup

Remove all redirect-checker code. Set up the new manifest with minimal permissions.

**Files:**
- Modify: `manifest.json`
- Delete: `src/service-worker.js`

- [ ] **Step 1: Update manifest.json**

Replace the full contents of `manifest.json` with:

```json
{
  "name": "Robots Checker",
  "description": "Analyze robots.txt, meta robots, X-Robots-Tag, canonical tags, and AI bot exclusions",
  "version": "1.0",
  "manifest_version": 3,
  "author": "mikepagenl",
  "permissions": ["activeTab", "scripting"],
  "action": {
    "default_popup": "src/popup/popup.html",
    "default_icon": {
      "16": "/images/icon16.png",
      "32": "/images/icon32.png",
      "48": "/images/icon48.png",
      "128": "/images/icon128.png"
    }
  },
  "icons": {
    "16": "/images/icon16.png",
    "32": "/images/icon32.png",
    "48": "/images/icon48.png",
    "128": "/images/icon128.png"
  }
}
```

- [ ] **Step 2: Delete the old service worker**

```bash
rm src/service-worker.js
```

- [ ] **Step 3: Create lib directory**

```bash
mkdir -p src/lib
```

- [ ] **Step 4: Commit**

```bash
git add manifest.json src/lib/.gitkeep
git rm src/service-worker.js
git commit -m "chore: strip redirect-checker, set up robots-checker manifest"
```

---

### Task 2: Robots.txt parser

The core parser: fetch robots.txt, parse into structured groups, match rules against a URL path for a given user-agent. This is the most logic-heavy module.

**Files:**
- Create: `src/lib/robots-parser.js`

- [ ] **Step 1: Create robots-parser.js**

Create `src/lib/robots-parser.js` with this content:

```js
/**
 * Fetch and parse robots.txt, match rules per RFC 9309.
 */

/**
 * Fetch robots.txt for a given origin.
 * @param {string} origin - e.g. "https://example.com"
 * @returns {Promise<{text: string|null, status: number, error: string|null}>}
 */
export async function fetchRobotsTxt(origin) {
  try {
    const res = await fetch(`${origin}/robots.txt`);
    if (res.status === 404) return { text: null, status: 404, error: null };
    if (!res.ok) return { text: null, status: res.status, error: `HTTP ${res.status}` };
    const text = await res.text();
    return { text, status: res.status, error: null };
  } catch (e) {
    return { text: null, status: 0, error: e.message };
  }
}

/**
 * Parse robots.txt into groups.
 * Each group: { agents: string[], rules: { type: 'allow'|'disallow', path: string, line: number }[] }
 * @param {string} text - raw robots.txt content
 * @returns {{ agents: string[], rules: { type: string, path: string, line: number }[] }[]}
 */
export function parseRobotsTxt(text) {
  const lines = text.split('\n');
  const groups = [];
  let current = null;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const stripped = raw.replace(/#.*$/, '').trim();
    if (!stripped) continue;

    const match = stripped.match(/^([^:]+):\s*(.*)$/);
    if (!match) continue;

    const directive = match[1].trim().toLowerCase();
    const value = match[2].trim();

    if (directive === 'user-agent') {
      if (current && current.rules.length > 0) {
        groups.push(current);
        current = null;
      }
      if (!current) {
        current = { agents: [], rules: [] };
      }
      current.agents.push(value.toLowerCase());
    } else if ((directive === 'allow' || directive === 'disallow') && current) {
      current.rules.push({ type: directive, path: value, line: i + 1 });
    }
  }

  if (current) groups.push(current);
  return groups;
}

/**
 * Convert a robots.txt path pattern to a RegExp.
 * Supports * (wildcard) and $ (end anchor) per RFC 9309.
 * @param {string} pattern
 * @returns {RegExp}
 */
function patternToRegex(pattern) {
  let regex = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '*') {
      regex += '.*';
    } else if (ch === '$' && i === pattern.length - 1) {
      regex += '$';
    } else {
      regex += ch.replace(/[.+?^{}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp('^' + regex);
}

/**
 * Find the matching group for a user-agent string.
 * Exact match takes priority over *.
 * @param {{ agents: string[], rules: object[] }[]} groups
 * @param {string} userAgent - e.g. "googlebot"
 * @returns {{ agents: string[], rules: object[] } | null}
 */
export function findGroup(groups, userAgent) {
  const ua = userAgent.toLowerCase();
  let starGroup = null;

  for (const group of groups) {
    for (const agent of group.agents) {
      if (agent === ua) return group;
      if (agent === '*') starGroup = group;
    }
  }

  return starGroup;
}

/**
 * Check if a URL path is allowed for a given user-agent.
 * Returns { allowed: boolean, matchingRule: { type, path, line } | null }
 * @param {{ agents: string[], rules: { type: string, path: string, line: number }[] }} group
 * @param {string} urlPath - e.g. "/foo/bar"
 * @returns {{ allowed: boolean, matchingRule: { type: string, path: string, line: number } | null }}
 */
export function checkPath(group, urlPath) {
  if (!group) return { allowed: true, matchingRule: null };

  let bestMatch = null;
  let bestLength = -1;

  for (const rule of group.rules) {
    if (rule.path === '') {
      // Empty disallow means allow all
      if (rule.type === 'disallow') {
        if (bestLength < 0) {
          bestMatch = rule;
          bestLength = 0;
        }
      }
      continue;
    }

    const regex = patternToRegex(rule.path);
    if (regex.test(urlPath)) {
      // Longest pattern wins. For equal length, Allow takes precedence.
      const len = rule.path.replace(/[*$]/g, '').length;
      if (len > bestLength || (len === bestLength && rule.type === 'allow')) {
        bestMatch = rule;
        bestLength = len;
      }
    }
  }

  if (!bestMatch) return { allowed: true, matchingRule: null };
  return {
    allowed: bestMatch.type === 'allow',
    matchingRule: bestMatch,
  };
}

/**
 * Full check: parse robots.txt and check a URL against a user-agent.
 * @param {string} robotsTxt - raw robots.txt text
 * @param {string} userAgent - e.g. "Googlebot"
 * @param {string} urlPath - e.g. "/foo/bar"
 * @returns {{ allowed: boolean, matchingRule: object|null, group: object|null, groups: object[] }}
 */
export function checkUrl(robotsTxt, userAgent, urlPath) {
  const groups = parseRobotsTxt(robotsTxt);
  const group = findGroup(groups, userAgent);
  const result = checkPath(group, urlPath);
  return { ...result, group, groups };
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/robots-parser.js
git commit -m "feat: add robots.txt parser with RFC 9309 rule matching"
```

---

### Task 3: Page analyzer (content script)

Script injected via `chrome.scripting.executeScript()` to read meta robots tags and canonical from the DOM.

**Files:**
- Create: `src/lib/page-analyzer.js`

- [ ] **Step 1: Create page-analyzer.js**

Create `src/lib/page-analyzer.js`:

```js
/**
 * Injected into the active tab to read meta robots and canonical tags.
 * Returns a plain object (must be serializable across contexts).
 */
export function analyzePage() {
  const metaTags = [];

  // Collect all meta robots tags (generic + agent-specific)
  document.querySelectorAll('meta[name]').forEach((el) => {
    const name = el.getAttribute('name').toLowerCase();
    // "robots" or known bot-specific names
    if (
      name === 'robots' ||
      name === 'googlebot' ||
      name === 'googlebot-news' ||
      name === 'bingbot' ||
      name === 'slurp'
    ) {
      const content = el.getAttribute('content') || '';
      metaTags.push({
        name: el.getAttribute('name'),
        content,
        html: el.outerHTML,
      });
    }
  });

  // Collect canonical from HTML
  const canonicalEl = document.querySelector('link[rel="canonical"]');
  const htmlCanonical = canonicalEl ? canonicalEl.getAttribute('href') : null;

  return { metaTags, htmlCanonical };
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/page-analyzer.js
git commit -m "feat: add page analyzer content script for meta robots and canonical"
```

---

### Task 4: Header analyzer

Makes a HEAD request to the current URL, extracts X-Robots-Tag and canonical from HTTP headers.

**Files:**
- Create: `src/lib/header-analyzer.js`

- [ ] **Step 1: Create header-analyzer.js**

Create `src/lib/header-analyzer.js`:

```js
/**
 * HEAD request to extract X-Robots-Tag and Link canonical from HTTP headers.
 */

/**
 * @param {string} url - full page URL
 * @returns {Promise<{xRobotsTag: string[], canonicalUrl: string|null, allHeaders: [string, string][], error: string|null}>}
 */
export async function analyzeHeaders(url) {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    const allHeaders = [...res.headers.entries()];

    // X-Robots-Tag can appear multiple times
    const xRobotsTag = [];
    for (const [key, value] of allHeaders) {
      if (key.toLowerCase() === 'x-robots-tag') {
        xRobotsTag.push(value);
      }
    }

    // Canonical from Link header: Link: <url>; rel="canonical"
    let canonicalUrl = null;
    for (const [key, value] of allHeaders) {
      if (key.toLowerCase() === 'link') {
        const match = value.match(/<([^>]+)>\s*;\s*rel\s*=\s*"?canonical"?/i);
        if (match) {
          canonicalUrl = match[1];
        }
      }
    }

    return { xRobotsTag, canonicalUrl, allHeaders, error: null };
  } catch (e) {
    return { xRobotsTag: [], canonicalUrl: null, allHeaders: [], error: e.message };
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/header-analyzer.js
git commit -m "feat: add header analyzer for X-Robots-Tag and canonical"
```

---

### Task 5: AI bots checker

Defines the 14 AI bots and checks robots.txt for each.

**Files:**
- Create: `src/lib/ai-bots.js`

- [ ] **Step 1: Create ai-bots.js**

Create `src/lib/ai-bots.js`:

```js
/**
 * AI bot definitions and robots.txt checking.
 */
import { parseRobotsTxt, findGroup, checkPath } from './robots-parser.js';

export const AI_BOTS = [
  { company: 'OpenAI', name: 'GPTBot', type: 'Training' },
  { company: 'OpenAI', name: 'ChatGPT-User', type: 'Browsing' },
  { company: 'OpenAI', name: 'OAI-SearchBot', type: 'Search' },
  { company: 'Anthropic', name: 'anthropic-ai', type: 'Training' },
  { company: 'Anthropic', name: 'ClaudeBot', type: 'Browsing' },
  { company: 'Google', name: 'Google-Extended', type: 'Training' },
  { company: 'Google', name: 'GoogleOther', type: 'Training' },
  { company: 'Perplexity', name: 'PerplexityBot', type: 'Search' },
  { company: 'Meta', name: 'Meta-ExternalAgent', type: 'Training' },
  { company: 'Meta', name: 'meta-externalfetcher', type: 'Browsing' },
  { company: 'Meta', name: 'FacebookBot', type: 'Search' },
  { company: 'Apple', name: 'Applebot-Extended', type: 'Training' },
  { company: 'Apple', name: 'Applebot', type: 'Browsing' },
  { company: 'Apple', name: 'AppleNewsBot', type: 'Search' },
];

/**
 * Check all AI bots against a parsed robots.txt.
 * @param {string} robotsTxt - raw robots.txt text
 * @returns {{ company: string, name: string, type: string, blocked: boolean }[]}
 */
export function checkAiBots(robotsTxt) {
  const groups = parseRobotsTxt(robotsTxt);

  return AI_BOTS.map((bot) => {
    const group = findGroup(groups, bot.name);
    const result = checkPath(group, '/');
    return { ...bot, blocked: !result.allowed };
  });
}

/**
 * Group AI bot results by company.
 * @param {{ company: string, name: string, type: string, blocked: boolean }[]} results
 * @returns {{ company: string, bots: { name: string, type: string, blocked: boolean }[], blockedCount: number, totalCount: number }[]}
 */
export function groupByCompany(results) {
  const companies = [];
  const seen = new Set();

  for (const r of results) {
    if (!seen.has(r.company)) {
      seen.add(r.company);
      const bots = results.filter((b) => b.company === r.company);
      companies.push({
        company: r.company,
        bots: bots.map(({ name, type, blocked }) => ({ name, type, blocked })),
        blockedCount: bots.filter((b) => b.blocked).length,
        totalCount: bots.length,
      });
    }
  }

  return companies;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/ai-bots.js
git commit -m "feat: add AI bots checker for 14 bots across 6 companies"
```

---

### Task 6: Directives helper

Shared logic for classifying robots directives into RAG colors. Used by both meta robots and X-Robots-Tag sections.

**Files:**
- Create: `src/lib/directives.js`

- [ ] **Step 1: Create directives.js**

Create `src/lib/directives.js`:

```js
/**
 * Classify robots directives into RAG (Red/Amber/Green) categories.
 */

const RED = ['noindex', 'nofollow', 'none'];
const GREEN = ['index', 'follow', 'all'];
// Everything else is amber

/**
 * Classify a single directive.
 * @param {string} directive - e.g. "noindex", "max-snippet:-1"
 * @returns {'red'|'amber'|'green'}
 */
export function classifyDirective(directive) {
  const d = directive.toLowerCase().split(':')[0].trim();
  if (RED.includes(d)) return 'red';
  if (GREEN.includes(d)) return 'green';
  return 'amber';
}

/**
 * Parse a comma-separated directives string into classified entries.
 * @param {string} content - e.g. "noindex, nofollow, nosnippet"
 * @returns {{ directive: string, color: string }[]}
 */
export function parseDirectives(content) {
  return content
    .split(',')
    .map((d) => d.trim())
    .filter(Boolean)
    .map((directive) => ({
      directive,
      color: classifyDirective(directive),
    }));
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/directives.js
git commit -m "feat: add directive RAG classifier for meta robots and X-Robots-Tag"
```

---

### Task 7: Popup HTML structure

Replace the old redirect-checker popup with the new section-based layout.

**Files:**
- Modify: `src/popup/popup.html`

- [ ] **Step 1: Replace popup.html**

Replace the full contents of `src/popup/popup.html`:

```html
<!doctype html>
<html>
  <head>
    <link rel="stylesheet" href="popup.css" />
  </head>
  <body>
    <!-- Header -->
    <div class="header">
      <div class="url-display" id="urlDisplay" title=""></div>
      <button class="gear-btn" id="gearBtn" title="Settings">&#9881;</button>
    </div>

    <!-- Settings panel (hidden by default) -->
    <div id="settingsPanel" class="settings-panel hidden">
      <div class="settings-title">User-Agent</div>
      <label class="radio-label"><input type="radio" name="ua" value="Googlebot" checked /> Googlebot</label>
      <label class="radio-label"><input type="radio" name="ua" value="Googlebot-News" /> Googlebot News</label>
      <label class="radio-label"><input type="radio" name="ua" value="Bingbot" /> Bingbot</label>
      <label class="radio-label"><input type="radio" name="ua" value="Slurp" /> Yahoo (Slurp)</label>
    </div>

    <!-- Loading state -->
    <div id="loading" class="loading">Analyzing page...</div>

    <!-- Error state for non-HTTP pages -->
    <div id="pageError" class="page-error hidden"></div>

    <!-- Results container (hidden until data loaded) -->
    <div id="results" class="results hidden">

      <!-- Robots.txt -->
      <div class="section" id="robotsSection">
        <div class="section-header" data-toggle="robotsBody">
          <span class="section-title">Robots.txt</span>
          <span class="status-badge" id="robotsStatus"></span>
          <span class="toggle-arrow">&#9660;</span>
        </div>
        <div class="section-body" id="robotsBody">
          <div id="robotsRule" class="rule-display"></div>
          <a id="robotsLink" class="view-link" target="_blank" rel="noopener">View live robots.txt</a>
          <details class="expandable">
            <summary>Full robots.txt</summary>
            <pre class="code-block" id="robotsFullText"></pre>
          </details>
        </div>
      </div>

      <!-- Meta Robots -->
      <div class="section" id="metaSection">
        <div class="section-header" data-toggle="metaBody">
          <span class="section-title">Meta Robots</span>
          <span class="toggle-arrow">&#9660;</span>
        </div>
        <div class="section-body" id="metaBody">
          <div id="metaPills" class="pills"></div>
          <details class="expandable">
            <summary>HTML source</summary>
            <pre class="code-block" id="metaSource"></pre>
          </details>
        </div>
      </div>

      <!-- X-Robots-Tag -->
      <div class="section" id="xRobotsSection">
        <div class="section-header" data-toggle="xRobotsBody">
          <span class="section-title">X-Robots-Tag</span>
          <span class="toggle-arrow">&#9660;</span>
        </div>
        <div class="section-body" id="xRobotsBody">
          <div id="xRobotsPills" class="pills"></div>
          <details class="expandable">
            <summary>HTTP headers</summary>
            <pre class="code-block" id="xRobotsHeaders"></pre>
          </details>
        </div>
      </div>

      <!-- Canonical -->
      <div class="section" id="canonicalSection">
        <div class="section-header" data-toggle="canonicalBody">
          <span class="section-title">Canonical</span>
          <span class="status-badge" id="canonicalStatus"></span>
          <span class="toggle-arrow">&#9660;</span>
        </div>
        <div class="section-body" id="canonicalBody">
          <div id="canonicalDetails"></div>
        </div>
      </div>

      <!-- AI Bots -->
      <div class="section" id="aiSection">
        <div class="section-header" data-toggle="aiBody">
          <span class="section-title">AI Bots</span>
          <span class="toggle-arrow">&#9660;</span>
        </div>
        <div class="section-body" id="aiBody">
          <div id="aiGrid" class="ai-grid"></div>
        </div>
      </div>

    </div>

    <script type="module" src="popup.js"></script>
  </body>
</html>
```

- [ ] **Step 2: Commit**

```bash
git add src/popup/popup.html
git commit -m "feat: new popup HTML with all robots checker sections"
```

---

### Task 8: Popup CSS

Full stylesheet for the new popup.

**Files:**
- Modify: `src/popup/popup.css`

- [ ] **Step 1: Replace popup.css**

Replace the full contents of `src/popup/popup.css`:

```css
* {
  box-sizing: border-box;
}

body {
  width: 400px;
  padding: 0;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  font-size: 13px;
  margin: 0;
  color: #333;
}

/* Header */
.header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  background: #f8f9fa;
  border-bottom: 1px solid #e0e0e0;
}

.url-display {
  flex: 1;
  font-family: 'SF Mono', SFMono-Regular, Menlo, Monaco, monospace;
  font-size: 11px;
  color: #555;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gear-btn {
  background: none;
  border: none;
  font-size: 16px;
  cursor: pointer;
  color: #888;
  padding: 2px 4px;
  border-radius: 4px;
  line-height: 1;
}

.gear-btn:hover {
  background: #e0e0e0;
  color: #333;
}

/* Settings panel */
.settings-panel {
  padding: 10px 12px;
  background: #f0f4ff;
  border-bottom: 1px solid #d0d8e8;
}

.settings-title {
  font-weight: 600;
  font-size: 11px;
  text-transform: uppercase;
  color: #666;
  margin-bottom: 6px;
}

.radio-label {
  display: block;
  font-size: 12px;
  padding: 3px 0;
  cursor: pointer;
}

.radio-label input {
  margin-right: 6px;
}

/* Loading / Error */
.loading {
  text-align: center;
  color: #888;
  font-size: 12px;
  padding: 24px 12px;
}

.page-error {
  text-align: center;
  color: #721c24;
  background: #f8d7da;
  font-size: 12px;
  padding: 16px 12px;
}

/* Results */
.results {
  padding: 0;
}

/* Sections */
.section {
  border-bottom: 1px solid #e0e0e0;
}

.section:last-child {
  border-bottom: none;
}

.section-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  cursor: pointer;
  user-select: none;
}

.section-header:hover {
  background: #f8f9fa;
}

.section-title {
  font-weight: 600;
  font-size: 12px;
}

.toggle-arrow {
  margin-left: auto;
  font-size: 10px;
  color: #aaa;
  transition: transform 0.15s;
}

.section-header.collapsed .toggle-arrow {
  transform: rotate(-90deg);
}

.section-body {
  padding: 0 12px 10px;
}

.section-header.collapsed + .section-body {
  display: none;
}

/* Status badges */
.status-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 8px;
  border-radius: 3px;
}

.status-badge.allowed {
  background: #d4edda;
  color: #155724;
}

.status-badge.disallowed {
  background: #f8d7da;
  color: #721c24;
}

.status-badge.neutral {
  background: #e2e3e5;
  color: #383d41;
}

.status-badge.match {
  background: #d4edda;
  color: #155724;
}

.status-badge.mismatch {
  background: #fff3cd;
  color: #856404;
}

/* Rule display */
.rule-display {
  font-family: 'SF Mono', SFMono-Regular, Menlo, Monaco, monospace;
  font-size: 11px;
  background: #f5f5f5;
  padding: 6px 8px;
  border-radius: 4px;
  margin-bottom: 6px;
  user-select: all;
  word-break: break-all;
}

.rule-display.empty {
  color: #888;
  font-family: inherit;
  user-select: none;
}

/* Links */
.view-link {
  font-size: 11px;
  color: #4688f1;
  text-decoration: none;
  display: inline-block;
  margin-bottom: 6px;
}

.view-link:hover {
  text-decoration: underline;
}

/* Expandable details */
.expandable {
  margin-top: 4px;
}

.expandable summary {
  font-size: 11px;
  color: #888;
  cursor: pointer;
  user-select: none;
}

.expandable summary:hover {
  color: #555;
}

.code-block {
  font-family: 'SF Mono', SFMono-Regular, Menlo, Monaco, monospace;
  font-size: 10px;
  background: #f5f5f5;
  padding: 8px;
  border-radius: 4px;
  max-height: 300px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  margin: 4px 0 0;
  line-height: 1.5;
}

.code-block .highlight {
  background: #fff3cd;
  display: inline;
}

/* Pills (directives) */
.pills {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 6px;
}

.pill {
  font-size: 11px;
  font-weight: 500;
  padding: 2px 8px;
  border-radius: 10px;
}

.pill.red {
  background: #f8d7da;
  color: #721c24;
}

.pill.green {
  background: #d4edda;
  color: #155724;
}

.pill.amber {
  background: #fff3cd;
  color: #856404;
}

/* AI Bots grid */
.ai-grid {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ai-company {
  background: #f8f9fa;
  border-radius: 6px;
  padding: 8px;
}

.ai-company-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
}

.ai-company-name {
  font-weight: 600;
  font-size: 12px;
}

.ai-company-summary {
  font-size: 11px;
  color: #888;
}

.ai-bot-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 0;
  font-size: 11px;
}

.ai-bot-name {
  flex: 1;
  font-family: 'SF Mono', SFMono-Regular, Menlo, Monaco, monospace;
  font-size: 10px;
}

.ai-bot-type {
  font-size: 10px;
  color: #888;
}

.ai-bot-status {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 3px;
}

.ai-bot-status.blocked {
  background: #f8d7da;
  color: #721c24;
}

.ai-bot-status.allowed-bot {
  background: #d4edda;
  color: #155724;
}

/* Canonical details */
.canonical-row {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin-bottom: 4px;
}

.canonical-source {
  font-size: 10px;
  font-weight: 600;
  color: #888;
  text-transform: uppercase;
  flex-shrink: 0;
}

.canonical-url {
  font-family: 'SF Mono', SFMono-Regular, Menlo, Monaco, monospace;
  font-size: 11px;
  word-break: break-all;
  user-select: all;
}

/* Utilities */
.hidden {
  display: none !important;
}

.text-muted {
  color: #888;
  font-size: 12px;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/popup/popup.css
git commit -m "feat: new popup CSS for all robots checker sections"
```

---

### Task 9: Popup JS — main orchestrator

The main popup script that ties everything together: gathers data, renders all sections.

**Files:**
- Modify: `src/popup/popup.js`

- [ ] **Step 1: Replace popup.js**

Replace the full contents of `src/popup/popup.js`:

```js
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

  // Scroll highlighted line into view when details opened
  const details = robotsFullText.closest('details');
  details.addEventListener('toggle', () => {
    if (details.open) {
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
    canonicalStatus.textContent = 'None';
    canonicalStatus.className = 'status-badge neutral';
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

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// --- Boot ---

init();
```

- [ ] **Step 2: Commit**

```bash
git add src/popup/popup.js
git commit -m "feat: popup JS orchestrator — gathers data, renders all sections"
```

---

### Task 10: Integration test — load extension and verify

Manual smoke test to confirm everything works together.

- [ ] **Step 1: Verify file structure**

```bash
find src -type f | sort
```

Expected output:

```
src/lib/ai-bots.js
src/lib/directives.js
src/lib/header-analyzer.js
src/lib/page-analyzer.js
src/lib/robots-parser.js
src/popup/popup.css
src/popup/popup.html
src/popup/popup.js
```

- [ ] **Step 2: Verify manifest is valid JSON**

```bash
python3 -c "import json; json.load(open('manifest.json')); print('OK')"
```

Expected: `OK`

- [ ] **Step 3: Verify no leftover redirect-checker references**

```bash
grep -ri "redirect" src/ manifest.json || echo "Clean"
```

Expected: `Clean`

- [ ] **Step 4: Remove page-analyzer.js (inlined into popup.js)**

The page analyzer function is inlined in `popup.js` as an anonymous function passed to `chrome.scripting.executeScript()` (it cannot import modules). Delete the standalone file:

```bash
rm src/lib/page-analyzer.js
```

- [ ] **Step 5: Clean up lib .gitkeep if present**

```bash
rm -f src/lib/.gitkeep
```

- [ ] **Step 6: Final commit**

```bash
git add -A
git commit -m "chore: clean up unused files, verify structure"
```
