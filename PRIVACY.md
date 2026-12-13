# Privacy Policy — Robots Checker

**Last updated:** 2026-12-13

## Overview

Robots Checker is a Chrome extension that shows whether the current page is crawlable and indexable: robots.txt, meta robots tags, X-Robots-Tag headers, canonical tags and nofollow links. It does not collect, transmit, or sell any user data. All analysis happens inside your browser.

## Data collection

This extension collects **no personal data**. It sends nothing to the developer or to any third party, and it has no analytics.

## What the extension reads, and where it stays

- **Response headers of the pages you visit** (status code, `X-Robots-Tag`, `Link`, redirects), so it can show the robots directives of the page you are on. They are kept in the browser's session storage only, per tab, and are removed when the tab closes or the browser quits.
- **Robots-related tags in the page** (`<meta name="robots">` and similar, `<link rel="canonical">`, and the number of nofollow links). These are read on the page and never leave your browser.
- **robots.txt of the site you are on**, cached in session storage for 5 minutes.
- **Your selected crawler** (for example Googlebot), stored with Chrome's sync storage.

## Permissions

| Permission | Purpose |
|---|---|
| `<all_urls>` host access | Fetch robots.txt for the site you're on, and read the response headers of the pages you visit. |
| `webRequest` | Read the status code, X-Robots-Tag and Link headers of the page's own response, and its redirects. Read-only: requests are never blocked or changed. |
| `webNavigation` | Re-check single-page apps when the URL changes without a page load. |
| `scripting` | Read robots tags in tabs that were already open when the extension was installed. |
| `storage` | Remember the selected crawler and cache robots.txt and headers for the current session. |

## Network requests

The only request this extension makes itself is `GET <origin>/robots.txt` for the site you are on, sent to that site directly. No other network requests are made, and nothing is sent to any other server.

## Third parties

This extension has no third-party dependencies, no analytics, no advertising, and no external service integrations.

## Chrome Web Store privacy disclosures

| Question | Answer |
|---|---|
| Does the extension collect user data? | No |
| Does the extension transmit data to remote servers? | No |
| Does the extension use remote code? | No |
| Does the extension use third-party libraries? | No |
| Data usage categories | None |

## Contact

If you have questions about this privacy policy, open an issue at [github.com/mikepage/chrome-extension-robots-checker](https://github.com/mikepage/chrome-extension-robots-checker/issues).
