# Privacy Policy — Robots Checker

**Last updated:** 2026-04-20

## Overview

Robots Checker is a Chrome extension that analyzes robots.txt, meta robots tags, X-Robots-Tag headers, canonical tags, and AI bot exclusions for the current page. It does not collect, transmit, or store any user data outside of your browser.

## Data collection

This extension collects **no personal data**. It does not track browsing activity, record page content, or send any information to external servers.

## Local storage

This extension uses browser localStorage only to persist your user-agent preference (e.g. Googlebot vs Bingbot). No other data is stored.

## Permissions

| Permission | Purpose |
|---|---|
| `activeTab` | Read the current tab's URL when you open the popup. Grants temporary host access to fetch robots.txt and make a HEAD request for the current domain. Only the tab you interact with is accessed. |
| `scripting` | Inject a script into the active tab to read meta robots tags and canonical link tags from the page DOM. Runs only when you open the popup. |

## Network requests

When you open the popup, this extension makes two requests to the current page's domain:

1. `GET <origin>/robots.txt` — to fetch and parse the robots.txt file
2. `HEAD <current-url>` — to read X-Robots-Tag and canonical Link headers

No other network requests are made. No data is logged, cached, or transmitted to any third party.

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
