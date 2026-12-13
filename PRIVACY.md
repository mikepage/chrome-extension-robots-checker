# Privacy Policy — Robots Checker

**Last updated:** 2026-12-13

## Overview

Robots Checker is a Chrome extension that shows whether the current page is crawlable and indexable: robots.txt, meta robots tags, X-Robots-Tag headers, canonical tags and nofollow links. It does not collect, transmit, or sell any user data. All analysis happens inside your browser.

## Data collection

This extension collects **no personal data**. It sends nothing to the developer or to any third party, and it has no analytics.

## What the extension reads, and where it stays

By default the extension only gets access to a tab when you click its icon (Chrome's `activeTab` permission). Then it reads:

- **robots.txt of the site you are on**, cached in session storage for 5 minutes.
- **The response headers of the current page** (status code, `X-Robots-Tag`, `Link`), by requesting the page's URL once more. Kept in session storage for that tab only, and removed when the tab closes or the browser quits.
- **Robots-related tags in the page** (`<meta name="robots">` and similar, `<link rel="canonical">`, and the number of nofollow links). These are read on the page and never leave your browser.
- **Your selected crawler** (for example Googlebot), stored with Chrome's sync storage.

If you turn on **Badge on every page**, Chrome asks you to grant access to all sites. The extension then does the same for every page you load, and reads each page's own response headers and redirects instead of requesting the page again. Turning the setting off removes that access.

## Permissions

| Permission | Purpose |
|---|---|
| `activeTab` | Access to the current tab only after you click the icon. |
| `scripting` | Read robots tags, canonical links and nofollow links in the current tab. |
| `storage` | Remember the selected crawler and cache robots.txt and headers for the current session. |
| Optional: access to all `http`/`https` sites | Only with **Badge on every page** on: check every page you visit. |
| Optional: `webRequest` | Only with **Badge on every page** on: read the status code, X-Robots-Tag and Link headers of each page's own response, and its redirects. Read-only: requests are never blocked or changed. |
| Optional: `webNavigation` | Only with **Badge on every page** on: re-check single-page apps when the URL changes without a page load. |

## Network requests

The extension only sends requests to the site you are checking: `GET <origin>/robots.txt`, and, without **Badge on every page**, one more `GET` of the current page to read its headers. Nothing is sent to any other server.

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
