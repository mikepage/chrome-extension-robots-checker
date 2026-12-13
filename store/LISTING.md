# Chrome Web Store listing — Robots Checker 2.0

Copy each block into the matching field of the developer console.

## Package

Upload `robots-checker-2.0.zip` (made by `./build.sh` in the repo root).

## Store listing tab

**Description**

```
Robots Checker shows whether the page you are on can be crawled and indexed, and why.

Click the icon and the toolbar badge gives the verdict:
✓ green: crawlable and indexable
! amber: noindex, nofollow, a non-2xx status, or a canonical pointing to another URL
✕ red: blocked by robots.txt
Hover over the icon to see the reasons. Turn on "Badge on every page" to get the verdict on every page as you browse, without clicking (this asks for access to all sites).

The popup shows the details:

ROBOTS.TXT
• Allowed or disallowed for the crawler you pick, with the user-agent group and the exact rule that decided it
• The full robots.txt with the deciding line highlighted, and the sitemaps it lists
• Matching follows RFC 9309 and Google's rules: longest match wins, allow wins a tie, * and $ wildcards, merged groups, percent-encoded paths
• A missing robots.txt (4xx) means everything is allowed; a failing one (5xx, 429) means crawlers stop crawling the site

META ROBOTS AND X-ROBOTS-TAG
• <meta name="robots"> plus the crawler's own tag (googlebot, bingbot, …)
• X-Robots-Tag, including values for one crawler such as "googlebot: noindex"
• HTTP status, and with "Badge on every page" on, every redirect that led to the page

CANONICAL
• From <link rel="canonical"> and the HTTP Link header
• Flags a canonical that points elsewhere, or several different canonicals

NOFOLLOW LINKS
• Counts links with rel nofollow, ugc or sponsored, and outlines them on the page with one click

CRAWLERS
Googlebot, Googlebot-Image, Googlebot-News, Bingbot, DuckDuckBot, YandexBot, Applebot, and AI crawlers: GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, Claude-User, PerplexityBot, Meta-ExternalAgent, Google-Extended, Applebot-Extended, or any crawler (*).

PRIVACY
Everything runs in your browser. The extension only accesses a site when you click its icon, unless you turn on "Badge on every page". It sends no data anywhere, has no analytics and no remote code. It only requests robots.txt and the page's headers from the site you are checking.

Open source: https://github.com/mikepage/chrome-extension-robots-checker
```

**Category:** Developer Tools
**Language:** English

**Graphic assets** (all in `store/` and `images/`)

| Field | File |
|---|---|
| Store icon (128×128) | `images/icon128.png` |
| Screenshots (1280×800), in this order | `screenshot-1-overview.png`, `screenshot-2-robots-txt.png`, `screenshot-3-noindex.png`, `screenshot-4-canonical-nofollow.png`, `screenshot-5-ai-crawlers.png` |
| Small promo tile (440×280) | `promo-small-440x280.png` |

**Homepage URL:** `https://github.com/mikepage/chrome-extension-robots-checker`
**Support URL:** `https://github.com/mikepage/chrome-extension-robots-checker/issues`

## Privacy practices tab

**Single purpose**

```
Show whether the current web page can be crawled and indexed by search engines and AI crawlers, based on its robots.txt, meta robots tags, X-Robots-Tag header, canonical tags and nofollow links.
```

**Permission justifications**

activeTab
```
Gives access to the current tab only when the user clicks the extension's icon, to fetch that site's robots.txt and the page's response headers, and to read the page's robots meta tags and canonical links.
```

scripting
```
Injects the extension's own content script into the current tab after the user clicks the icon, to read robots meta tags, canonical links and the number of nofollow links. With the optional "Badge on every page" setting on, registers that same script for all pages.
```

storage
```
Remembers which crawler the user selected, and caches each site's robots.txt and the current tab's response headers for the browser session so the popup and badge don't refetch them.
```

Optional permissions (only requested when the user turns on "Badge on every page" in the popup):

webRequest
```
Optional. Reads the status code, X-Robots-Tag and Link headers of each page's own main-frame response, and its redirects. Read-only: requests are never blocked or modified.
```

webNavigation
```
Optional. Detects URL changes in single-page apps so the badge is updated for the new URL without a page load.
```

Host permissions (optional `http://*/*`, `https://*/*`)
```
Optional, and only requested when the user turns on "Badge on every page", which shows the verdict on every page as they browse. Without it the extension only uses activeTab.
```

**Remote code:** No, I am not using remote code.

**Data usage:** tick nothing. The extension handles page URLs and headers only inside the browser and never sends them anywhere.

Tick all three certifications (no selling data, no unrelated use, no creditworthiness use).

**Privacy policy URL:** `https://github.com/mikepage/chrome-extension-robots-checker/blob/main/PRIVACY.md`

## Distribution tab

**Payments:** Free
**Visibility:** Public (or Unlisted to only share by link)
**Regions:** All regions
