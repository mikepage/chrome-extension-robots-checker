# Robots Checker

A Chrome extension that shows whether the current page is crawlable and indexable, for the crawler you pick. Built for developers and SEO professionals who need to see how search engines and AI crawlers treat a URL.

## Features

### Verdict and badge
Click the icon to check the current page. The toolbar badge shows the verdict: ✓ green (crawlable and indexable), ! amber (noindex, nofollow, a non-2xx status, or a canonical pointing elsewhere), ✕ red (blocked by robots.txt). Hover over the icon to see the reasons.

Turn on **Badge on every page** at the bottom of the popup to get the badge on every page as you browse, without clicking. This asks for access to all sites, and also shows the headers and redirects of each page as it loaded.

### Robots.txt
Allowed or disallowed for the selected crawler, with the user-agent group and the exact rule that decided it (line number). The full robots.txt is shown with the deciding line highlighted, plus the sitemaps it lists. Parsing follows RFC 9309 and Google's documented behaviour: longest match wins, allow wins a tie, `*` and `$` wildcards, groups for the same agent merged, `Googlebot/2.1`-style tokens, percent-encoded paths, 4xx = allow all, 5xx/429 = disallow all.

### Meta Robots
`<meta name="robots">` plus the crawler's own meta name (`googlebot`, `bingbot`, …).

### X-Robots-Tag
Agent-specific values like `googlebot: noindex` are applied to the right crawler, and the HTTP status is shown. By default the headers come from a new request to the page's URL. With **Badge on every page** on, they come from the page's own response, with the redirect chain that led to it.

### Canonical
From both `<link rel="canonical">` and the HTTP `Link` header, compared with the current URL. Flags a canonical that points elsewhere or several different canonicals.

### Nofollow links
Counts links with `rel="nofollow"`, `ugc` or `sponsored`, and outlines them on the page with one click.

### Crawlers
Googlebot (and -Image, -News), Bingbot, DuckDuckBot, YandexBot, Applebot, and AI crawlers: GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, Claude-User, PerplexityBot, Meta-ExternalAgent, Google-Extended, Applebot-Extended, or any crawler (`*`). Add more in `src/lib/bots.js`.

## Install from source

1. Clone this repo
2. Open `chrome://extensions`
3. Enable **Developer mode**
4. Click **Load unpacked** and select the repo root

## Permissions

| Permission | Purpose |
|---|---|
| `activeTab` | Access to the current tab only after you click the icon: fetch its robots.txt and headers, and read its robots tags |
| `scripting` | Read meta robots, canonical and nofollow links in the current tab |
| `storage` | Remember the selected crawler; cache robots.txt for 5 minutes per site |

Optional, only when you turn on **Badge on every page**:

| Permission | Purpose |
|---|---|
| Access to all `http`/`https` sites | Check every page you visit and fetch its robots.txt |
| `webRequest` | Read the status code, X-Robots-Tag and Link headers of each page's own response, and its redirects |
| `webNavigation` | Re-check single-page apps when the URL changes without a page load |

## Project structure

```
manifest.json
src/
  background.js       Fetches robots.txt and headers, sets the badge, runs badge mode
  content.js          Reads meta robots, canonical and nofollow links from the page
  popup/              Popup UI
  lib/
    robots.js         robots.txt parsing and matching (RFC 9309)
    directives.js     Meta robots, X-Robots-Tag and Link header parsing
    bots.js           Crawler definitions
    badge-mode.js     Optional permissions behind "Badge on every page"
test/                 node --test unit tests
store/                Chrome Web Store screenshots
```

## Development

```bash
npm test
```

```bash
./build.sh
```

## Privacy

This extension does not collect or transmit any user data. Everything runs locally in your browser. See [PRIVACY.md](PRIVACY.md).

## License

MIT
