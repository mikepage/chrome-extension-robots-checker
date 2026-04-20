/**
 * AI bot definitions and robots.txt checking.
 */
import { parseRobotsTxt, findGroup, checkPath } from './robots-parser.js';

export const AI_BOTS = [
  { company: 'OpenAI', name: 'GPTBot', type: 'Training' },
  { company: 'OpenAI', name: 'ChatGPT-User', type: 'Browsing' },
  { company: 'OpenAI', name: 'OAI-SearchBot', type: 'Search' },
  { company: 'Anthropic', name: 'anthropic-ai', type: 'Training' },
  { company: 'Anthropic', name: 'ClaudeBot', type: 'Browsing' },
  { company: 'Google', name: 'Google-Extended', type: 'Training' },
  { company: 'Google', name: 'GoogleOther', type: 'Training' },
  { company: 'Perplexity', name: 'PerplexityBot', type: 'Search' },
  { company: 'Meta', name: 'Meta-ExternalAgent', type: 'Training' },
  { company: 'Meta', name: 'meta-externalfetcher', type: 'Browsing' },
  { company: 'Meta', name: 'FacebookBot', type: 'Search' },
  { company: 'Apple', name: 'Applebot-Extended', type: 'Training' },
  { company: 'Apple', name: 'Applebot', type: 'Browsing' },
  { company: 'Apple', name: 'AppleNewsBot', type: 'Search' },
];

/**
 * Check all AI bots against a parsed robots.txt.
 * @param {string} robotsTxt - raw robots.txt text
 * @returns {{ company: string, name: string, type: string, blocked: boolean }[]}
 */
export function checkAiBots(robotsTxt) {
  const groups = parseRobotsTxt(robotsTxt);

  return AI_BOTS.map((bot) => {
    const group = findGroup(groups, bot.name);
    const result = checkPath(group, '/');
    return { ...bot, blocked: !result.allowed };
  });
}

/**
 * Group AI bot results by company.
 * @param {{ company: string, name: string, type: string, blocked: boolean }[]} results
 * @returns {{ company: string, bots: { name: string, type: string, blocked: boolean }[], blockedCount: number, totalCount: number }[]}
 */
export function groupByCompany(results) {
  const companies = [];
  const seen = new Set();

  for (const r of results) {
    if (!seen.has(r.company)) {
      seen.add(r.company);
      const bots = results.filter((b) => b.company === r.company);
      companies.push({
        company: r.company,
        bots: bots.map(({ name, type, blocked }) => ({ name, type, blocked })),
        blockedCount: bots.filter((b) => b.blocked).length,
        totalCount: bots.length,
      });
    }
  }

  return companies;
}
