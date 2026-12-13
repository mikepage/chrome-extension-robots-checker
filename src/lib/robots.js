// robots.txt parsing and matching per RFC 9309, with Google's documented behaviour:
// - consecutive user-agent lines share one group; groups for the same agent are merged
// - the most specific matching rule (longest pattern) wins; on a tie, allow wins
// - `*` matches any sequence, a trailing `$` anchors the end
// - /robots.txt itself is always allowed

const MAX_BYTES = 500 * 1024;

export function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  const unknown = [];
  let current = null;
  let lastWasAgent = false;

  const lines = String(text ?? '').slice(0, MAX_BYTES).split(/\r\n|\r|\n/);
  lines.forEach((raw, i) => {
    const lineNo = i + 1;
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) return;
    const colon = line.indexOf(':');
    if (colon === -1) {
      unknown.push({ line: lineNo, text: raw.trim() });
      return;
    }
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    switch (key) {
      case 'user-agent':
        if (!current || !lastWasAgent) {
          current = { agents: [], rules: [], line: lineNo };
          groups.push(current);
        }
        current.agents.push(normalizeAgent(value));
        lastWasAgent = true;
        return;
      case 'allow':
      case 'disallow':
        lastWasAgent = false;
        if (current) current.rules.push({ type: key, path: value, line: lineNo });
        return;
      case 'sitemap':
        // Sitemap lines are global and do not end a group.
        sitemaps.push(value);
        return;
      default:
        // crawl-delay, host, etc.: part of the current group, but end the user-agent run.
        lastWasAgent = false;
    }
  });

  return { groups, sitemaps, unknown };
}

function normalizeAgent(value) {
  // "Googlebot/2.1" → "googlebot"
  return value.split('/')[0].trim().toLowerCase();
}

// Pick the rules that apply to a crawler. `agents` is its fallback chain, most specific first.
export function selectGroup(parsed, agents) {
  for (const agent of agents) {
    const matching = parsed.groups.filter((g) => g.agents.includes(agent));
    if (matching.length) return { agent, rules: matching.flatMap((g) => g.rules), lines: matching.map((g) => g.line) };
  }
  const star = parsed.groups.filter((g) => g.agents.includes('*'));
  if (star.length) return { agent: '*', rules: star.flatMap((g) => g.rules), lines: star.map((g) => g.line) };
  return { agent: null, rules: [], lines: [] };
}

// Returns { allowed, rule, agent }. `rule` is the winning rule or null when nothing matched.
export function isAllowed(parsed, agents, url) {
  const u = new URL(url);
  const target = normalizePath(u.pathname + u.search);
  const group = selectGroup(parsed, agents);

  const groupLines = group.lines;
  if (u.pathname === '/robots.txt') return { allowed: true, rule: null, agent: group.agent, groupLines };

  let best = null;
  for (const rule of group.rules) {
    // An empty Disallow means "allow everything"; an empty Allow matches nothing.
    if (rule.path === '') continue;
    if (!patternMatches(rule.path, target)) continue;
    const len = normalizePath(rule.path).length;
    if (
      !best ||
      len > best.len ||
      (len === best.len && rule.type === 'allow' && best.rule.type === 'disallow')
    ) {
      best = { rule, len };
    }
  }

  return { allowed: !best || best.rule.type === 'allow', rule: best?.rule ?? null, agent: group.agent, groupLines };
}

export function patternMatches(pattern, path) {
  let p = normalizePath(pattern);
  const anchored = p.endsWith('$');
  if (anchored) p = p.slice(0, -1);
  const re = p
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp('^' + re + (anchored ? '$' : '')).test(path);
}

// Percent-encode anything outside printable ASCII and uppercase existing escapes,
// so "/café" in robots.txt matches "/caf%C3%A9" in the URL.
function normalizePath(s) {
  let out = '';
  for (const ch of s) {
    const code = ch.codePointAt(0);
    out += code > 0x7e || code < 0x21 ? encodeURIComponent(ch) : ch;
  }
  return out.replace(/%[0-9a-f]{2}/gi, (m) => m.toUpperCase());
}

// How crawlers treat the HTTP outcome of fetching robots.txt (RFC 9309 §2.3.1).
export function robotsFetchOutcome(httpStatus) {
  if (httpStatus >= 200 && httpStatus < 300) return 'ok';
  if (httpStatus >= 400 && httpStatus < 500 && httpStatus !== 429) return 'missing'; // allow all
  return 'unreachable'; // 5xx, 429, network error: disallow all
}
