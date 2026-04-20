/**
 * HEAD request to extract X-Robots-Tag and Link canonical from HTTP headers.
 */

/**
 * @param {string} url - full page URL
 * @returns {Promise<{xRobotsTag: string[], canonicalUrl: string|null, allHeaders: [string, string][], error: string|null}>}
 */
export async function analyzeHeaders(url) {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    const allHeaders = [...res.headers.entries()];

    // X-Robots-Tag can appear multiple times
    const xRobotsTag = [];
    for (const [key, value] of allHeaders) {
      if (key.toLowerCase() === 'x-robots-tag') {
        xRobotsTag.push(value);
      }
    }

    // Canonical from Link header: Link: <url>; rel="canonical"
    let canonicalUrl = null;
    for (const [key, value] of allHeaders) {
      if (key.toLowerCase() === 'link') {
        const match = value.match(/<([^>]+)>\s*;\s*rel\s*=\s*"?canonical"?/i);
        if (match) {
          canonicalUrl = match[1];
        }
      }
    }

    return { xRobotsTag, canonicalUrl, allHeaders, error: null };
  } catch (e) {
    return { xRobotsTag: [], canonicalUrl: null, allHeaders: [], error: e.message };
  }
}
