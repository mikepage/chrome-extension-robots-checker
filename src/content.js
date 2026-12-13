// Collects the robots signals that live in the page itself and reports them to the service worker.
(() => {
  if (window.__robotsCheckLoaded) return;
  window.__robotsCheckLoaded = true;

  const NOFOLLOW_RELS = ['nofollow', 'ugc', 'sponsored'];
  const STYLE_ID = 'robots-check-highlight';

  function collect() {
    const metas = [...document.querySelectorAll('meta[name][content]')].map((m) => ({
      name: m.getAttribute('name').trim().toLowerCase(),
      content: m.getAttribute('content'),
    }));
    const canonical = [...document.querySelectorAll('link[rel][href]')]
      .filter((l) => l.rel.toLowerCase().split(/\s+/).includes('canonical'))
      .map((l) => l.href);
    const links = [...document.querySelectorAll('a[href]')];
    const nofollow = links.filter((a) => {
      const rels = (a.getAttribute('rel') || '').toLowerCase().split(/\s+/);
      return NOFOLLOW_RELS.some((r) => rels.includes(r));
    });
    return {
      url: location.href,
      metas,
      canonical,
      linkCount: links.length,
      nofollowCount: nofollow.length,
      highlighted: !!document.getElementById(STYLE_ID),
    };
  }

  function setHighlight(on) {
    const existing = document.getElementById(STYLE_ID);
    if (!on) return existing?.remove();
    if (existing) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = NOFOLLOW_RELS.map((r) => `a[rel~="${r}" i]`).join(',') +
      '{outline:3px dashed #d9381e !important;outline-offset:3px !important;}';
    document.documentElement.appendChild(style);
  }

  function report() {
    chrome.runtime.sendMessage({ type: 'page', data: collect() }).catch(() => {});
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === 'collect') sendResponse(collect());
    if (msg?.type === 'highlight') {
      setHighlight(msg.on);
      sendResponse(collect());
    }
    if (msg?.type === 'rescan') report();
  });

  // Back/forward cache restores don't re-run content scripts.
  window.addEventListener('pageshow', (e) => e.persisted && report());

  report();
})();
