# Changelog

## 2.0 — 2026-12-13

Rewrite.

- **Verdict badge**: green, amber or red in the toolbar, with the reasons on hover; turn on **Badge on every page** to get it on every page as you browse
- **Correct robots.txt matching**: groups for the same user-agent are merged, `Googlebot/2.1`-style tokens work, Googlebot-News and -Image fall back to the Googlebot group, `Sitemap` lines no longer split a group, non-ASCII paths match their percent-encoded form, `/robots.txt` is always allowed, and 5xx/429 responses count as "disallow all" (RFC 9309)
- **Real response headers** with **Badge on every page** on: X-Robots-Tag, Link canonical and status from the page's own response, with the redirect chain; otherwise from a GET of the page (was a HEAD request)
- **Agent-specific X-Robots-Tag** values such as `googlebot: noindex`
- **Nofollow links**: count of nofollow, ugc and sponsored links, with a highlight on the page
- **More crawlers**: DuckDuckBot, YandexBot, Applebot, and AI crawlers from OpenAI, Anthropic, Perplexity, Meta, Google and Apple in the crawler list
- Single-page apps are re-checked when the URL changes
- Unit tests (`npm test`)
- Removed: the AI-bots overview table (each AI crawler is now in the crawler list) and the full HTTP header list
- Permissions: `activeTab`, `scripting` and `storage`; access to all sites, `webRequest` and `webNavigation` are optional and only requested when you turn on **Badge on every page**

## 1.0 — 2026-04-20

Initial release.

- **Robots.txt** — fetch, parse (RFC 9309), and display allow/disallow status for selected user-agent with rule highlighting
- **Meta Robots** — read `<meta name="robots">` and agent-specific variants, color-coded directive pills (red/amber/green)
- **X-Robots-Tag** — detect directives from HTTP response headers, full header view with highlighting
- **Canonical** — check HTML and HTTP canonical sources, flag mismatches and conflicts
- **AI Bots** — check 14 bots across 6 companies (OpenAI, Anthropic, Google, Perplexity, Meta, Apple) for robots.txt exclusions
- **User-Agent selection** — switch between Googlebot, Googlebot News, Bingbot, Yahoo (Slurp)
- Minimal permissions: `activeTab` + `scripting` only
- No background scripts, no persistent monitoring
