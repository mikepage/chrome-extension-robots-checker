/**
 * Classify robots directives into RAG (Red/Amber/Green) categories.
 */

const RED = ['noindex', 'nofollow', 'none'];
const GREEN = ['index', 'follow', 'all'];
// Everything else is amber

/**
 * Classify a single directive.
 * @param {string} directive - e.g. "noindex", "max-snippet:-1"
 * @returns {'red'|'amber'|'green'}
 */
export function classifyDirective(directive) {
  const d = directive.toLowerCase().split(':')[0].trim();
  if (RED.includes(d)) return 'red';
  if (GREEN.includes(d)) return 'green';
  return 'amber';
}

/**
 * Parse a comma-separated directives string into classified entries.
 * @param {string} content - e.g. "noindex, nofollow, nosnippet"
 * @returns {{ directive: string, color: string }[]}
 */
export function parseDirectives(content) {
  return content
    .split(',')
    .map((d) => d.trim())
    .filter(Boolean)
    .map((directive) => ({
      directive,
      color: classifyDirective(directive),
    }));
}
