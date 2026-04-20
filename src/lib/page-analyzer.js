/**
 * Injected into the active tab to read meta robots and canonical tags.
 * Returns a plain object (must be serializable across contexts).
 */
export function analyzePage() {
  const metaTags = [];

  // Collect all meta robots tags (generic + agent-specific)
  document.querySelectorAll('meta[name]').forEach((el) => {
    const name = el.getAttribute('name').toLowerCase();
    // "robots" or known bot-specific names
    if (
      name === 'robots' ||
      name === 'googlebot' ||
      name === 'googlebot-news' ||
      name === 'bingbot' ||
      name === 'slurp'
    ) {
      const content = el.getAttribute('content') || '';
      metaTags.push({
        name: el.getAttribute('name'),
        content,
        html: el.outerHTML,
      });
    }
  });

  // Collect canonical from HTML
  const canonicalEl = document.querySelector('link[rel="canonical"]');
  const htmlCanonical = canonicalEl ? canonicalEl.getAttribute('href') : null;

  return { metaTags, htmlCanonical };
}
