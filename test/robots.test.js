import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRobots, isAllowed, robotsFetchOutcome } from '../src/lib/robots.js';
import { splitCombinedXRobots, parseXRobotsValue, headerDirectivesFor, metaDirectivesFor, effective, parseLinkCanonical, sameUrl } from '../src/lib/directives.js';

const ROBOTS = `
# comment
User-agent: *
Disallow: /private/
Allow: /private/public
Disallow: /*.pdf$
Disallow: /search?

User-agent: Googlebot
User-agent: Bingbot/2.0
Disallow: /no-google
Crawl-delay: 5

User-agent: googlebot
Disallow: /merged

User-agent: GPTBot
Disallow: /

Sitemap: https://example.com/sitemap.xml
`;

const p = parseRobots(ROBOTS);
const check = (agents, path) => isAllowed(p, agents, 'https://example.com' + path);

test('star group applies when no specific group exists', () => {
  assert.equal(check(['duckduckbot'], '/private/x').allowed, false);
  assert.equal(check(['duckduckbot'], '/other').allowed, true);
});

test('longest match wins, allow wins a tie', () => {
  assert.equal(check([], '/private/public/page').allowed, true);
  const tie = parseRobots('User-agent: *\nDisallow: /a\nAllow: /a');
  assert.equal(isAllowed(tie, [], 'https://x.test/a').allowed, true);
});

test('wildcards and end anchor', () => {
  assert.equal(check([], '/file.pdf').allowed, false);
  assert.equal(check([], '/file.pdf?x=1').allowed, true);
  assert.equal(check([], '/search?q=1').allowed, false);
  assert.equal(check([], '/search').allowed, true);
});

test('specific group replaces star; same-agent groups merge', () => {
  const r = check(['googlebot'], '/private/x');
  assert.equal(r.allowed, true);
  assert.equal(r.agent, 'googlebot');
  assert.equal(check(['googlebot'], '/no-google').allowed, false);
  assert.equal(check(['googlebot'], '/merged').allowed, false);
  assert.equal(check(['bingbot'], '/no-google').allowed, false);
  assert.equal(check(['bingbot'], '/merged').allowed, true);
});

test('fallback chain picks the most specific existing agent', () => {
  assert.equal(check(['googlebot-image', 'googlebot'], '/no-google').allowed, false);
});

test('reports the matching rule with its line number', () => {
  const r = check(['gptbot'], '/anything');
  assert.equal(r.allowed, false);
  assert.deepEqual(r.rule, { type: 'disallow', path: '/', line: 18 });
});

test('robots.txt itself is always allowed', () => {
  assert.equal(check(['gptbot'], '/robots.txt').allowed, true);
});

test('empty disallow allows everything', () => {
  const r = parseRobots('User-agent: *\nDisallow:');
  assert.equal(isAllowed(r, [], 'https://x.test/a').allowed, true);
});

test('non-ASCII paths match their percent-encoded form', () => {
  const r = parseRobots('User-agent: *\nDisallow: /café');
  assert.equal(isAllowed(r, [], 'https://x.test/café/menu').allowed, false);
});

test('sitemaps are collected', () => {
  assert.deepEqual(p.sitemaps, ['https://example.com/sitemap.xml']);
});

test('fetch outcome by status', () => {
  assert.equal(robotsFetchOutcome(200), 'ok');
  assert.equal(robotsFetchOutcome(404), 'missing');
  assert.equal(robotsFetchOutcome(429), 'unreachable');
  assert.equal(robotsFetchOutcome(503), 'unreachable');
  assert.equal(robotsFetchOutcome(0), 'unreachable');
});

test('X-Robots-Tag with and without user-agent prefix', () => {
  assert.deepEqual(parseXRobotsValue('googlebot: noindex, nofollow'), { agent: 'googlebot', directives: ['noindex', 'nofollow'] });
  assert.deepEqual(parseXRobotsValue('noindex, max-snippet: 50'), { agent: null, directives: ['noindex', 'max-snippet:50'] });
  assert.deepEqual(parseXRobotsValue('max-image-preview: large'), { agent: null, directives: ['max-image-preview:large'] });
  const h = headerDirectivesFor(['bingbot: noindex', 'nofollow'], ['googlebot']);
  assert.deepEqual(h.directives, ['nofollow']);
});

test('meta robots filters by bot names', () => {
  const metas = [
    { name: 'robots', content: 'index, follow' },
    { name: 'googlebot', content: 'noindex' },
    { name: 'bingbot', content: 'none' },
    { name: 'description', content: 'x' },
  ];
  const g = metaDirectivesFor(metas, ['googlebot']);
  assert.deepEqual(effective(g.directives), { noindex: true, nofollow: false });
  const b = metaDirectivesFor(metas, ['bingbot']);
  assert.deepEqual(effective(b.directives), { noindex: true, nofollow: true });
});

test('Link header canonical', () => {
  assert.deepEqual(
    parseLinkCanonical('</a>; rel="canonical", <https://x.test/b>; rel=alternate; hreflang=nl', 'https://x.test/page'),
    ['https://x.test/a'],
  );
});

test('sameUrl ignores the fragment only', () => {
  assert.equal(sameUrl('https://x.test/a#top', 'https://x.test/a'), true);
  assert.equal(sameUrl('https://x.test/a/', 'https://x.test/a'), false);
});

test('X-Robots-Tag headers joined by fetch are split per user-agent', () => {
  assert.deepEqual(splitCombinedXRobots('googlebot: noindex, bingbot: nofollow, noarchive'), ['googlebot: noindex', 'bingbot: nofollow, noarchive']);
  assert.deepEqual(splitCombinedXRobots('noindex, max-snippet: 20'), ['noindex, max-snippet: 20']);
  assert.deepEqual(splitCombinedXRobots(null), []);
});
