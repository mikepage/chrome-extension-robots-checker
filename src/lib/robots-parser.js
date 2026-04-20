/**
 * Fetch and parse robots.txt, match rules per RFC 9309.
 */

/**
 * Fetch robots.txt for a given origin.
 * @param {string} origin - e.g. "https://example.com"
 * @returns {Promise<{text: string|null, status: number, error: string|null}>}
 */
export async function fetchRobotsTxt(origin) {
  try {
    const res = await fetch(`${origin}/robots.txt`);
    if (res.status === 404) return { text: null, status: 404, error: null };
    if (!res.ok) return { text: null, status: res.status, error: `HTTP ${res.status}` };
    const text = await res.text();
    return { text, status: res.status, error: null };
  } catch (e) {
    return { text: null, status: 0, error: e.message };
  }
}

/**
 * Parse robots.txt into groups.
 * Each group: { agents: string[], rules: { type: 'allow'|'disallow', path: string, line: number }[] }
 * @param {string} text - raw robots.txt content
 * @returns {{ agents: string[], rules: { type: string, path: string, line: number }[] }[]}
 */
export function parseRobotsTxt(text) {
  const lines = text.split('\n');
  const groups = [];
  let current = null;
  let inRules = false;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const stripped = raw.replace(/#.*$/, '').trim();
    if (!stripped) continue;

    const match = stripped.match(/^([^:]+):\s*(.*)$/);
    if (!match) continue;

    const directive = match[1].trim().toLowerCase();
    const value = match[2].trim();

    if (directive === 'user-agent') {
      // Start new group if current group already has rules/directives
      if (current && inRules) {
        groups.push(current);
        current = null;
        inRules = false;
      }
      if (!current) {
        current = { agents: [], rules: [] };
      }
      current.agents.push(value.toLowerCase());
    } else if ((directive === 'allow' || directive === 'disallow') && current) {
      current.rules.push({ type: directive, path: value, line: i + 1 });
      inRules = true;
    } else if (current) {
      inRules = true;
    }
  }

  if (current) groups.push(current);
  return groups;
}

/**
 * Convert a robots.txt path pattern to a RegExp.
 * Supports * (wildcard) and $ (end anchor) per RFC 9309.
 * @param {string} pattern
 * @returns {RegExp}
 */
function patternToRegex(pattern) {
  let regex = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '*') {
      regex += '.*';
    } else if (ch === '$' && i === pattern.length - 1) {
      regex += '$';
    } else {
      regex += ch.replace(/[.+?^{}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp('^' + regex);
}

/**
 * Find the matching group for a user-agent string.
 * Exact match takes priority over *.
 * @param {{ agents: string[], rules: object[] }[]} groups
 * @param {string} userAgent - e.g. "googlebot"
 * @returns {{ agents: string[], rules: object[] } | null}
 */
export function findGroup(groups, userAgent) {
  const ua = userAgent.toLowerCase();
  let starGroup = null;

  for (const group of groups) {
    for (const agent of group.agents) {
      if (agent === ua) return group;
      if (agent === '*') starGroup = group;
    }
  }

  return starGroup;
}

/**
 * Check if a URL path is allowed for a given user-agent.
 * Returns { allowed: boolean, matchingRule: { type, path, line } | null }
 * @param {{ agents: string[], rules: { type: string, path: string, line: number }[] }} group
 * @param {string} urlPath - e.g. "/foo/bar"
 * @returns {{ allowed: boolean, matchingRule: { type: string, path: string, line: number } | null }}
 */
export function checkPath(group, urlPath) {
  if (!group) return { allowed: true, matchingRule: null };

  let bestMatch = null;
  let bestLength = -1;

  for (const rule of group.rules) {
    // Empty disallow means allow all — skip it entirely
    if (rule.path === '') continue;

    const regex = patternToRegex(rule.path);
    if (regex.test(urlPath)) {
      // Longest pattern wins. For equal length, Allow takes precedence.
      const len = rule.path.replace(/[*$]/g, '').length;
      if (len > bestLength || (len === bestLength && rule.type === 'allow')) {
        bestMatch = rule;
        bestLength = len;
      }
    }
  }

  if (!bestMatch) return { allowed: true, matchingRule: null };
  return {
    allowed: bestMatch.type === 'allow',
    matchingRule: bestMatch,
  };
}

/**
 * Full check: parse robots.txt and check a URL against a user-agent.
 * @param {string} robotsTxt - raw robots.txt text
 * @param {string} userAgent - e.g. "Googlebot"
 * @param {string} urlPath - e.g. "/foo/bar"
 * @returns {{ allowed: boolean, matchingRule: object|null, group: object|null, groups: object[] }}
 */
export function checkUrl(robotsTxt, userAgent, urlPath) {
  const groups = parseRobotsTxt(robotsTxt);
  const group = findGroup(groups, userAgent);
  const result = checkPath(group, urlPath);
  return { ...result, group, groups };
}
