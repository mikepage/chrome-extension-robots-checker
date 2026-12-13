# Robots Checker

A Chrome extension that shows whether the current page is crawlable and indexable, for the crawler you pick. Built for developers and SEO professionals who need to see how search engines and AI crawlers treat a URL.

## Features

### Badge on every page
The toolbar icon shows the verdict as you browse, without opening the popup: ✓ green (crawlable and indexable), ! amber (noindex, nofollow, a non-2xx status, or a canonical pointing elsewhere), ✕ red (blocked by robots.txt). Hover over the icon to see the reasons.

### Robots.txt
Allowed or disallowed for the selected crawler, with the user-agent group and the exact rule that decided it (line number). The full robots.txt is shown with the deciding line highlighted, plus the sitemaps it lists. Parsing follows RFC 9309 and Google's documented behaviour: longest match wins, allow wins a tie, `*` and `$` wildcards, groups for the same agent merged, `Googlebot/2.1`-style tokens, percent-encoded paths, 4xx = allow all, 5xx/429 = disallow all.

### Meta Robots
`<meta name="robots">` plus the crawler's own meta name (`googlebot`, `bingbot`, …).

### X-Robots-Tag
Read from the real response of the page you're on, not a separate request, including agent-specific values like `googlebot: noindex`. Shows the HTTP status and the redirect chain that led to the page.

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
| `<all_urls>` host access | Fetch robots.txt for the site you're on, and read the response headers of the pages you visit |
| `webRequest` | Read X-Robots-Tag, Link and status of the page's own response, and its redirects |
| `webNavigation` | Re-check single-page apps when the URL changes without a page load |
| `scripting` | Read meta robots and canonical tags in tabs that were open before the extension was installed |
| `storage` | Remember the selected crawler; cache robots.txt for 5 minutes per site |

## Project structure

```
manifest.json
src/
  background.js       Captures response headers, fetches robots.txt, sets the badge
  content.js          Reads meta robots, canonical and nofollow links from the page
  popup/              Popup UI
  lib/
    robots.js         robots.txt parsing and matching (RFC 9309)
    directives.js     Meta robots, X-Robots-Tag and Link header parsing
    bots.js           Crawler definitions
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
