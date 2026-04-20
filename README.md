# Robots Checker

A Chrome extension that analyzes robots directives for the current page. Built for developers and SEO professionals who need to quickly inspect how search engines see a URL.

## Features

### Robots.txt
Shows whether the current URL is allowed or disallowed by robots.txt for the selected user-agent. Displays the specific matching rule, with the full robots.txt expandable and the matching line highlighted. Link to view the live robots.txt file.

### Meta Robots
Reads all `<meta name="robots">` tags (and agent-specific variants like `googlebot`). Directives are color-coded: green for `index`/`follow`, red for `noindex`/`nofollow`/`none`, amber for informational directives like `nosnippet` or `max-snippet`. Raw HTML shown for reference.

### X-Robots-Tag
Detects `X-Robots-Tag` HTTP response headers with the same color-coded directive display. Full HTTP headers shown with the relevant lines highlighted.

### Canonical
Checks canonical from both HTML `<link rel="canonical">` and HTTP `Link` header. Flags mismatches between the current URL and canonical URL (amber), or conflicts between HTML and HTTP canonical sources.

### AI Bots
Checks robots.txt for 14 AI bots across 6 companies (OpenAI, Anthropic, Google, Perplexity, Meta, Apple), covering training, search, and browsing access types. Shows blocked/allowed status per bot with company-level summaries.

### User-Agent Selection
Switch between Googlebot, Googlebot News, Bingbot, and Yahoo (Slurp) to see how different search engines are treated by the site's robots directives.

## Install from source

1. Clone this repo
2. Open `chrome://extensions`
3. Enable **Developer mode**
4. Click **Load unpacked** and select the repo root

## Permissions

| Permission | Purpose |
|---|---|
| `activeTab` | Read current tab URL, temporary host access to fetch robots.txt and headers |
| `scripting` | Inject script to read meta robots and canonical tags from the page DOM |

No other permissions required. No background scripts, no persistent monitoring.

## Project structure

```
manifest.json
src/
  popup/
    popup.html          Popup UI layout
    popup.css           Styles
    popup.js            Main orchestrator
  lib/
    robots-parser.js    Robots.txt fetch, parse, rule matching (RFC 9309)
    header-analyzer.js  HEAD request for X-Robots-Tag and canonical headers
    ai-bots.js          AI bot definitions and robots.txt checking
    directives.js       RAG classification for robots directives
```

## Privacy

This extension does not collect, transmit, or store any user data. All analysis happens locally in the popup when you click the extension icon. See [PRIVACY.md](PRIVACY.md) for full details.

## License

MIT
