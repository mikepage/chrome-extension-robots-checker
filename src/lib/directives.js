// Robots directives from <meta name="robots"> and the X-Robots-Tag header.

// Directives that carry a value after a colon, so "max-snippet: 50" is not read as a user-agent prefix.
const VALUED = new Set(['max-snippet', 'max-image-preview', 'max-video-preview', 'unavailable_after']);

// "noindex, nofollow" → ["noindex", "nofollow"]; keeps "max-snippet:50" as one token.
export function splitDirectives(content) {
  return String(content ?? '')
    .split(',')
    .map((d) => d.trim().toLowerCase().replace(/\s*:\s*/, ':'))
    .filter(Boolean);
}

// Parse one X-Robots-Tag header value. Returns { agent: string|null, directives: string[] }.
// "googlebot: noindex" → agent "googlebot"; "noindex, max-snippet: 5" → agent null.
export function parseXRobotsValue(value) {
  const m = /^\s*([a-z0-9_.-]+)\s*:\s*(.*)$/i.exec(String(value ?? ''));
  if (m && !VALUED.has(m[1].toLowerCase()) && !isBareDirective(m[1])) {
    return { agent: m[1].toLowerCase(), directives: splitDirectives(m[2]) };
  }
  return { agent: null, directives: splitDirectives(value) };
}

// "googlebot: noindex, bingbot: nofollow, noarchive" (headers joined by fetch) →
// ["googlebot: noindex", "bingbot: nofollow, noarchive"]
export function splitCombinedXRobots(value) {
  if (!value) return [];
  const out = [];
  for (const part of String(value).split(',')) {
    const m = /^\s*([a-z0-9_.-]+)\s*:/i.exec(part);
    const startsAgent = m && !VALUED.has(m[1].toLowerCase()) && !isBareDirective(m[1]);
    if (startsAgent || !out.length) out.push(part.trim());
    else out[out.length - 1] += ',' + part;
  }
  return out.map((v) => v.trim());
}

function isBareDirective(token) {
  return ['all', 'none', 'noindex', 'nofollow', 'index', 'follow', 'noarchive', 'nosnippet', 'notranslate', 'noimageindex', 'indexifembedded'].includes(token.toLowerCase());
}

// Meta tags that apply to a bot: generic "robots" plus its own names.
export function metaDirectivesFor(metas, metaNames) {
  const names = new Set(['robots', ...metaNames]);
  const sources = metas.filter((m) => names.has(m.name));
  return { sources, directives: unique(sources.flatMap((m) => splitDirectives(m.content))) };
}

export function headerDirectivesFor(values, metaNames) {
  const names = new Set(metaNames);
  const sources = values
    .map((raw) => ({ raw, ...parseXRobotsValue(raw) }))
    .filter((v) => v.agent === null || names.has(v.agent));
  return { sources, directives: unique(sources.flatMap((s) => s.directives)) };
}

export function effective(directives) {
  const set = new Set(directives);
  return {
    noindex: set.has('noindex') || set.has('none'),
    nofollow: set.has('nofollow') || set.has('none'),
  };
}

function unique(arr) {
  return [...new Set(arr)];
}

// Link: <https://example.com/a>; rel="canonical", <...>; rel="alternate"
export function parseLinkCanonical(headerValue, base) {
  const out = [];
  const re = /<([^>]*)>\s*((?:;\s*[^;,]*)*)/g;
  let m;
  while ((m = re.exec(String(headerValue ?? '')))) {
    const rel = /;\s*rel\s*=\s*"?([^";,]*)"?/i.exec(m[2]);
    if (rel && rel[1].toLowerCase().split(/\s+/).includes('canonical')) {
      try {
        out.push(new URL(m[1], base).href);
      } catch {
        out.push(m[1]);
      }
    }
  }
  return out;
}

export function sameUrl(a, b) {
  try {
    const x = new URL(a);
    const y = new URL(b);
    x.hash = '';
    y.hash = '';
    return x.href === y.href;
  } catch {
    return a === b;
  }
}
