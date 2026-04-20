# Robots Checker — Chrome Extension Design Spec

## Overview

A Chrome extension that analyzes robots-related directives for the current page. All analysis runs on-demand when the user opens the popup — no background scripts, no badge, no persistent monitoring.

## Permissions

| Permission | Purpose |
|---|---|
| `activeTab` | Read current tab URL, temporary host permission to fetch robots.txt and HEAD request |
| `scripting` | Inject script into active tab to read meta robots and canonical tags from DOM |

No other permissions. No `webRequest`, `tabs`, `storage`, or host permissions.

## Data Gathering

All triggered when popup opens:

1. **Current tab URL** — `chrome.tabs.query({ active: true, currentWindow: true })`
2. **Meta robots + canonical** — `chrome.scripting.executeScript()` reads `<meta name="robots">` and `<link rel="canonical">` from the page DOM
3. **Robots.txt** — `fetch(<origin>/robots.txt)` using temporary host permission from `activeTab`
4. **X-Robots-Tag** — `fetch(currentUrl, { method: 'HEAD' })` and read `x-robots-tag` from response headers
5. **Settings** — `localStorage` in popup context (no permission needed)

### Limitation

The HEAD request for X-Robots-Tag is a separate request from the actual page load. For most pages this returns identical headers, but authenticated or dynamically-served pages could differ.

## Popup UI

Width: 400px. Sections stack vertically, each collapsible.

### 1. Header

- Current page URL displayed (read-only, monospace, truncated with tooltip for full URL)
- Gear icon top-right opens settings panel

### 2. Robots.txt Section

- **Status indicator**: green "Allowed" or red "Disallowed" badge for the current URL path under the selected user-agent
- **Matching rule**: the specific `Allow:` or `Disallow:` line that applies, displayed in a copyable code block
- **Link**: "View live robots.txt" opens `<origin>/robots.txt` in a new tab
- **Expandable**: full robots.txt content with the matching rule highlighted (yellow background). The relevant user-agent block is scrolled into view.
- If no robots.txt exists (404), show "No robots.txt found" with a neutral indicator.

### 3. Meta Robots Section

Reads all `<meta name="robots" content="...">` tags (and agent-specific variants like `<meta name="googlebot">`).

**RAG (Red/Amber/Green) logic:**

| Directive | Color | Meaning |
|---|---|---|
| `index` | Green | Allowed to index |
| `follow` | Green | Allowed to follow links |
| `noindex` | Red | Blocked from indexing |
| `nofollow` | Red | Blocked from following links |
| `none` | Red | Equivalent to noindex, nofollow |
| `noarchive`, `nosnippet`, `noodp`, `noimageindex`, `notranslate`, `max-snippet`, `max-image-preview`, `max-video-preview`, `unavailable_after` | Amber | Shown but does not affect indexation status |

- Each directive displayed as a colored pill/tag
- Below the pills, show the raw HTML `<meta>` tag(s) in a code block for reference
- If no meta robots tags found, show "No meta robots tags found" (neutral)

### 4. X-Robots-Tag Section

Reads `X-Robots-Tag` header(s) from the HEAD response.

- Same RAG logic as meta robots for directive coloring
- Each directive shown as a colored pill
- **Expandable**: full HTTP response headers with `X-Robots-Tag` lines highlighted
- If no X-Robots-Tag header found, show "No X-Robots-Tag header found" (neutral)

### 5. Canonical Section

Reads canonical from two sources:
- HTML: `<link rel="canonical" href="...">` from DOM
- HTTP: `Link` header with `rel="canonical"` from HEAD response

**Display:**
- Show the canonical URL(s) found and their source (HTML / HTTP header)
- **Green**: canonical matches current URL (or no canonical found)
- **Amber**: canonical mismatch — current URL differs from canonical URL. Show both URLs for comparison.
- If both HTML and HTTP canonical exist and differ, flag this as a conflict (amber)

### 6. AI Bots Section

Checks robots.txt for rules targeting AI company bots.

**14 bots across 6 companies, 3 access types:**

| Company | Bot | Type |
|---|---|---|
| OpenAI | GPTBot | Training |
| OpenAI | ChatGPT-User | Browsing |
| OpenAI | OAI-SearchBot | Search |
| Anthropic | anthropic-ai | Training |
| Anthropic | ClaudeBot | Browsing |
| Google | Google-Extended | Training |
| Google | GoogleOther | Training |
| Perplexity | PerplexityBot | Search |
| Meta | Meta-ExternalAgent | Training |
| Meta | meta-externalfetcher | Browsing |
| Meta | FacebookBot | Search |
| Apple | Applebot-Extended | Training |
| Apple | Applebot | Browsing |
| Apple | AppleNewsBot | Search |

**Display:**
- Grid grouped by company
- Each bot shows: name, type label, and blocked/allowed indicator
- "Blocked" = `Disallow: /` found for that user-agent in robots.txt
- "Allowed" = no disallow rule, or explicit `Allow: /`
- Company row shows summary: "3/3 blocked", "1/3 blocked", "0/3 allowed"

### 7. Settings Panel

Toggled by gear icon. Slides in or overlays.

**User-agent selector** (radio buttons):
1. Googlebot (default)
2. Googlebot-News
3. Bingbot
4. Slurp (Yahoo)

Changing user-agent re-runs the robots.txt rule matching and updates sections 2 and 3 (meta robots agent-specific tags).

Settings persisted in `localStorage`.

## Robots.txt Parser

Parses robots.txt per the [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309) standard:

1. Split into records by `User-agent:` groups
2. Find the most specific matching group for the selected user-agent (exact match > `*` wildcard)
3. Within the matching group, find the rule that applies to the current URL path:
   - Longest matching `Allow:` or `Disallow:` pattern wins
   - Support `*` wildcard in paths and `$` end-of-URL anchor
4. If no matching rule, URL is allowed by default

## File Structure

```
manifest.json
images/
src/
  popup/
    popup.html
    popup.css
    popup.js
  lib/
    robots-parser.js    — robots.txt fetch + parse + rule matching
    page-analyzer.js    — content script injected to read meta/canonical from DOM
    header-analyzer.js  — HEAD request + X-Robots-Tag + canonical header parsing
    ai-bots.js          — AI bot definitions + robots.txt checking
```

No service-worker.js.

## Error Handling

- **Non-HTTP pages** (chrome://, file://, etc.): show "Cannot analyze this page" message
- **robots.txt 404**: "No robots.txt found" — neutral status
- **robots.txt fetch error**: "Could not fetch robots.txt" — show error
- **HEAD request fails**: "Could not fetch headers" — X-Robots-Tag and HTTP canonical sections show error state
- **Script injection fails**: "Could not read page content" — meta robots and HTML canonical sections show error state
