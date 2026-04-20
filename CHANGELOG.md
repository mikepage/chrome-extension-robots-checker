# Changelog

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
