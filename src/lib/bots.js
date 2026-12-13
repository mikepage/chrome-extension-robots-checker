// Crawlers the popup can check against.
// `agents`: robots.txt user-agent tokens, most specific first (Google-style fallback chain).
// `metaNames`: <meta name> / X-Robots-Tag prefixes that apply besides the generic "robots".
export const BOTS = [
  { id: 'googlebot', label: 'Googlebot', agents: ['googlebot'], metaNames: ['googlebot'] },
  { id: 'googlebot-image', label: 'Googlebot-Image', agents: ['googlebot-image', 'googlebot'], metaNames: ['googlebot'] },
  { id: 'googlebot-news', label: 'Googlebot-News', agents: ['googlebot-news', 'googlebot'], metaNames: ['googlebot-news', 'googlebot'] },
  { id: 'bingbot', label: 'Bingbot', agents: ['bingbot', 'msnbot'], metaNames: ['bingbot', 'msnbot'] },
  { id: 'duckduckbot', label: 'DuckDuckBot', agents: ['duckduckbot'], metaNames: [] },
  { id: 'yandex', label: 'YandexBot', agents: ['yandexbot', 'yandex'], metaNames: ['yandex'] },
  { id: 'applebot', label: 'Applebot', agents: ['applebot'], metaNames: ['applebot'] },
  { id: 'gptbot', label: 'GPTBot (OpenAI training)', agents: ['gptbot'], metaNames: [] },
  { id: 'oai-searchbot', label: 'OAI-SearchBot (ChatGPT search)', agents: ['oai-searchbot'], metaNames: [] },
  { id: 'chatgpt-user', label: 'ChatGPT-User (ChatGPT browsing)', agents: ['chatgpt-user'], metaNames: [] },
  { id: 'claudebot', label: 'ClaudeBot (Anthropic training)', agents: ['claudebot'], metaNames: [] },
  { id: 'claude-searchbot', label: 'Claude-SearchBot (Claude search)', agents: ['claude-searchbot'], metaNames: [] },
  { id: 'claude-user', label: 'Claude-User (Claude browsing)', agents: ['claude-user'], metaNames: [] },
  { id: 'perplexitybot', label: 'PerplexityBot', agents: ['perplexitybot'], metaNames: [] },
  { id: 'meta-externalagent', label: 'Meta-ExternalAgent (Meta AI)', agents: ['meta-externalagent'], metaNames: [] },
  { id: 'google-extended', label: 'Google-Extended (Gemini training)', agents: ['google-extended'], metaNames: [] },
  { id: 'applebot-extended', label: 'Applebot-Extended (Apple AI training)', agents: ['applebot-extended'], metaNames: [] },
  { id: 'any', label: 'Any crawler (*)', agents: [], metaNames: [] },
];

export const DEFAULT_BOT = 'googlebot';

export function getBot(id) {
  return BOTS.find((b) => b.id === id) ?? BOTS.find((b) => b.id === DEFAULT_BOT);
}
